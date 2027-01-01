// 온톨로지 기반 맛집 관계 네트워크 조회 서비스
// 현재 DB(User · Friendship · Place · Visit · PlaceStat · Save)를
// 개체(Person·Place·Area·Category) · 범주(PlaceTier) · 속성 · 관계(Edge) 그래프로 투영한다.
import {
  buildOntologyGraph,
  type OntologyGraph,
  type RawPersonInput,
  type RawPlaceInput,
  type RawPlanInput,
  type RawTagInput,
} from '@/domain/ontology';
import { isOneOf, VISIBILITY } from '@/domain/constants';
import { visibleToFriend } from '@/domain/privacy';
import { prisma } from '@/server/db';
import type { Visibility } from '@/types/api';

export async function getOntologyNetwork(userId: string, db = prisma): Promise<OntologyGraph> {
  // 1라운드: 내 정보·친구 관계·내 담은/저장 장소·장소별 공개 범위를 병렬 조회
  const [me, friendships, myPickedStats, mySaves, myVisStats] = await Promise.all([
    db.user.findUnique({
      where: { id: userId },
      select: { id: true, name: true, handle: true, image: true, visibility: true },
    }),
    db.friendship.findMany({
      where: { OR: [{ userLowId: userId }, { userHighId: userId }] },
      select: { userLowId: true, userHighId: true, channel: true },
    }),
    db.placeStat.findMany({
      where: { userId, pickedAt: { not: null } },
      select: {
        placeId: true,
        place: {
          select: {
            id: true,
            name: true,
            area: true,
            category: true,
            lat: true,
            lng: true,
            address: true,
          },
        },
      },
      orderBy: { pickedAt: 'desc' },
      take: 120,
    }),
    db.save.findMany({
      where: { userId, removedAt: null },
      select: {
        placeId: true,
        place: {
          select: {
            id: true,
            name: true,
            area: true,
            category: true,
            lat: true,
            lng: true,
            address: true,
          },
        },
      },
      orderBy: { savedAt: 'desc' },
      take: 120,
    }),
    db.placeStat.findMany({
      where: { userId, visibility: { not: null } },
      select: { placeId: true, visibility: true },
    }),
  ]);
  const accountVis: Visibility = isOneOf(VISIBILITY, me?.visibility) ? me.visibility : 'friends';
  const myVisByPlace = new Map<string, Visibility>();
  for (const s of myVisStats) {
    if (isOneOf(VISIBILITY, s.visibility)) myVisByPlace.set(s.placeId, s.visibility);
  }

  const channelByFriend = new Map<string, string>();
  const friendIds: string[] = [];
  for (const f of friendships) {
    const otherId = f.userLowId === userId ? f.userHighId : f.userLowId;
    channelByFriend.set(otherId, f.channel);
    friendIds.push(otherId);
  }

  // 2라운드: 친구 visibility·프로필을 1회로 조회하고, 나에게 공개된 친구만 필터링
  const rawFriendUsers = friendIds.length
    ? await db.user.findMany({
        where: { id: { in: friendIds } },
        select: { id: true, name: true, handle: true, image: true, visibility: true },
      })
    : [];
  const friendUsers = rawFriendUsers.filter((u) => visibleToFriend(true, u.visibility));

  const persons: RawPersonInput[] = [
    {
      userId,
      name: me?.name ?? '나',
      handle: me?.handle ?? '',
      image: me?.image ?? null,
      isMe: true,
    },
    ...friendUsers.map((u) => ({
      userId: u.id,
      name: u.name,
      handle: u.handle,
      image: u.image ?? null,
      isMe: false,
      channel: channelByFriend.get(u.id),
    })),
  ];

  const networkUserIds = [userId, ...friendUsers.map((u) => u.id)];

  const visibleFriendIds = friendUsers.map((u) => u.id);
  const [visits, privateFriendStats] = await Promise.all([
    db.visit.findMany({
      where: {
        userId: { in: networkUserIds },
        status: { not: 'held' },
      },
      select: {
        userId: true,
        placeId: true,
        status: true,
        occurredAt: true,
        memo: true,
        place: {
          select: {
            id: true,
            name: true,
            area: true,
            category: true,
            lat: true,
            lng: true,
            address: true,
          },
        },
      },
      orderBy: { occurredAt: 'desc' },
      take: 400,
    }),
    visibleFriendIds.length
      ? db.placeStat.findMany({
          where: { userId: { in: visibleFriendIds }, visibility: 'private' },
          select: { userId: true, placeId: true },
        })
      : Promise.resolve([]),
  ]);
  const privateFriendPlaceKeys = new Set(privateFriendStats.map((s) => `${s.userId}:${s.placeId}`));

  const placeMap = new Map<string, RawPlaceInput>();
  const registerPlace = (p: {
    id: string;
    name: string;
    area: string;
    category: string;
    lat: number;
    lng: number;
    address: string | null;
  }) => {
    if (placeMap.has(p.id)) return;
    placeMap.set(p.id, {
      placeId: p.id,
      name: p.name,
      area: p.area,
      category: p.category,
      lat: p.lat,
      lng: p.lng,
      address: p.address,
      myVisibility: myVisByPlace.get(p.id) ?? accountVis,
    });
  };

  // (userId, placeId)별 태깅 집계
  const tagMap = new Map<string, RawTagInput>();
  for (const v of visits) {
    if (v.userId !== userId && privateFriendPlaceKeys.has(`${v.userId}:${v.placeId}`)) continue;
    registerPlace(v.place);
    const key = `${v.userId}:${v.placeId}`;
    const isCounted = v.status === 'counted';
    const existing = tagMap.get(key);
    const trimmedMemo = v.memo?.trim() || null;
    if (!existing) {
      tagMap.set(key, {
        userId: v.userId,
        placeId: v.placeId,
        visitCount: isCounted ? 1 : 0,
        verified: isCounted,
        lastVisitedAt: v.occurredAt.toISOString(),
        memo: trimmedMemo,
        memoUpdatedAt: trimmedMemo ? v.occurredAt.toISOString() : null,
      });
    } else {
      if (isCounted) {
        existing.verified = true;
        existing.visitCount += 1;
      }
      if (!existing.memo && trimmedMemo) {
        existing.memo = trimmedMemo;
        existing.memoUpdatedAt = v.occurredAt.toISOString();
      }
    }
  }

  // 'MY 등록(saved)'이 '공개 맛집에서 골라보기(picked)'보다 우선하도록 mySaves를 먼저 넣는다.
  const plans: RawPlanInput[] = [];
  for (const s of mySaves) {
    registerPlace(s.place);
    plans.push({ userId, placeId: s.placeId, origin: 'saved' });
  }
  for (const s of myPickedStats) {
    registerPlace(s.place);
    plans.push({ userId, placeId: s.placeId, origin: 'picked' });
  }

  return buildOntologyGraph({
    meUserId: userId,
    persons,
    places: [...placeMap.values()],
    tags: [...tagMap.values()],
    plans,
  });
}
