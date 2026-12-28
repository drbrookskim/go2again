// GET /api/places/manual?q=&area= — 수동 입력 체크인용 가게 검색
// 로컬 DB(Place)를 우선 검색하고, KAKAO_REST_API_KEY가 있으면 카카오 로컬 키워드 검색을 우선 사용한다.
// 카카오 키가 없거나 실패하면 내장 OSM POI와 OpenStreetMap Nominatim으로 폴백한다.
import { ok, withAuth } from '@/lib/api';
import { AREA_LABELS, isOneOf, MVP_AREAS } from '@/domain/constants';
import { normalizeQueryName } from '@/lib/deeplink';
import { OSM_MAPS } from '@/data/osm-maps';
import poisRaw from '@/data/osm-maps/pois.json';
import { searchKakaoLocal } from '@/server/adapters/kakao-local';
import { getPlaceProvider } from '@/server/adapters/place-provider';
import type { Area, MvpArea, PlaceSearchResult, PlaceSummary } from '@/types/api';

type BundledPoi = { n: string; c: string; lat: number; lng: number };
const BUNDLED_POIS = poisRaw as Record<MvpArea, BundledPoi[]>;

function searchBundledPois(term: string, areaHint: MvpArea | null, limit = 8): ExternalPlaceCandidate[] {
  const q = term.trim().toLowerCase();
  if (!q) return [];
  const areasOrder: MvpArea[] = areaHint
    ? [areaHint, ...MVP_AREAS.filter((a) => a !== areaHint)]
    : [...MVP_AREAS];
  const scored: Array<{ score: number; item: ExternalPlaceCandidate }> = [];
  for (let ai = 0; ai < areasOrder.length; ai++) {
    const a = areasOrder[ai];
    const list = BUNDLED_POIS[a] ?? [];
    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      const lower = p.n.toLowerCase();
      const idx = lower.indexOf(q);
      if (idx === -1) continue;
      const score = (ai === 0 ? 0 : 100) + (idx === 0 ? 0 : 20) + p.n.length * 0.01;
      scored.push({
        score,
        item: {
          osmId: `poi-${a}-${i}`,
          name: p.n,
          area: a,
          category: p.c,
          lat: p.lat,
          lng: p.lng,
          address: AREA_LABELS[a],
        },
      });
    }
  }
  scored.sort((x, y) => x.score - y.score);
  const seen = new Set<string>();
  const out: ExternalPlaceCandidate[] = [];
  for (const s of scored) {
    const key = `${s.item.area}|${s.item.name.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(s.item);
    if (out.length >= limit) break;
  }
  return out;
}

export type ExternalPlaceCandidate = {
  osmId: string;
  name: string;
  area: Area;
  category: string;
  lat: number;
  lng: number;
  address: string;
  provider?: 'kakao';
  providerPlaceId?: string;
};

type ManualSearchResult = PlaceSearchResult & {
  external: ExternalPlaceCandidate[];
};

function getAreaCenter(area: MvpArea): { lat: number; lng: number } {
  const b = OSM_MAPS[area].coreBbox ?? OSM_MAPS[area].bbox;
  return {
    lat: Number(((b.south + b.north) / 2).toFixed(6)),
    lng: Number(((b.west + b.east) / 2).toFixed(6)),
  };
}

function inferAreaFromCoords(lat: number, lng: number, fallbackArea: Area): Area {
  for (const a of MVP_AREAS) {
    const b = OSM_MAPS[a].coreBbox;
    if (b && lat >= b.south && lat <= b.north && lng >= b.west && lng <= b.east) return a;
  }
  for (const a of MVP_AREAS) {
    const b = OSM_MAPS[a].bbox;
    if (lat >= b.south && lat <= b.north && lng >= b.west && lng <= b.east) return a;
  }
  return fallbackArea;
}

function inferCategory(cls: string | undefined, type: string | undefined): string {
  const t = (type ?? '').toLowerCase();
  if (t.includes('cafe') || t.includes('coffee')) return '카페';
  if (t.includes('bakery')) return '베이커리';
  if (t.includes('bar') || t.includes('pub') || t.includes('biergarten')) return '주점';
  if (t.includes('fast_food')) return '분식';
  if (t.includes('ice_cream') || t.includes('confectionery') || t.includes('pastry')) return '디저트';
  if (t.includes('restaurant') || cls === 'amenity') return '한식';
  return '기타';
}

function formatShortAddress(addr: Record<string, string> | undefined, displayName: string): string {
  if (!addr) return displayName.split(',').slice(0, 3).join(' ').trim();
  const parts = [
    addr.city || addr.province || addr.state,
    addr.borough || addr.city_district || addr.suburb || addr.quarter,
    addr.road,
    addr.house_number,
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(' ') : displayName.split(',').slice(0, 3).join(' ').trim();
}

async function searchNominatim(term: string, areaHint: MvpArea | null): Promise<ExternalPlaceCandidate[]> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3500);
  try {
    const params = new URLSearchParams({
      q: term,
      format: 'jsonv2',
      addressdetails: '1',
      countrycodes: 'kr',
      limit: '6',
      'accept-language': 'ko',
    });
    if (areaHint) {
      const b = OSM_MAPS[areaHint].bbox;
      params.set('viewbox', `${b.west},${b.north},${b.east},${b.south}`);
    }
    const res = await fetch(`https://nominatim.openstreetmap.org/search?${params.toString()}`, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'dasigam-local-dev/1.0',
      },
    });
    if (!res.ok) return [];
    const rows = (await res.json()) as Array<{
      place_id: number;
      osm_type?: string;
      osm_id?: number;
      lat: string;
      lon: string;
      name?: string;
      display_name: string;
      class?: string;
      type?: string;
      address?: Record<string, string>;
    }>;
    const seen = new Set<string>();
    const out: ExternalPlaceCandidate[] = [];
    for (const r of rows) {
      const lat = Number(r.lat);
      const lng = Number(r.lon);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
      const name = (r.name || r.display_name.split(',')[0] || '').trim();
      if (!name) continue;
      const address = formatShortAddress(r.address, r.display_name);
      const key = `${name}|${address}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({
        osmId: `${r.osm_type ?? 'n'}${r.osm_id ?? r.place_id}`,
        name: name.slice(0, 60),
        area: inferAreaFromCoords(lat, lng, areaHint ?? 'outside'),
        category: inferCategory(r.class, r.type),
        lat: Number(lat.toFixed(6)),
        lng: Number(lng.toFixed(6)),
        address,
      });
    }
    return out;
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

export const GET = withAuth(async ({ req }) => {
  const term = (req.nextUrl.searchParams.get('q') ?? '').trim();
  if (!term || term.length > 50) return ok<ManualSearchResult>({ items: [], external: [] });
  const rawArea = req.nextUrl.searchParams.get('area');
  const areaHint = isOneOf(MVP_AREAS, rawArea) ? rawArea : null;
  const bias = areaHint ? getAreaCenter(areaHint) : null;

  const [items, kakaoRaw] = await Promise.all([
    getPlaceProvider().search(term, 8),
    searchKakaoLocal(term, { bias, size: 8 }),
  ]);

  let resolvedKakao = kakaoRaw;
  if (resolvedKakao !== null && resolvedKakao.length === 0) {
    const coreTerm = normalizeQueryName(term, true);
    if (coreTerm && coreTerm !== term) {
      resolvedKakao = await searchKakaoLocal(coreTerm, { bias, size: 8 });
    }
  }

  let candidates: ExternalPlaceCandidate[];
  if (resolvedKakao !== null) {
    const kakaoCandidates: ExternalPlaceCandidate[] = resolvedKakao.map((doc) => ({
      osmId: `kakao-${doc.id}`,
      name: doc.name,
      area: inferAreaFromCoords(doc.lat, doc.lng, areaHint ?? 'outside'),
      category: doc.detailCategory || doc.category,
      lat: doc.lat,
      lng: doc.lng,
      address: doc.address,
      provider: 'kakao',
      providerPlaceId: doc.id,
    }));
    candidates = kakaoCandidates.length > 0 ? kakaoCandidates : searchBundledPois(term, areaHint, 8);
  } else {
    const localPois = searchBundledPois(term, areaHint, 8);
    const nominatimRaw = localPois.length >= 5 ? ([] as ExternalPlaceCandidate[]) : await searchNominatim(term, areaHint);
    candidates = [...localPois, ...nominatimRaw];
  }

  const existingKeys = new Set(items.map((i: PlaceSummary) => `${i.area}|${i.name.trim().toLowerCase()}`));
  const mergedExternal: ExternalPlaceCandidate[] = [];
  const seenExt = new Set<string>();
  for (const cand of candidates) {
    const key = `${cand.area}|${cand.name.trim().toLowerCase()}`;
    if (existingKeys.has(key) || seenExt.has(key)) continue;
    seenExt.add(key);
    mergedExternal.push(cand);
    if (mergedExternal.length >= 8) break;
  }

  return ok<ManualSearchResult>({ items, external: mergedExternal });
});
