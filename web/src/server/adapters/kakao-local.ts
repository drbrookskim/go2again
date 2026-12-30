// 카카오 로컬 키워드 검색 어댑터 — 수동 입력 체크인용 상호·주소·좌표 검색.
// KAKAO_REST_API_KEY가 없거나 외부 호출이 실패하면 null을 반환해 기존 로컬 POI·Nominatim 폴백으로 넘어간다.
const KAKAO_KEYWORD_ENDPOINT = 'https://dapi.kakao.com/v2/local/search/keyword.json';
const REQUEST_TIMEOUT_MS = 3500;

export type KakaoLocalCandidate = {
  id: string;
  name: string;
  category: string;
  detailCategory: string;
  lat: number;
  lng: number;
  address: string;
  phone?: string;
};

export type KakaoSearchOptions = {
  /** 검색 우선순위 보정용 기준 좌표(WGS84). 반경 제한(radius) 없이 정확도순으로 가깝고 관련도 높은 결과를 우선한다 */
  bias?: { lat: number; lng: number } | null;
  size?: number;
  page?: number;
};

export type KakaoRankedCandidate = KakaoLocalCandidate & {
  categoryGroupCode?: string;
};

export type KakaoSearchPageResult = {
  candidates: KakaoRankedCandidate[];
  isEnd: boolean;
};

type KakaoKeywordDocument = {
  id?: string;
  place_name?: string;
  category_name?: string;
  category_group_code?: string;
  road_address_name?: string;
  address_name?: string;
  phone?: string;
  x?: string; // longitude
  y?: string; // latitude
};

export function mapKakaoCategory(categoryName?: string, categoryGroupCode?: string): string {
  const c = (categoryName ?? '').toLowerCase();
  const code = (categoryGroupCode ?? '').toUpperCase();

  if (/베이커리|제과|빵집/.test(c)) return '베이커리';
  if (/디저트|아이스크림|도넛|케이크|마카롱|떡/.test(c)) return '디저트';
  if (/카페|커피|찻집/.test(c) || code === 'CE7') return '카페';
  if (/술집|주점|호프|포장마차|이자카야|와인바|칵테일|맥주|요리주점|유흥주점/.test(c)) return '주점';
  if (/치킨/.test(c)) return '치킨';
  if (/육류|고기|삼겹살|갈비|곱창|막창|소고기|돼지고기|한우/.test(c)) return '고기';
  if (/분식|떡볶이|김밥|순대|라면/.test(c)) return '분식';
  if (/일식|초밥|라멘|돈까스|돈가스|우동|소바|참치|생선회|회/.test(c)) return '일식';
  if (/중식|중국요리|짜장|짬뽕|마라|딤섬|양꼬치/.test(c)) return '중식';
  if (/양식|이탈리안|피자|파스타|스테이크|버거|브런치|프렌치|멕시칸/.test(c)) return '양식';
  if (/한식|국밥|찌개|냉면|국수|백반|칼국수|해장국|한정식|삼계탕|설렁탕|감자탕|족발|보쌈/.test(c)) return '한식';
  if (code === 'FD6') return '한식';
  return '기타';
}

/**
 * 카카오 `category_name`의 세부 업종을 추출한다.
 * 예) "음식점 > 한식 > 해장국" → "해장국", "음식점 > 술집 > 호프,요리주점" → "호프·요리주점",
 *     "음식점 > 한식 > 찌개,전골" → "찌개·전골", "음식점 > 한식 > 육류,고기" → "고기".
 */
export function extractKakaoDetailCategory(
  categoryName?: string,
  categoryGroupCode?: string,
  placeName?: string,
): string {
  const parts = (categoryName ?? '')
    .split('>')
    .map((s) => s.trim())
    .filter(Boolean);
  if (parts.length === 0) return mapKakaoCategory(categoryName, categoryGroupCode);
  // 음식점·카페 외 업종은 기존 안전 매핑 사용
  if (parts[0] !== '음식점' && (categoryGroupCode ?? '').toUpperCase() !== 'FD6' && (categoryGroupCode ?? '').toUpperCase() !== 'CE7') {
    return mapKakaoCategory(categoryName, categoryGroupCode);
  }
  // 프랜차이즈 브랜드명이 마지막 뎁스로 붙어 있으면(예: "... > 실내포장마차 > 한신포차") 상위 업종 사용
  const compactPlace = (placeName ?? '').replace(/\s+/g, '').toLowerCase();
  while (parts.length > 1) {
    const compactLeaf = parts[parts.length - 1].replace(/\s+/g, '').toLowerCase();
    if (compactPlace && compactLeaf.length >= 2 && compactPlace.includes(compactLeaf)) {
      parts.pop();
      continue;
    }
    break;
  }
  const leaf = parts[parts.length - 1];
  if (!leaf || leaf === '음식점') return mapKakaoCategory(categoryName, categoryGroupCode);

  const normalized = leaf.replace(/\s*,\s*/g, '·');
  if (normalized === '커피전문점' || normalized === '테마카페') return '카페';
  if (normalized === '제과·베이커리' || normalized === '빵집') return '베이커리';
  if (normalized === '육류·고기') return '고기';
  if (normalized === '호프·요리주점') return '호프·주점';
  if (normalized === '실내포장마차') return '포장마차';
  if (normalized === '중국요리') return '중식';
  if (normalized.length > 10) return normalized.split('·')[0].slice(0, 10);
  return normalized;
}

/** 카카오 로컬 키워드 검색(페이지네이션·업종 그룹 코드 포함). 실패 시 null 반환. */
export async function searchKakaoLocalPage(
  query: string,
  options: KakaoSearchOptions = {},
  fetchImpl: typeof fetch = fetch,
): Promise<KakaoSearchPageResult | null> {
  const apiKey = process.env.KAKAO_REST_API_KEY?.trim();
  if (!apiKey) return null;

  const term = query.trim();
  if (!term) return { candidates: [], isEnd: true };

  const size = Math.min(15, Math.max(1, Math.trunc(options.size ?? 15)));
  const page = Math.min(45, Math.max(1, Math.trunc(options.page ?? 1)));
  const params = new URLSearchParams({
    query: term,
    size: String(size),
    page: String(page),
    sort: 'accuracy',
  });
  if (options.bias && Number.isFinite(options.bias.lat) && Number.isFinite(options.bias.lng)) {
    params.set('x', String(options.bias.lng));
    params.set('y', String(options.bias.lat));
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const res = await fetchImpl(`${KAKAO_KEYWORD_ENDPOINT}?${params.toString()}`, {
      method: 'GET',
      headers: {
        Authorization: `KakaoAK ${apiKey}`,
      },
      signal: controller.signal,
    });
    if (!res.ok) {
      console.warn(`[kakao-local] search failed with status ${res.status}`);
      return null;
    }

    const data = (await res.json()) as {
      documents?: KakaoKeywordDocument[];
      meta?: { is_end?: boolean };
    };
    const docs = Array.isArray(data.documents) ? data.documents : [];
    const seen = new Set<string>();
    const out: KakaoRankedCandidate[] = [];

    for (const doc of docs) {
      const id = (doc.id ?? '').trim();
      const name = (doc.place_name ?? '').trim();
      const lng = Number(doc.x);
      const lat = Number(doc.y);
      if (!id || !name || !Number.isFinite(lat) || !Number.isFinite(lng)) continue;
      if (seen.has(id)) continue;
      seen.add(id);

      const address = (doc.road_address_name || doc.address_name || '').trim();
      const groupCode = (doc.category_group_code ?? '').trim().toUpperCase() || undefined;
      out.push({
        id,
        name: name.slice(0, 60),
        category: mapKakaoCategory(doc.category_name, doc.category_group_code),
        detailCategory: extractKakaoDetailCategory(doc.category_name, doc.category_group_code, name),
        lat: Number(lat.toFixed(6)),
        lng: Number(lng.toFixed(6)),
        address: address.slice(0, 200),
        ...(doc.phone?.trim() ? { phone: doc.phone.trim().slice(0, 40) } : {}),
        ...(groupCode ? { categoryGroupCode: groupCode } : {}),
      });
    }
    return {
      candidates: out,
      isEnd: Boolean(data.meta?.is_end ?? docs.length < size),
    };
  } catch (err) {
    const message = err instanceof Error ? err.name : 'unknown';
    console.warn(`[kakao-local] search error (${message})`);
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function searchKakaoLocal(
  query: string,
  options: KakaoSearchOptions = {},
  fetchImpl: typeof fetch = fetch,
): Promise<KakaoLocalCandidate[] | null> {
  const pageResult = await searchKakaoLocalPage(query, { ...options, size: options.size ?? 8 }, fetchImpl);
  if (!pageResult) return null;
  return pageResult.candidates.map((c) => ({
    id: c.id,
    name: c.name,
    category: c.category,
    detailCategory: c.detailCategory,
    lat: c.lat,
    lng: c.lng,
    address: c.address,
    ...(c.phone ? { phone: c.phone } : {}),
  }));
}

const phoneCache = new Map<string, { phone: string | null; expiresAt: number }>();
const PHONE_CACHE_TTL_MS = 1000 * 60 * 60 * 6; // 6시간 메모리 캐시

/** 공식 카카오 로컬 키워드 API로 특정 카카오 장소 ID의 전화번호를 조회한다(실패 시 null). */
export async function fetchKakaoPlacePhone(
  placeName: string,
  kakaoPlaceId: string,
  bias?: { lat: number; lng: number } | null,
): Promise<string | null> {
  if (!process.env.KAKAO_REST_API_KEY?.trim() || !kakaoPlaceId.trim()) return null;
  const cached = phoneCache.get(kakaoPlaceId);
  if (cached && cached.expiresAt > Date.now()) return cached.phone;

  const cleanQuery = placeName.replace(/\s*\([^)]*\)\s*$/, '').trim() || placeName.trim();
  const candidates = await searchKakaoLocal(cleanQuery, { bias, size: 5 });
  if (!candidates) return null;
  const exact = candidates.find((c) => c.id === kakaoPlaceId);
  const phone = exact?.phone?.trim() || null;
  phoneCache.set(kakaoPlaceId, { phone, expiresAt: Date.now() + PHONE_CACHE_TTL_MS });
  return phone;
}
