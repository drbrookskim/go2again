// 홈(/) 화면용 경량 SSR 요약 데이터 조회 서비스.
// 최근 내 MY 맛집(방문·저장, 최대 4곳)과 최근 친구 공유 맛집(최대 3곳)만 병렬 조회한다.
import { isOneOf, MVP_AREAS, VISIBILITY } from '@/domain/constants';
import { formatPlaceRegion } from '@/domain/format';
import { visibleToFriend } from '@/domain/privacy';
import { prisma } from '@/server/db';
import type { Area, Visibility } from '@/types/api';

export type HomeMyPlacePreview = {
  placeId: string;
  name: string;
  category: string;
  region: string | null;
  visibility: Visibility;
  memo: string | null;
};

export type HomeFriendPlacePreview = {
  placeId: string;
  name: string;
  category: string;
  region: string | null;
  friendName: string;
  friendImage: string | null;
  memo: string | null;
};

export type HomeOverviewData = {
  recentMyPlaces: HomeMyPlacePreview[];
  recentFriendPlaces: HomeFriendPlacePreview[];
  hasFriends: boolean;
};

function toArea(raw: string): Area {
  return isOneOf(MVP_AREAS, raw) ? raw : 'outside';
}

export async function getHomeOverview(userId: string, db = prisma): Promise<HomeOverviewData> {
  const [me, myVisits, mySaves, myVisStats, friendships] = await Promise.all([
    db.user.findUnique({ where: { id: userId }, select: { visibility: true } }),
    db.visit.findMany({
      where: { userId, status: { not: 'held' } },
      orderBy: { occurredAt: 'desc' },
      take: 12,
      select: {
        placeId: true,
        occurredAt: true,
        memo: true,
        place: { select: { id: true, name: true, area: true, category: true, address: true } },
      },
    }),
    db.save.findMany({
      where: { userId, removedAt: null },
      orderBy: { savedAt: 'desc' },
      take: 8,
      select: {
        placeId: true,
        savedAt: true,
        place: { select: { id: true, name: true, area: true, category: true, address: true } },
      },
    }),
    db.placeStat.findMany({
      where: { userId, visibility: { not: null } },
      select: { placeId: true, visibility: true },
    }),
    db.friendship.findMany({
      where: { OR: [{ userLowId: userId }, { userHighId: userId }] },
      select: { userLowId: true, userHighId: true },
    }),
  ]);

  const accountVis: Visibility = isOneOf(VISIBILITY, me?.visibility) ? me.visibility : 'friends';
  const visByPlace = new Map<string, Visibility>();
  for (const s of myVisStats) {
    if (isOneOf(VISIBILITY, s.visibility)) visByPlace.set(s.placeId, s.visibility);
  }

  // 최근 MY 맛집 최대 4곳 (방문 + MY 저장 합산, 최신 활동순, 장소 중복 제거)
  type Candidate = HomeMyPlacePreview & { at: number };
  const myMap = new Map<string, Candidate>();
  for (const v of myVisits) {
    const prev = myMap.get(v.placeId);
    const at = v.occurredAt.getTime();
    const memo = v.memo?.trim() || null;
    if (!prev) {
      myMap.set(v.placeId, {
        placeId: v.place.id,
        name: v.place.name,
        category: v.place.category,
        region: formatPlaceRegion(toArea(v.place.area), v.place.address),
        visibility: visByPlace.get(v.placeId) ?? accountVis,
        memo,
        at,
      });
    } else if (!prev.memo && memo) {
      prev.memo = memo;
    }
  }
  for (const s of mySaves) {
    const at = s.savedAt.getTime();
    const prev = myMap.get(s.placeId);
    if (!prev) {
      myMap.set(s.placeId, {
        placeId: s.place.id,
        name: s.place.name,
        category: s.place.category,
        region: formatPlaceRegion(toArea(s.place.area), s.place.address),
        visibility: visByPlace.get(s.placeId) ?? accountVis,
        memo: null,
        at,
      });
    } else if (at > prev.at) {
      prev.at = at;
    }
  }
  const recentMyPlaces: HomeMyPlacePreview[] = [...myMap.values()]
    .sort((a, b) => b.at - a.at)
    .slice(0, 4)
    .map(({ at: _at, ...rest }) => rest);

  const friendIds = friendships.map((f) => (f.userLowId === userId ? f.userHighId : f.userLowId));
  if (friendIds.length === 0) {
    return { recentMyPlaces, recentFriendPlaces: [], hasFriends: false };
  }

  const friendUsers = await db.user.findMany({
    where: { id: { in: friendIds } },
    select: { id: true, name: true, image: true, visibility: true },
  });
  const visibleFriends = friendUsers.filter((u) => visibleToFriend(true, u.visibility));
  const visibleFriendIds = visibleFriends.map((u) => u.id);
  const friendById = new Map(visibleFriends.map((u) => [u.id, u]));

  if (visibleFriendIds.length === 0) {
    return { recentMyPlaces, recentFriendPlaces: [], hasFriends: true };
  }

  const [friendVisits, privateFriendStats] = await Promise.all([
    db.visit.findMany({
      where: { userId: { in: visibleFriendIds }, status: { not: 'held' } },
      orderBy: { occurredAt: 'desc' },
      take: 15,
      select: {
        userId: true,
        placeId: true,
        memo: true,
        place: { select: { id: true, name: true, area: true, category: true, address: true } },
      },
    }),
    db.placeStat.findMany({
      where: { userId: { in: visibleFriendIds }, visibility: 'private' },
      select: { userId: true, placeId: true },
    }),
  ]);

  const privateKeys = new Set(privateFriendStats.map((s) => `${s.userId}:${s.placeId}`));
  const seenFriendPlaces = new Set<string>();
  const recentFriendPlaces: HomeFriendPlacePreview[] = [];

  for (const v of friendVisits) {
    if (privateKeys.has(`${v.userId}:${v.placeId}`)) continue;
    if (seenFriendPlaces.has(v.placeId)) continue;
    const friend = friendById.get(v.userId);
    if (!friend) continue;
    seenFriendPlaces.add(v.placeId);
    recentFriendPlaces.push({
      placeId: v.place.id,
      name: v.place.name,
      category: v.place.category,
      region: formatPlaceRegion(toArea(v.place.area), v.place.address),
      friendName: friend.name,
      friendImage: friend.image ?? null,
      memo: v.memo?.trim() || null,
    });
    if (recentFriendPlaces.length >= 3) break;
  }

  return { recentMyPlaces, recentFriendPlaces, hasFriends: true };
}
