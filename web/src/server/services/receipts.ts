// REQ-01 AC-1·AC-2 영수증 인증 · REQ-06 AC-5 사진 30일 후 삭제(D-04) · EX-05 인식 실패
import { randomUUID } from 'node:crypto';
import { ApiFailure } from '@/lib/api-error';
import { DAY_MS, RECEIPT_MAX_BYTES, RECEIPT_RETENTION_DAYS } from '@/domain/constants';
import { clampCapturedAt } from '@/domain/visit';
import { getFileStorage, type FileStorage } from '@/server/adapters/file-storage';
import { getReceiptVerifier, type ReceiptVerifier } from '@/server/adapters/receipt-verifier';
import { toPlaceSummary } from '@/server/adapters/place-provider';
import { prisma } from '@/server/db';
import type { ReceiptUploadResult } from '@/types/api';

const TYPE_BY_MIME: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/heic': 'heic',
  'image/heif': 'heic',
};
const TYPE_BY_EXT: Record<string, string> = { jpg: 'jpg', jpeg: 'jpg', png: 'png', heic: 'heic', heif: 'heic' };

export function detectImageExt(mime: string, fileName: string): string | null {
  if (mime && TYPE_BY_MIME[mime.toLowerCase()]) return TYPE_BY_MIME[mime.toLowerCase()];
  if (!mime || mime === 'application/octet-stream') {
    const ext = fileName.split('.').pop()?.toLowerCase() ?? '';
    return TYPE_BY_EXT[ext] ?? null;
  }
  return null;
}

export type ReceiptUploadInput = {
  data: Buffer;
  fileName: string;
  mimeType: string;
  capturedAt: unknown;
};

type Deps = { now?: Date; verifier?: ReceiptVerifier; storage?: FileStorage; db?: typeof prisma };

export async function uploadReceipt(userId: string, input: ReceiptUploadInput | null, deps: Deps = {}): Promise<ReceiptUploadResult> {
  if (!input || input.data.length === 0) throw new ApiFailure(400, 'IMAGE_REQUIRED', 'image is required');
  if (input.data.length > RECEIPT_MAX_BYTES) throw new ApiFailure(413, 'IMAGE_TOO_LARGE', 'image too large');
  const ext = detectImageExt(input.mimeType, input.fileName);
  if (!ext) throw new ApiFailure(415, 'UNSUPPORTED_IMAGE', 'unsupported image type');

  const now = deps.now ?? new Date();
  const db = deps.db ?? prisma;
  const storage = deps.storage ?? getFileStorage();
  const verifier = deps.verifier ?? getReceiptVerifier();

  // D-15-b: 촬영 시각은 참고값으로만 저장하고, 만료는 서버 업로드 시각 + 30일
  const capturedAt = clampCapturedAt(input.capturedAt, now);
  const expiresAt = new Date(now.getTime() + RECEIPT_RETENTION_DAYS * DAY_MS);
  const verdict = await verifier.verify(input.data, { fileName: input.fileName, userId });
  const recognized = verdict.status === 'recognized' ? await db.place.findUnique({ where: { id: verdict.placeId } }) : null;
  const key = await storage.put(`${userId}/${randomUUID()}.${ext}`, input.data);

  const receipt = await db.receipt.create({
    data: {
      userId,
      filePath: key,
      status: recognized ? 'recognized' : 'unreadable',
      recognizedPlaceId: recognized?.id ?? null,
      capturedAt,
      expiresAt,
      createdAt: now,
    },
  });

  // 업로드 때 지연 삭제(TD-19). 실패해도 업로드는 성공으로 둔다
  try {
    await purgeExpiredReceipts({ now, storage, db, limit: 50 });
  } catch (err) {
    console.error('[receipts] lazy purge failed:', err instanceof Error ? err.name : typeof err);
  }

  return {
    receiptId: receipt.id,
    status: recognized ? 'recognized' : 'unreadable',
    place: recognized ? toPlaceSummary(recognized) : null,
    expiresAt: expiresAt.toISOString(),
  };
}

/** 만료 영수증 파일을 지우고 filePath = null, deletedAt 기록. 행은 남긴다(REQ-06 AC-5) */
export async function purgeExpiredReceipts(deps: Deps & { limit?: number } = {}): Promise<number> {
  const now = deps.now ?? new Date();
  const db = deps.db ?? prisma;
  const storage = deps.storage ?? getFileStorage();
  const expired = await db.receipt.findMany({
    where: { expiresAt: { lte: now }, deletedAt: null },
    orderBy: { expiresAt: 'asc' },
    take: deps.limit ?? 1000,
    select: { id: true, filePath: true },
  });
  for (const r of expired) {
    if (r.filePath) await storage.delete(r.filePath);
    await db.receipt.update({ where: { id: r.id }, data: { filePath: null, deletedAt: now } });
  }
  return expired.length;
}
