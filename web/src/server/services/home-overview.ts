// 홈(/) 화면용 경량 SSR 요약 데이터 조회 서비스.
// 최근 내 MY 맛집(방문·저장, 최대 4곳)과 최근 친구 공유 맛집(최대 3곳)만 병렬 조회한다.
import { isOneOf, MVP_AREAS, VISIBILITY } from '@/domain/constants';
import { formatPlaceRegion } from '@/domain/format';
import { visibleToFriend } from '@/domain/privacy';
import { prisma } from '@/server/db';
import type { Area, Visibility } from '@/types/api';

export type HomeMemoAuthor = {
  userId: string;
  userName: string;
  userImage: string | null;
  isMe: boolean;
  memo: string;
};

export type HomeMyPlacePreview = {
  placeId: string;
  name: string;
  category: string;
  region: string | null;
  address: string | null;
  lastActivityAt: string | null;
  visibility: Visibility;
  memo: string | null;
  memos: HomeMemoAuthor[];
};

export type HomeFriendPlacePreview = {
  placeId: string;
  name: string;
  category: string;
  region: string | null;
  address: string | null;
  lastActivityAt: string | null;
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
  const [me, myVisits, mySaves, myStats, friendships] = await Promise.all([
    db.user.findUnique({ where: { id: userId }, select: { id: true, name: true, image: true, visibility: true } }),
    db.visit.findMany({
      where: { userId, status: { not: 'held' } },
      orderBy: { occurredAt: 'desc' },
      take: 24,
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
      take: 12,
      select: {
        placeId: true,
        savedAt: true,
        place: { select: { id: true, name: true, area: true, category: true, address: true } },
      },
    }),
    db.placeStat.findMany({
      where: { userId },
      select: { placeId: true, visibility: true, visitCount: true },
    }),
    db.friendship.findMany({
      where: { OR: [{ userLowId: userId }, { userHighId: userId }] },
      select: { userLowId: true, userHighId: true },
    }),
  ]);

  const accountVis: Visibility = isOneOf(VISIBILITY, me?.visibility) ? me.visibility : 'friends';
  const visByPlace = new Map<string, Visibility>();
  const actualVisitedPlaceIds = new Set<string>();
  for (const s of myStats) {
    if (isOneOf(VISIBILITY, s.visibility)) visByPlace.set(s.placeId, s.visibility);
    if (s.visitCount > 0) actualVisitedPlaceIds.add(s.placeId);
  }
  const savedPlaceIds = new Set(mySaves.map((s) => s.placeId));

  // 최근 MY 맛집 최대 4곳 (MY 등록됨 = 활성 Save 또는 실제방문 visitCount > 0, 최신 활동순, 장소 중복 제거)
  type Candidate = HomeMyPlacePreview & { at: number; myMemoAt: number };
  const myMap = new Map<string, Candidate>();
  const myName = me?.name ?? '나';
  const myImage = me?.image ?? null;

  for (const v of myVisits) {
    // 다녀왔어요(unverified)만 남긴 방문예정 장소는 MY 수동 등록 전까지 제외
    if (!savedPlaceIds.has(v.placeId) && !actualVisitedPlaceIds.has(v.placeId)) continue;
    const prev = myMap.get(v.placeId);
    const at = v.occurredAt.getTime();
    const memo = v.memo?.trim() || null;
    if (!prev) {
      myMap.set(v.placeId, {
        placeId: v.place.id,
        name: v.place.name,
        category: v.place.category,
        region: formatPlaceRegion(toArea(v.place.area), v.place.address),
        address: v.place.address ?? null,
        lastActivityAt: v.occurredAt.toISOString(),
        visibility: visByPlace.get(v.placeId) ?? accountVis,
        memo,
        memos: memo
          ? [{ userId, userName: myName, userImage: myImage, isMe: true, memo }]
          : [],
        at,
        myMemoAt: memo ? at : 0,
      });
    } else if (!prev.memo && memo) {
      prev.memo = memo;
      prev.myMemoAt = at;
      prev.memos = [{ userId, userName: myName, userImage: myImage, isMe: true, memo }];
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
        address: s.place.address ?? null,
        lastActivityAt: s.savedAt.toISOString(),
        visibility: visByPlace.get(s.placeId) ?? accountVis,
        memo: null,
        memos: [],
        at,
        myMemoAt: 0,
      });
    } else if (at > prev.at) {
      prev.at = at;
    }
  }
  const topMyCandidates = [...myMap.values()].sort((a, b) => b.at - a.at).slice(0, 4);

  const friendIds = friendships.map((f) => (f.userLowId === userId ? f.userHighId : f.userLowId));
  if (friendIds.length === 0) {
    return {
      recentMyPlaces: topMyCandidates.map(({ at: _at, myMemoAt: _m, ...rest }) => rest),
      recentFriendPlaces: [],
      hasFriends: false,
    };
  }

  const friendUsers = await db.user.findMany({
    where: { id: { in: friendIds } },
    select: { id: true, name: true, image: true, visibility: true },
  });
  const visibleFriends = friendUsers.filter((u) => visibleToFriend(true, u.visibility));
  const visibleFriendIds = visibleFriends.map((u) => u.id);
  const friendById = new Map(visibleFriends.map((u) => [u.id, u]));

  if (visibleFriendIds.length === 0) {
    return {
      recentMyPlaces: topMyCandidates.map(({ at: _at, myMemoAt: _m, ...rest }) => rest),
      recentFriendPlaces: [],
      hasFriends: true,
    };
  }

  const [friendVisits, privateFriendStats] = await Promise.all([
    db.visit.findMany({
      where: { userId: { in: visibleFriendIds }, status: { not: 'held' } },
      orderBy: { occurredAt: 'desc' },
      take: 40,
      select: {
        userId: true,
        placeId: true,
        occurredAt: true,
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

  // 내 최근 MY 맛집에 친구가 남긴 한줄 메모도 함께 병합(최신순 정렬 → 아바타 그룹 표시)
  const myPlaceById = new Map(topMyCandidates.map((c) => [c.placeId, c]));
  const seenMemoByPlaceUser = new Set<string>();
  const friendMemosByPlace = new Map<string, Array<HomeMemoAuthor & { at: number }>>();

  for (const v of friendVisits) {
    if (privateKeys.has(`${v.userId}:${v.placeId}`)) continue;
    const trimmed = v.memo?.trim();
    if (!trimmed) continue;
    const key = `${v.placeId}:${v.userId}`;
    if (seenMemoByPlaceUser.has(key)) continue;
    seenMemoByPlaceUser.add(key);
    const friend = friendById.get(v.userId);
    if (!friend) continue;
    if (!myPlaceById.has(v.placeId)) continue;
    const list = friendMemosByPlace.get(v.placeId) ?? [];
    list.push({
      userId: friend.id,
      userName: friend.name,
      userImage: friend.image ?? null,
      isMe: false,
      memo: trimmed,
      at: v.occurredAt.getTime(),
    });
    friendMemosByPlace.set(v.placeId, list);
  }

  for (const c of topMyCandidates) {
    const fMemos = friendMemosByPlace.get(c.placeId);
    if (!fMemos || fMemos.length === 0) continue;
    const combined: Array<HomeMemoAuthor & { at: number }> = [
      ...(c.memos.length > 0 ? [{ ...c.memos[0], at: c.myMemoAt }] : []),
      ...fMemos,
    ].sort((a, b) => b.at - a.at);
    c.memos = combined.map(({ at: _at, ...rest }) => rest);
    c.memo = c.memos[0]?.memo ?? c.memo;
  }

  const recentMyPlaces: HomeMyPlacePreview[] = topMyCandidates.map(({ at: _at, myMemoAt: _m, ...rest }) => rest);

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
      address: v.place.address ?? null,
      lastActivityAt: v.occurredAt.toISOString(),
      friendName: friend.name,
      friendImage: friend.image ?? null,
      memo: v.memo?.trim() || null,
    });
    if (recentFriendPlaces.length >= 3) break;
  }

  return { recentMyPlaces, recentFriendPlaces, hasFriends: true };
}
