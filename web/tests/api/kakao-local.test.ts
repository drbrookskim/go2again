import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  extractKakaoDetailCategory,
  mapKakaoCategory,
  searchKakaoLocal,
  searchKakaoLocalPage,
} from '@/server/adapters/kakao-local';

describe('kakao-local adapter', () => {
  const origKey = process.env.KAKAO_REST_API_KEY;

  beforeEach(() => {
    delete process.env.KAKAO_REST_API_KEY;
  });

  afterEach(() => {
    if (origKey === undefined) delete process.env.KAKAO_REST_API_KEY;
    else process.env.KAKAO_REST_API_KEY = origKey;
  });

  it('KAKAO_REST_API_KEY가 없으면 외부 호출 없이 null을 반환한다', async () => {
    const mockFetch = vi.fn();
    const res = await searchKakaoLocal('할맥', {}, mockFetch as unknown as typeof fetch);
    expect(res).toBeNull();
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it('카카오 키워드 검색 요청 헤더·좌표 바이어스·응답 좌표를 정확히 매핑한다', async () => {
    process.env.KAKAO_REST_API_KEY = 'test-kakao-key';
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        documents: [
          {
            id: '123456',
            place_name: '역전할머니맥주 수원망포역점',
            category_name: '음식점 > 술집 > 호프,요리주점',
            category_group_code: 'FD6',
            road_address_name: '경기 수원시 영통구 영통로 123',
            address_name: '경기 수원시 영통구 망포동 456',
            x: '127.056789',
            y: '37.245678',
          },
          {
            id: '123456', // duplicate id should be deduped
            place_name: '역전할머니맥주 수원망포역점',
            category_name: '음식점 > 술집 > 호프,요리주점',
            x: '127.056789',
            y: '37.245678',
          },
        ],
      }),
    });

    const res = await searchKakaoLocal(
      '할맥',
      { bias: { lat: 37.245, lng: 127.056 }, size: 8 },
      mockFetch as unknown as typeof fetch,
    );

    expect(mockFetch).toHaveBeenCalledTimes(1);
    const [url, init] = mockFetch.mock.calls[0] as [string, RequestInit];
    const parsed = new URL(url);
    expect(parsed.origin + parsed.pathname).toBe('https://dapi.kakao.com/v2/local/search/keyword.json');
    expect(parsed.searchParams.get('query')).toBe('할맥');
    expect(parsed.searchParams.get('x')).toBe('127.056');
    expect(parsed.searchParams.get('y')).toBe('37.245');
    expect(parsed.searchParams.get('radius')).toBeNull();
    expect((init.headers as Record<string, string>).Authorization).toBe('KakaoAK test-kakao-key');

    expect(res).toEqual([
      {
        id: '123456',
        name: '역전할머니맥주 수원망포역점',
        category: '주점',
        detailCategory: '호프·주점',
        lat: 37.245678,
        lng: 127.056789,
        address: '경기 수원시 영통구 영통로 123',
      },
    ]);
  });

  it('외부 API 오류 시 예외를 던지지 않고 null을 반환한다', async () => {
    process.env.KAKAO_REST_API_KEY = 'test-kakao-key';
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const mockFetch = vi.fn().mockResolvedValue({ ok: false, status: 401 });

    const res = await searchKakaoLocal('할맥', {}, mockFetch as unknown as typeof fetch);
    expect(res).toBeNull();
    warnSpy.mockRestore();
  });

  it('카카오 카테고리명을 다시감 분류로 매핑한다', () => {
    expect(mapKakaoCategory('음식점 > 술집 > 호프,요리주점', 'FD6')).toBe('주점');
    expect(mapKakaoCategory('음식점 > 일식 > 이자카야', 'FD6')).toBe('주점');
    expect(mapKakaoCategory('음식점 > 카페 > 커피전문점', 'CE7')).toBe('카페');
    expect(mapKakaoCategory('음식점 > 카페 > 빵집', 'CE7')).toBe('베이커리');
    expect(mapKakaoCategory('음식점 > 한식 > 육류,고기', 'FD6')).toBe('고기');
    expect(mapKakaoCategory('음식점 > 치킨', 'FD6')).toBe('치킨');
    expect(mapKakaoCategory('음식점 > 분식', 'FD6')).toBe('분식');
    expect(mapKakaoCategory('음식점 > 일식 > 초밥,롤', 'FD6')).toBe('일식');
    expect(mapKakaoCategory('음식점 > 중식 > 중국요리', 'FD6')).toBe('중식');
    expect(mapKakaoCategory('음식점 > 양식 > 이탈리안', 'FD6')).toBe('양식');
    expect(mapKakaoCategory('음식점 > 한식 > 국밥', 'FD6')).toBe('한식');
    expect(mapKakaoCategory('가정,생활 > 편의점', 'CS2')).toBe('기타');
  });

  it('카카오 세부 카테고리를 그대로 추출해 자동 분류에 사용한다', () => {
    expect(extractKakaoDetailCategory('음식점 > 한식 > 해장국', 'FD6')).toBe('해장국');
    expect(extractKakaoDetailCategory('음식점 > 한식 > 찌개,전골', 'FD6')).toBe('찌개·전골');
    expect(extractKakaoDetailCategory('음식점 > 술집 > 호프,요리주점', 'FD6')).toBe('호프·주점');
    expect(extractKakaoDetailCategory('음식점 > 술집 > 실내포장마차', 'FD6')).toBe('포장마차');
    expect(extractKakaoDetailCategory('음식점 > 카페 > 커피전문점', 'CE7')).toBe('카페');
    expect(extractKakaoDetailCategory('음식점 > 카페 > 빵집', 'CE7')).toBe('베이커리');
    expect(extractKakaoDetailCategory('음식점 > 한식 > 육류,고기', 'FD6')).toBe('고기');
    expect(extractKakaoDetailCategory('음식점 > 술집 > 실내포장마차 > 한신포차', 'FD6', '한신포차')).toBe('포장마차');
    expect(extractKakaoDetailCategory('음식점 > 술집 > 호프,요리주점 > 역전할머니맥주', 'FD6', '역전할머니맥주 수원망포역점')).toBe('호프·주점');
    expect(extractKakaoDetailCategory('가정,생활 > 편의점', 'CS2')).toBe('기타');
  });

  it('searchKakaoLocalPage는 page·size·isEnd·categoryGroupCode를 반환한다', async () => {
    process.env.KAKAO_REST_API_KEY = 'test-kakao-key';
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        meta: { is_end: false },
        documents: [
          {
            id: '999',
            place_name: '모노 빌딩',
            category_name: '부동산 > 빌딩',
            category_group_code: '',
            x: '127.0',
            y: '37.2',
          },
          {
            id: '1000',
            place_name: '모노 카페',
            category_name: '음식점 > 카페 > 커피전문점',
            category_group_code: 'CE7',
            x: '127.01',
            y: '37.21',
          },
        ],
      }),
    });

    const res = await searchKakaoLocalPage(
      '모노',
      { size: 15, page: 2 },
      mockFetch as unknown as typeof fetch,
    );
    const [url] = mockFetch.mock.calls[0] as [string, RequestInit];
    const parsed = new URL(url);
    expect(parsed.searchParams.get('size')).toBe('15');
    expect(parsed.searchParams.get('page')).toBe('2');
    expect(res?.isEnd).toBe(false);
    expect(res?.candidates[1].categoryGroupCode).toBe('CE7');
  });
});
