// POST /api/places/{placeId}/memo — 내가 아직 방문 기록이 없는 친구 공유 맛집에도 내 한 줄 메모를 추가/수정한다.
// 기존 방문이 있으면 최근 방문의 메모를 갱신하고, 없으면 미인증(unverified, method='search') 방문 1건에 메모를 담아 저장한다.
import { randomUUID } from 'node:crypto';
import { ApiFailure, ok, readJson, withAuth } from '@/lib/api';
import { normalizeMemo } from '@/domain/visit';
import { prisma } from '@/server/db';
import { recordVisitTx } from '@/server/services/checkin';
import type { MemoResult } from '@/types/api';

export const POST = withAuth<{ placeId: string }>(async ({ req, userId, meta, params }) => {
  const { placeId } = await params;
  const raw = (await readJson(req)) as { memo?: unknown } | null;
  const parsed = normalizeMemo(raw?.memo);
  if (!parsed.ok) {
    throw new ApiFailure(400, parsed.code, 'invalid memo');
  }
  const memo = parsed.memo;

  const place = await prisma.place.findUnique({
    where: { id: placeId },
    select: { id: true, name: true, area: true },
  });
  if (!place) throw new ApiFailure(404, 'PLACE_NOT_FOUND', 'place not found');

  const latest = await prisma.visit.findFirst({
    where: { userId, placeId, status: { in: ['counted', 'unverified', 'held'] } },
    orderBy: { occurredAt: 'desc' },
    select: { id: true },
  });

  if (latest) {
    const updated = await prisma.visit.update({
      where: { id: latest.id },
      data: { memo },
      select: { id: true, memo: true },
    });
    return ok<MemoResult>({ visitId: updated.id, memo: updated.memo });
  }

  if (!memo) {
    throw new ApiFailure(400, 'VALIDATION_ERROR', '한 줄 메모를 입력해 주세요');
  }

  const created = await prisma.$transaction(async (tx) => {
    const res = await recordVisitTx(
      tx,
      {
        userId,
        place,
        method: 'search',
        occurredAt: new Date(),
        deviceId: meta.deviceId ?? 'unknown',
        clientCheckinId: `memo-${randomUUID()}`,
        wasOffline: false,
        tapCount: null,
        receiptId: null,
        evidenceAt: null,
      },
      { anonId: meta.anonId, sessionId: meta.sessionId },
    );
    const updated = await tx.visit.update({
      where: { id: res.visitId },
      data: { memo },
      select: { id: true, memo: true },
    });
    return updated;
  });

  return ok<MemoResult>({ visitId: created.id, memo: created.memo });
});
