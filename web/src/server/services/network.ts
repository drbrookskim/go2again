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
import { prisma } from '@/server/db';
import { visibleFriendIdsOf } from './friends';

export async function getOntologyNetwork(userId: string, db = prisma): Promise<OntologyGraph> {
  const [me, visibleFriendIds, friendships] = await Promise.all([
    db.user.findUnique({
      where: { id: userId },
      select: { id: true, name: true, handle: true },
    }),
    visibleFriendIdsOf(db, userId),
    db.friendship.findMany({
      where: { OR: [{ userLowId: userId }, { userHighId: userId }] },
      select: { userLowId: true, userHighId: true, channel: true },
    }),
  ]);

  const channelByFriend = new Map<string, string>();
  for (const f of friendships) {
    const otherId = f.userLowId === userId ? f.userHighId : f.userLowId;
    channelByFriend.set(otherId, f.channel);
  }

  const friendUsers = visibleFriendIds.length
    ? await db.user.findMany({
        where: { id: { in: visibleFriendIds } },
        select: { id: true, name: true, handle: true },
      })
    : [];

  const persons: RawPersonInput[] = [
    {
      userId,
      name: me?.name ?? '나',
      handle: me?.handle ?? '',
      isMe: true,
    },
    ...friendUsers.map((u) => ({
      userId: u.id,
      name: u.name,
      handle: u.handle,
      isMe: false,
      channel: channelByFriend.get(u.id),
    })),
  ];

  const networkUserIds = [userId, ...friendUsers.map((u) => u.id)];

  const [visits, myPickedStats, mySaves] = await Promise.all([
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
  ]);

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
    });
  };

  // (userId, placeId)별 태깅 집계
  const tagMap = new Map<string, RawTagInput>();
  for (const v of visits) {
    registerPlace(v.place);
    const key = `${v.userId}:${v.placeId}`;
    const isCounted = v.status === 'counted';
    const existing = tagMap.get(key);
    if (!existing) {
      tagMap.set(key, {
        userId: v.userId,
        placeId: v.placeId,
        visitCount: isCounted ? 1 : 0,
        verified: isCounted,
        lastVisitedAt: v.occurredAt.toISOString(),
        memo: v.memo?.trim() || null,
      });
    } else {
      if (isCounted) {
        existing.verified = true;
        existing.visitCount += 1;
      }
      if (!existing.memo && v.memo?.trim()) {
        existing.memo = v.memo.trim();
      }
    }
  }

  const plans: RawPlanInput[] = [];
  for (const s of myPickedStats) {
    registerPlace(s.place);
    plans.push({ userId, placeId: s.placeId, origin: 'picked' });
  }
  for (const s of mySaves) {
    registerPlace(s.place);
    plans.push({ userId, placeId: s.placeId, origin: 'saved' });
  }

  return buildOntologyGraph({
    meUserId: userId,
    persons,
    places: [...placeMap.values()],
    tags: [...tagMap.values()],
    plans,
  });
}
