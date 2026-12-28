// REQ-04 AC-7, EX-08, D-13: 초기 기록자 목록. 명시적 공개 동의가 있고 나만 보기가 아닌 시딩 사용자의 내 맛집만.
// 방문 횟수와 최근 방문일만 담는다(저장 수·친구 수 없음).
import { MVP_AREAS, PROMOTION_MIN_VISITS, SEEDER_ROW_LIMIT, expandAreaFilter } from '@/domain/constants';
import { compareVisitLines } from '@/domain/order';
import { exposableAsSeeder } from '@/domain/privacy';
import { toPlaceSummary } from '@/server/adapters/place-provider';
import { prisma, type Tx } from '@/server/db';
import type { MvpArea, SeederPlaceItem } from '@/types/api';

export async function getSeederPlaces(
  viewerId: string,
  area: MvpArea | null,
  db: Tx = prisma,
  limit = SEEDER_ROW_LIMIT,
): Promise<SeederPlaceItem[]> {
  const seeders = await db.user.findMany({
    where: { isSeeder: true, seederConsentAt: { not: null }, NOT: { id: viewerId } },
    select: { id: true, name: true, isSeeder: true, seederConsentAt: true, visibility: true },
  });
  const allowed = seeders.filter(exposableAsSeeder);
  if (allowed.length === 0) return [];
  const names = new Map(allowed.map((u) => [u.id, u.name]));

  const stats = await db.placeStat.findMany({
    where: {
      userId: { in: allowed.map((u) => u.id) },
      visitCount: { gte: PROMOTION_MIN_VISITS },
      place: { area: area ? { in: expandAreaFilter(area) } : { in: [...MVP_AREAS] } },
    },
    include: { place: true },
  });
  return stats
    .map((s) => ({ s, key: { visitCount: s.visitCount, lastVisitedAt: s.lastVisitedAt, placeId: s.placeId } }))
    .sort((a, b) => compareVisitLines(a.key, b.key) || a.s.userId.localeCompare(b.s.userId))
    .slice(0, limit)
    .map(({ s }) => ({
      user: { userId: s.userId, name: names.get(s.userId) ?? '' },
      place: toPlaceSummary(s.place),
      visitCount: s.visitCount,
      lastVisitedAt: s.lastVisitedAt ? s.lastVisitedAt.toISOString() : null,
    }));
}
