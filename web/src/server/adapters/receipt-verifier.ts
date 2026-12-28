// ReceiptVerifier 어댑터(tech_design 6절, Q-05). MVP 스텁은 OCR 없이 파일 이름으로 판정한다.
//  - filename(기본): 업로드 파일 이름이 `{placeId}.jpg|png|heic`이고 그 장소가 있으면 인식, 아니면 unreadable
//  - always_fail: 항상 unreadable (EX-05 경로 QA용)
//  - always_first_pickable: 항상 pickable 첫 장소로 인식
import { prisma } from '@/server/db';

export type ReceiptVerifyResult = { status: 'recognized'; placeId: string } | { status: 'unreadable' };
export type ReceiptMeta = { fileName: string; userId: string };

export interface ReceiptVerifier {
  verify(file: Buffer, meta: ReceiptMeta): Promise<ReceiptVerifyResult>;
}

export type StubMode = 'filename' | 'always_fail' | 'always_first_pickable';

export class StubReceiptVerifier implements ReceiptVerifier {
  constructor(
    private readonly mode: StubMode = (process.env.RECEIPT_STUB_MODE as StubMode) || 'filename',
    private readonly db = prisma,
  ) {}

  async verify(_file: Buffer, meta: ReceiptMeta): Promise<ReceiptVerifyResult> {
    if (this.mode === 'always_fail') return { status: 'unreadable' };
    if (this.mode === 'always_first_pickable') {
      const p = await this.db.place.findFirst({ where: { pickable: true }, orderBy: { id: 'asc' } });
      return p ? { status: 'recognized', placeId: p.id } : { status: 'unreadable' };
    }
    const base = meta.fileName.split(/[\\/]/).pop() ?? '';
    const m = /^(.+)\.(jpe?g|png|heic)$/i.exec(base);
    if (!m) return { status: 'unreadable' };
    const place = await this.db.place.findUnique({ where: { id: m[1] }, select: { id: true } });
    return place ? { status: 'recognized', placeId: place.id } : { status: 'unreadable' };
  }
}

let instance: ReceiptVerifier | null = null;
export function getReceiptVerifier(): ReceiptVerifier {
  instance ??= new StubReceiptVerifier();
  return instance;
}
