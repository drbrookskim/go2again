// REQ-10 AC-5, EX-07, D-14: 폐업·정보 불일치 신고. 텍스트 없음. 같은 사람 반복 신고는 1건(Report (userId, placeId) 유니크)
import { ApiFailure } from '@/lib/api-error';
import { prisma } from '@/server/db';
import type { ReportResult } from '@/types/api';

export async function reportPlace(userId: string, placeId: string, db = prisma): Promise<ReportResult> {
  const place = await db.place.findUnique({ where: { id: placeId }, select: { id: true } });
  if (!place) throw new ApiFailure(404, 'PLACE_NOT_FOUND', 'place not found');
  await db.report.upsert({
    where: { userId_placeId: { userId, placeId } },
    create: { userId, placeId },
    update: {},
  });
  return { received: true }; // 신고 수는 응답에 넣지 않는다
}
