// REQ-04 지역별 친구 재방문 목록 · REQ-06 AC-3·AC-6 공개 범위 필터 · EX-08 콜드 스타트
// 대상: 나와 맞팔이고 기록이 보이는(나만 보기 아님) 친구의 PlaceStat(visitCount ≥ 2) 중 선택 상권. 나 자신 제외.
// PlaceStat은 인증 방문만 센다(미인증·보류 제외, D-15-a). 위치 권한을 쓰지 않는다(REQ-04 AC-6).
import { ApiFailure } from '@/lib/api-error';
import { AREA_LIST_INITIAL_LIMIT, MVP_AREAS, PROMOTION_MIN_VISITS, expandAreaFilter, isOneOf } from '@/domain/constants';
import { orderFriendPlaces, type FriendVisitRow } from '@/domain/order';
import { toPlaceSummary } from '@/server/adapters/place-provider';
import { prisma } from '@/server/db';
import { visibleFriendIdsOf } from './friends';
import { getSeederPlaces } from './seeders';
import type { AreaFriendPlacesResult, MvpArea, PlaceSummary } from '@/types/api';

export function parseMvpArea(v: unknown): MvpArea {
  if (!isOneOf(MVP_AREAS, v)) throw new ApiFailure(400, 'INVALID_AREA', `area must be ${MVP_AREAS.join('|')}`);
  return v;
}

export async function getAreaFriendPlaces(userId: string, areaParam: unknown, db = prisma): Promise<AreaFriendPlacesResult> {
  const area = parseMvpArea(areaParam);
  const friendIds = await visibleFriendIdsOf(db, userId);

  const stats = friendIds.length
    ? await db.placeStat.findMany({
        where: { userId: { in: friendIds }, visitCount: { gte: PROMOTION_MIN_VISITS }, place: { area: { in: expandAreaFilter(area) } } },
        include: { place: true, user: { select: { id: true, name: true } } },
      })
    : [];

  const groups = new Map<string, { place: PlaceSummary; friends: FriendVisitRow[] }>();
  for (const s of stats) {
    const g = groups.get(s.placeId) ?? { place: toPlaceSummary(s.place), friends: [] };
    g.friends.push({ userId: s.user.id, name: s.user.name, visitCount: s.visitCount, lastVisitedAt: s.lastVisitedAt });
    groups.set(s.placeId, g);
  }
  const ordered = orderFriendPlaces([...groups.values()]);

  const savedRows = ordered.length
    ? await db.save.findMany({
        where: { userId, removedAt: null, placeId: { in: ordered.map((o) => o.place.placeId) } },
        select: { placeId: true },
      })
    : [];
  const saved = new Set(savedRows.map((r) => r.placeId));

  const items = ordered.map((o) => ({
    place: o.place,
    friends: o.friends.map((f) => ({
      userId: f.userId,
      name: f.name,
      visitCount: f.visitCount,
      lastVisitedAt: f.lastVisitedAt ? f.lastVisitedAt.toISOString() : null,
    })),
    saved: saved.has(o.place.placeId),
  }));

  return {
    area,
    initialLimit: AREA_LIST_INITIAL_LIMIT,
    items,
    seeders: items.length === 0 ? await getSeederPlaces(userId, area, db) : [],
  };
}
