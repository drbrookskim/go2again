// GET /api/areas/{area}/my-pins — 내가 해당 상권에서 기록한 실제방문(인증·수동입력) 및 방문예정(담음·저장) 핀 목록
// 친구 재방문 목록(/friend-places) 계약과 분리해 내 기록과 방문예정이 지도에 바로 표시되도록 한다.
import { ok, withAuth } from '@/lib/api';
import { expandAreaFilter } from '@/domain/constants';
import { prisma } from '@/server/db';
import { parseMvpArea } from '@/server/services/area-list';

export type MyMapPin = {
  placeId: string;
  name: string;
  area: string;
  category: string;
  lat: number;
  lng: number;
  kind: 'actual' | 'planned';
  verified: boolean;
  visitCount: number;
  plannedOrigin?: 'picked' | 'saved';
};

export const GET = withAuth<{ area: string }>(async ({ userId, params }) => {
  const area = parseMvpArea(params.area);
  const areaList = expandAreaFilter(area);
  const takeLimit = areaList.length > 1 ? 200 : 60;
  const [visits, pickedStats, saves] = await Promise.all([
    prisma.visit.findMany({
      where: { userId, place: { area: { in: areaList } } },
      select: {
        status: true,
        place: { select: { id: true, name: true, area: true, category: true, lat: true, lng: true } },
      },
      orderBy: { occurredAt: 'desc' },
      take: takeLimit,
    }),
    prisma.placeStat.findMany({
      where: { userId, pickedAt: { not: null }, place: { area: { in: areaList } } },
      select: {
        visitCount: true,
        place: { select: { id: true, name: true, area: true, category: true, lat: true, lng: true } },
      },
      orderBy: { pickedAt: 'desc' },
      take: takeLimit,
    }),
    prisma.save.findMany({
      where: { userId, removedAt: null, place: { area: { in: areaList } } },
      select: {
        place: { select: { id: true, name: true, area: true, category: true, lat: true, lng: true } },
      },
      orderBy: { savedAt: 'desc' },
      take: takeLimit,
    }),
  ]);

  const byPlace = new Map<string, MyMapPin>();
  for (const v of visits) {
    const isCounted = v.status === 'counted';
    const existing = byPlace.get(v.place.id);
    if (existing) {
      if (isCounted) {
        existing.verified = true;
        existing.visitCount += 1;
      }
      continue;
    }
    byPlace.set(v.place.id, {
      placeId: v.place.id,
      name: v.place.name,
      area: v.place.area,
      category: v.place.category,
      lat: v.place.lat,
      lng: v.place.lng,
      kind: 'actual',
      verified: isCounted,
      visitCount: isCounted ? 1 : 0,
    });
  }

  // 실제 방문이 아직 없는 담은 곳 → 방문예정(담음)
  for (const s of pickedStats) {
    if (byPlace.has(s.place.id)) continue;
    byPlace.set(s.place.id, {
      placeId: s.place.id,
      name: s.place.name,
      area: s.place.area,
      category: s.place.category,
      lat: s.place.lat,
      lng: s.place.lng,
      kind: 'planned',
      verified: false,
      visitCount: s.visitCount,
      plannedOrigin: 'picked',
    });
  }

  // 실제 방문·담음이 없는 저장한 곳 → 방문예정(저장)
  for (const s of saves) {
    if (byPlace.has(s.place.id)) continue;
    byPlace.set(s.place.id, {
      placeId: s.place.id,
      name: s.place.name,
      area: s.place.area,
      category: s.place.category,
      lat: s.place.lat,
      lng: s.place.lng,
      kind: 'planned',
      verified: false,
      visitCount: 0,
      plannedOrigin: 'saved',
    });
  }

  return ok<{ items: MyMapPin[] }>({ items: [...byPlace.values()] });
});
