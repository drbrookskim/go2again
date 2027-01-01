// REQ-14 친구의 내 맛집 지도(6-b) · REQ-06 AC-6 나만 보기 친구 = 기록 없는 친구와 같은 응답 · D-15-a 인증 visitCount만
// 맞팔이 아니면(요청 상태 포함) 403 NOT_FRIEND. 상권 구분 없음(outside 포함). 정렬 visitCount ↓ → lastVisitedAt ↓.
import { ApiFailure } from '@/lib/api-error';
import { isOneOf, PROMOTION_MIN_VISITS, VISIBILITY } from '@/domain/constants';
import { orderFriendMap } from '@/domain/order';
import { visibleToFriend } from '@/domain/privacy';
import { toPlaceSummary } from '@/server/adapters/place-provider';
import { prisma, type Tx } from '@/server/db';
import { areFriends } from './friends';
import type { FriendMapItem, FriendMapResult, Visibility } from '@/types/api';

/** 한 사용자의 '내 맛집'(인증 visitCount ≥ 2) 목록. 친구 지도와 공개 지도가 같이 쓴다 */
export async function myPlacesOf(ownerId: string, db: Tx = prisma): Promise<FriendMapItem[]> {
  const stats = await db.placeStat.findMany({
    where: {
      userId: ownerId,
      visitCount: { gte: PROMOTION_MIN_VISITS },
      OR: [{ visibility: null }, { visibility: { not: 'private' } }],
    },
    include: { place: true },
  });
  return orderFriendMap(stats.map((s) => ({ s, visitCount: s.visitCount, lastVisitedAt: s.lastVisitedAt, placeId: s.placeId }))).map(
    ({ s }) => ({
      place: toPlaceSummary(s.place),
      visitCount: s.visitCount,
      lastVisitedAt: s.lastVisitedAt ? s.lastVisitedAt.toISOString() : null,
    }),
  );
}

/** 친구에게 공유되는 장소 목록(인증 2회 이상 + 친구가 공개 상태로 기록한 장소, 장소별 private 제외) */
async function sharedPlacesOfFriend(
  ownerId: string,
  ownerAccountVis: Visibility,
  viewerId: string,
  db: Tx = prisma,
): Promise<FriendMapItem[]> {
  const [stats, visits] = await Promise.all([
    db.placeStat.findMany({
      where: { userId: ownerId },
      include: { place: true },
    }),
    db.visit.findMany({
      where: { userId: ownerId, status: { in: ['counted', 'unverified'] } },
      include: { place: true },
      orderBy: { occurredAt: 'desc' },
      take: 200,
    }),
  ]);

  const statByPlace = new Map(stats.map((s) => [s.placeId, s]));
  const latestMemoByPlace = new Map<string, string>();
  for (const v of visits) {
    const m = v.memo?.trim();
    if (m && !latestMemoByPlace.has(v.placeId)) latestMemoByPlace.set(v.placeId, m);
  }

  const itemsByPlace = new Map<
    string,
    { place: (typeof stats)[number]['place']; visitCount: number; lastVisitedAt: Date | null; visibility: Visibility }
  >();

  for (const s of stats) {
    if (s.visibility === 'private') continue;
    if (s.visitCount >= PROMOTION_MIN_VISITS) {
      const effVis: Visibility = isOneOf(VISIBILITY, s.visibility) ? s.visibility : ownerAccountVis;
      itemsByPlace.set(s.placeId, {
        place: s.place,
        visitCount: s.visitCount,
        lastVisitedAt: s.lastVisitedAt,
        visibility: effVis,
      });
    }
  }

  for (const v of visits) {
    const stat = statByPlace.get(v.placeId);
    if (stat?.visibility === 'private') continue;
    if (itemsByPlace.has(v.placeId)) continue;
    const effVis: Visibility = isOneOf(VISIBILITY, stat?.visibility) ? stat.visibility : ownerAccountVis;
    itemsByPlace.set(v.placeId, {
      place: v.place,
      visitCount: stat?.visitCount ?? 0,
      lastVisitedAt: stat?.lastVisitedAt ?? v.occurredAt,
      visibility: effVis,
    });
  }

  const placeIds = Array.from(itemsByPlace.keys());
  const [viewerSaves, viewerVisits, viewerStats] = placeIds.length
    ? await Promise.all([
        db.save.findMany({
          where: { userId: viewerId, placeId: { in: placeIds }, removedAt: null },
          select: { placeId: true },
        }),
        db.visit.findMany({
          where: { userId: viewerId, placeId: { in: placeIds }, status: { in: ['counted', 'unverified', 'held'] } },
          select: { placeId: true },
        }),
        db.placeStat.findMany({
          where: { userId: viewerId, placeId: { in: placeIds }, visitCount: { gt: 0 } },
          select: { placeId: true },
        }),
      ])
    : [[], [], []];

  const mySavedSet = new Set([
    ...viewerSaves.map((r) => r.placeId),
    ...viewerVisits.map((r) => r.placeId),
    ...viewerStats.map((r) => r.placeId),
  ]);

  return orderFriendMap(
    Array.from(itemsByPlace.values()).map((entry) => ({
      s: entry,
      visitCount: entry.visitCount,
      lastVisitedAt: entry.lastVisitedAt,
      placeId: entry.place.id,
    })),
  ).map(({ s }) => ({
    place: toPlaceSummary(s.place),
    visitCount: s.visitCount,
    lastVisitedAt: s.lastVisitedAt ? s.lastVisitedAt.toISOString() : null,
    visibility: s.visibility,
    memo: latestMemoByPlace.get(s.place.id) ?? null,
    mySaved: mySavedSet.has(s.place.id),
  }));
}

export async function getFriendMap(viewerId: string, friendId: string, db = prisma): Promise<FriendMapResult> {
  const friend = await db.user.findUnique({
    where: { id: friendId },
    select: { id: true, name: true, image: true, visibility: true },
  });
  // 없는 사용자·나 자신·맞팔 아님은 모두 NOT_FRIEND(존재 여부를 드러내지 않는다)
  if (!friend || friend.id === viewerId || !(await areFriends(db, viewerId, friend.id))) {
    throw new ApiFailure(403, 'NOT_FRIEND', 'not a mutual friend');
  }
  const ownerVis: Visibility = isOneOf(VISIBILITY, friend.visibility) ? friend.visibility : 'friends';
  const items = visibleToFriend(true, friend.visibility)
    ? await sharedPlacesOfFriend(friend.id, ownerVis, viewerId, db)
    : [];
  return {
    friend: { userId: friend.id, name: friend.name, ...(friend.image ? { image: friend.image } : {}) },
    items,
  };
}
