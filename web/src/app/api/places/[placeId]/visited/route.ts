// PATCH /api/places/[placeId]/visited — 장소 상세 헤더에서 실제방문 / 방문예정 상태 토글
import { ok, readJson, withAuth } from '@/lib/api';
import { ApiFailure } from '@/lib/api-error';
import { prisma } from '@/server/db';

type VisitedBody = { visited?: unknown };
type VisitedResult = {
  placeId: string;
  visitCount: number;
  lastVisitedAt: string | null;
  isMyPlace: boolean;
};

export const PATCH = withAuth<{ placeId: string }>(async ({ req, userId, params }) => {
  const { placeId } = await params;
  if (!placeId) throw new ApiFailure(400, 'VALIDATION_ERROR', '장소를 찾을 수 없어요');
  const body = (await readJson(req)) as VisitedBody;
  if (typeof body?.visited !== 'boolean') {
    throw new ApiFailure(400, 'VALIDATION_ERROR', '방문 여부를 확인해 주세요');
  }

  const place = await prisma.place.findUnique({ where: { id: placeId }, select: { id: true } });
  if (!place) throw new ApiFailure(404, 'PLACE_NOT_FOUND', '장소를 찾을 수 없어요');

  const now = new Date();
  const existing = await prisma.placeStat.findUnique({
    where: { userId_placeId: { userId, placeId } },
  });

  if (body.visited) {
    const nextCount = Math.max(1, existing?.visitCount ?? 0);
    const stat = await prisma.placeStat.upsert({
      where: { userId_placeId: { userId, placeId } },
      create: { userId, placeId, visitCount: nextCount, lastVisitedAt: now },
      update: { visitCount: nextCount, lastVisitedAt: now },
    });
    return ok<VisitedResult>({
      placeId,
      visitCount: stat.visitCount,
      lastVisitedAt: stat.lastVisitedAt ? stat.lastVisitedAt.toISOString() : null,
      isMyPlace: stat.visitCount >= 2,
    });
  }

  // 방문예정으로 전환: visitCount를 0으로 내리고, 북마크 방문예정에서 사라지지 않도록 확인
  const [activeSave, unverifiedVisit] = await Promise.all([
    prisma.save.findFirst({ where: { userId, placeId, removedAt: null }, select: { id: true } }),
    prisma.visit.findFirst({ where: { userId, placeId, status: 'unverified' }, select: { id: true } }),
  ]);
  const keepPlannedPickedAt =
    existing?.pickedAt ?? (!activeSave && !unverifiedVisit ? now : null);

  const stat = await prisma.placeStat.upsert({
    where: { userId_placeId: { userId, placeId } },
    create: { userId, placeId, visitCount: 0, lastVisitedAt: null, pickedAt: keepPlannedPickedAt },
    update: { visitCount: 0, lastVisitedAt: null, pickedAt: keepPlannedPickedAt },
  });

  return ok<VisitedResult>({
    placeId,
    visitCount: stat.visitCount,
    lastVisitedAt: null,
    isMyPlace: false,
  });
});
