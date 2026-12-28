// Google Places API (New) 어댑터 — 장소 상세(/places/[placeId])의 참고 평점 조회 전용(D-09).
// 약관상 평점 데이터의 영구 DB 저장을 피하고 단기 메모리 캐시(15분)만 사용한다.
// API 키가 없거나 외부 호출이 실패하면 null을 반환해 장소 상세 본문 렌더링을 막지 않는다.
import { AREA_LABELS } from '@/domain/constants';
import type { Area, ExternalRating } from '@/types/api';

const CACHE_TTL_MS = 15 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 3000;

type CacheEntry = { value: ExternalRating | null; expiresAt: number };
const cache = new Map<string, CacheEntry>();

export function clearGooglePlacesCache(): void {
  cache.clear();
}

export type GooglePlaceQuery = {
  placeId: string;
  name: string;
  area: Area;
  lat: number;
  lng: number;
  address: string | null;
};

export async function fetchGooglePlaceRating(
  place: GooglePlaceQuery,
  fetchImpl: typeof fetch = fetch,
): Promise<ExternalRating | null> {
  if (process.env.GOOGLE_PLACES_STUB_MODE === 'sample') {
    return { source: 'google', rating: 4.4, userRatingCount: 128 };
  }

  const apiKey = process.env.GOOGLE_PLACES_API_KEY?.trim();
  if (!apiKey) return null;

  const now = Date.now();
  const cached = cache.get(place.placeId);
  if (cached && cached.expiresAt > now) return cached.value;

  const areaLabel = place.area === 'outside' ? '' : AREA_LABELS[place.area];
  const textQuery = [place.name, place.address ?? areaLabel].filter(Boolean).join(' ');

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const res = await fetchImpl('https://places.googleapis.com/v1/places:searchText', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': apiKey,
        'X-Goog-FieldMask': 'places.rating,places.userRatingCount',
      },
      body: JSON.stringify({
        textQuery,
        languageCode: 'ko',
        maxResultCount: 1,
        locationBias: {
          circle: {
            center: { latitude: place.lat, longitude: place.lng },
            radius: 500.0,
          },
        },
      }),
      signal: controller.signal,
    });

    if (!res.ok) return null;
    const data = (await res.json()) as { places?: Array<{ rating?: number; userRatingCount?: number }> };
    const first = data.places?.[0];
    if (typeof first?.rating !== 'number' || typeof first?.userRatingCount !== 'number') {
      cache.set(place.placeId, { value: null, expiresAt: now + CACHE_TTL_MS });
      return null;
    }

    const result: ExternalRating = {
      source: 'google',
      rating: first.rating,
      userRatingCount: first.userRatingCount,
    };
    cache.set(place.placeId, { value: result, expiresAt: now + CACHE_TTL_MS });
    return result;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
