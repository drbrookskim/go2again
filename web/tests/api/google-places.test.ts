import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearGooglePlacesCache, fetchGooglePlaceRating } from '@/server/adapters/google-places';

const SAMPLE_PLACE = {
  placeId: 'pl_sn_01',
  name: '성수 소바집',
  area: 'seongsu' as const,
  lat: 37.5445,
  lng: 127.0557,
  address: '서울 성동구 연무장길 1',
};

describe('google-places adapter', () => {
  const origKey = process.env.GOOGLE_PLACES_API_KEY;
  const origStub = process.env.GOOGLE_PLACES_STUB_MODE;

  beforeEach(() => {
    clearGooglePlacesCache();
    delete process.env.GOOGLE_PLACES_API_KEY;
    delete process.env.GOOGLE_PLACES_STUB_MODE;
  });

  afterEach(() => {
    if (origKey === undefined) delete process.env.GOOGLE_PLACES_API_KEY;
    else process.env.GOOGLE_PLACES_API_KEY = origKey;
    if (origStub === undefined) delete process.env.GOOGLE_PLACES_STUB_MODE;
    else process.env.GOOGLE_PLACES_STUB_MODE = origStub;
  });

  it('API 키가 없으면 외부 호출 없이 null을 반환한다', async () => {
    const mockFetch = vi.fn();
    const res = await fetchGooglePlaceRating(SAMPLE_PLACE, mockFetch as unknown as typeof fetch);
    expect(res).toBeNull();
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it('GOOGLE_PLACES_STUB_MODE=sample이면 고정 샘플 평점을 반환한다', async () => {
    process.env.GOOGLE_PLACES_STUB_MODE = 'sample';
    const res = await fetchGooglePlaceRating(SAMPLE_PLACE);
    expect(res).toEqual({ source: 'google', rating: 4.4, userRatingCount: 128 });
  });

  it('Google Places API 응답을 파싱하고 15분 캐시를 재사용한다', async () => {
    process.env.GOOGLE_PLACES_API_KEY = 'test-key';
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ places: [{ rating: 4.6, userRatingCount: 312 }] }),
    });

    const first = await fetchGooglePlaceRating(SAMPLE_PLACE, mockFetch as unknown as typeof fetch);
    const second = await fetchGooglePlaceRating(SAMPLE_PLACE, mockFetch as unknown as typeof fetch);

    expect(first).toEqual({ source: 'google', rating: 4.6, userRatingCount: 312 });
    expect(second).toEqual({ source: 'google', rating: 4.6, userRatingCount: 312 });
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it('외부 API 오류 시 예외를 던지지 않고 null을 반환한다', async () => {
    process.env.GOOGLE_PLACES_API_KEY = 'test-key';
    const mockFetch = vi.fn().mockResolvedValue({ ok: false, status: 500 });

    const res = await fetchGooglePlaceRating(SAMPLE_PLACE, mockFetch as unknown as typeof fetch);
    expect(res).toBeNull();
  });
});
