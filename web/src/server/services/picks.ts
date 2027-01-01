// REQ-08 가본 곳 고르기(D-07): 시드 장소를 골라 '방문 0회'로 담는다. 체크인이 아니다.
// PlaceStat(visitCount 0, pickedAt)만 만들고 Visit·checkin_completed는 만들지 않는다(AC-2).
// 이미 PlaceStat이 있거나 미인증 Visit이 있는 장소는 건너뛰고 세지 않는다(tech_design 3.2 v3.1). 담은 장소는 visitCount 0이라 친구·공개 목록에 나오지 않는다(AC-3).
import { ApiFailure } from '@/lib/api-error';
import { track } from '@/lib/track';
import { getPlaceProvider } from '@/server/adapters/place-provider';
import { prisma, type Tx } from '@/server/db';
import { parseMvpArea } from './area-list';
import { friendIdsOf } from './friends';
import type { PickResult, SeedPlacesResult } from '@/types/api';

const MAX_PICKS_PER_REQUEST = 100;

/** 이미 내 기록에 있는 장소: PlaceStat(방문·담기) 또는 미인증 Visit */
async function placesAlreadyMine(userId: string, placeIds: string[], db: Tx): Promise<Set<string>> {
  const [stats, unverified] = await Promise.all([
    db.placeStat.findMany({ where: { userId, placeId: { in: placeIds } }, select: { placeId: true } }),
    db.visit.findMany({ where: { userId, placeId: { in: placeIds }, status: 'unverified' }, select: { placeId: true } }),
  ]);
  return new Set([...stats, ...unverified].map((r) => r.placeId));
}

export async function listSeedPlaces(userId: string, areaParam: unknown, db = prisma): Promise<SeedPlacesResult> {
  const area = areaParam === null || areaParam === undefined || areaParam === '' || areaParam === 'all'
    ? 'all'
    : parseMvpArea(areaParam);
  const places = await getPlaceProvider().listPickable(area);
  if (places.length === 0) return { area, items: [] };

  const placeIds = places.map((p) => p.placeId);
  const [mineSet, friendIds, stats, visits] = await Promise.all([
    placesAlreadyMine(userId, placeIds, db),
    friendIdsOf(db, userId),
    db.placeStat.findMany({
      where: { placeId: { in: placeIds } },
      select: {
        placeId: true,
        userId: true,
        visibility: true,
        user: { select: { visibility: true } },
      },
    }),
    db.visit.findMany({
      where: { placeId: { in: placeIds }, status: { in: ['counted', 'unverified'] } },
      select: {
        placeId: true,
        userId: true,
        user: { select: { visibility: true } },
      },
    }),
  ]);

  const friendIdSet = new Set(friendIds);
  const statVisByKey = new Map<string, string | null>();
  const ownersByPlace = new Map<string, Map<string, string>>();

  for (const s of stats) {
    statVisByKey.set(`${s.userId}:${s.placeId}`, s.visibility);
    let map = ownersByPlace.get(s.placeId);
    if (!map) {
      map = new Map();
      ownersByPlace.set(s.placeId, map);
    }
    map.set(s.userId, s.visibility ?? s.user.visibility);
  }
  for (const v of visits) {
    let map = ownersByPlace.get(v.placeId);
    if (!map) {
      map = new Map();
      ownersByPlace.set(v.placeId, map);
    }
    if (!map.has(v.userId)) {
      const override = statVisByKey.get(`${v.userId}:${v.placeId}`);
      map.set(v.userId, override ?? v.user.visibility);
    }
  }

  // 친구공개(맞팔 친구 또는 나) · 전체공개(link) 장소만 노출한다.
  // 아직 어떤 사용자 기록도 없는 순수 시드 장소는 그대로 노출한다.
  const filtered = places.filter((place) => {
    const owners = ownersByPlace.get(place.placeId);
    if (!owners || owners.size === 0) return true;
    for (const [ownerId, effVis] of owners.entries()) {
      if (effVis === 'link') return true;
      if (effVis === 'friends' && (ownerId === userId || friendIdSet.has(ownerId))) return true;
    }
    return false;
  });

  return { area, items: filtered.map((place) => ({ place, alreadyMine: mineSet.has(place.placeId) })) };
}

export async function pickPlaces(
  userId: string,
  body: unknown,
  ctx: { anonId?: string | null; sessionId?: string | null; now?: Date } = {},
  db = prisma,
): Promise<PickResult> {
  const raw = (body as { placeIds?: unknown } | null)?.placeIds;
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > MAX_PICKS_PER_REQUEST || !raw.every((x) => typeof x === 'string' && x)) {
    throw new ApiFailure(400, 'VALIDATION_ERROR', 'placeIds must be a non-empty string array');
  }
  const placeIds = [...new Set(raw as string[])];
  const now = ctx.now ?? new Date();

  return db.$transaction(async (tx) => {
    // '가본 곳 고르기' 목록(pickable) 장소만 담을 수 있다
    const found = await tx.place.findMany({ where: { id: { in: placeIds }, pickable: true }, select: { id: true } });
    if (found.length !== placeIds.length) throw new ApiFailure(404, 'PLACE_NOT_FOUND', 'place not found');

    const skip = await placesAlreadyMine(userId, placeIds, tx);
    const toCreate = placeIds.filter((id) => !skip.has(id));
    for (const placeId of toCreate) {
      await tx.placeStat.create({ data: { userId, placeId, visitCount: 0, lastVisitedAt: null, pickedAt: now } });
    }
    if (toCreate.length > 0) {
      await track(
        'places_imported',
        { user_id: userId, source: 'seed_pick', imported_count: toCreate.length },
        { userId, anonId: ctx.anonId, sessionId: ctx.sessionId },
        tx,
      );
    }
    return { importedCount: toCreate.length };
  });
}
