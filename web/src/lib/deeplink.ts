// REQ-07 외부 지도 바로가기(D-08: 네이버 지도·카카오맵·구글 지도). tech_design 6.1 URL 형식.
// 다시감은 길찾기·영업시간·예약을 하지 않는다(보완재). 외부 지도 URL은 이 파일에서만 만든다.
// 웹 URL을 쓰므로 앱이 깔려 있으면 앱으로, 없으면 그 지도의 웹 페이지로 열린다(WF S-04 '외부 앱 미설치').
import { AREA_CITY, AREA_LABELS, EXTERNAL_MAP_TARGETS } from '@/domain/constants';
import type { Area, ExternalMapTarget } from '@/types/api';

export { EXTERNAL_MAP_TARGETS };

/** 버튼 문구(WF 0-3) */
export const EXTERNAL_MAP_LABELS: Record<ExternalMapTarget, string> = {
  naver: '네이버 지도',
  kakao: '카카오맵',
  google: '구글 지도',
};

export type DeeplinkPlace = {
  name: string;
  area: Area;
  /** 장소의 공개 좌표(사용자 위치 아님). kakaoPlaceId가 없을 때 카카오맵 핀 위치로 사용 */
  lat?: number | null;
  lng?: number | null;
  address?: string | null;
  /** 카카오 로컬 API의 실제 장소 ID. 있으면 좌표 핀 대신 실제 업체 상세 페이지로 연결 */
  kakaoPlaceId?: string | null;
};

/** 주소에서 구 이름(예: "서울 성동구 …" → "성동구") */
function districtOf(address: string | null | undefined): string | null {
  if (!address) return null;
  const m = address.match(/(\S+구)(?=\s|$)/);
  return m ? m[1] : null;
}

const TRAILING_BRANCH_RE = /\s+(본점|직영점|본관|별관|\d+호점)$/g;
// 괄호로 붙은 지점/관 표기 제거: "가보정 (본점)", "본수원갈비 (수원인계점)", "가보정 (2관)" → "가보정", "본수원갈비"
const TRAILING_PAREN_BRANCH_RE = /\s*\([^)]*(?:본점|지점|직영|관|층|호점|점)[^)]*\)\s*$/;
// 복합 상권 등에서 상호 앞에 띄어쓰기로 붙은 지역 수식어(예: "남문 삼춘옥" → "삼춘옥").
// 붙여 쓴 상호("남문통닭", "행궁다방")는 고유 상호로 보고 건드리지 않는다.
const LEADING_LOCAL_PREFIX_RE = /^(수원|서울|행궁|행궁동|팔달|팔달문|남문|화성|인계|인계동|영통|망포|권선|성수|성수동|연남|연남동|을지로)\s+/;

/** 지도 앱 검색용 상호 정제: 뒤쪽 괄호 지점·관 표기, 공백 지점 수식어, (필요 시) 앞쪽 지역 수식어 제거 */
export function normalizeQueryName(rawName: string, stripLeadingArea: boolean): string {
  let q = rawName.trim();
  let prev = '';
  while (q !== prev) {
    prev = q;
    q = q.replace(TRAILING_PAREN_BRANCH_RE, '').replace(TRAILING_BRANCH_RE, '').trim();
  }
  if (stripLeadingArea) {
    let next = q.replace(LEADING_LOCAL_PREFIX_RE, '').trim();
    while (next && next !== q) {
      q = next;
      next = q.replace(LEADING_LOCAL_PREFIX_RE, '').trim();
    }
  }
  return q || rawName.trim();
}

/**
 * 검색어 = 장소명 + 지역 힌트.
 * - 상권 밖: 주소의 구 이름(없으면 장소명만)
 * - 복합 상권명('·' 포함) 또는 수원 권역: 지도 앱이 중복 수식어('·', '(본점)', '(수원인계점)', '본점')에 취약하므로
 *   정제 후 상호에 이미 도시명(수원)이나 구 이름이 있으면 상호만, 없으면 도시명('수원')을 앞에 하나만 붙인다.
 * - 단일 서울 상권명(예: '서울 성수'): 뒤쪽 지점 수식어만 걷어내고 기존 형식 유지(tech_design 6.1).
 */
export function searchQueryFor(place: DeeplinkPlace): string {
  if (place.area === 'outside') {
    const clean = normalizeQueryName(place.name, false);
    const district = districtOf(place.address);
    return district ? `${clean} ${district}` : clean;
  }
  const label = AREA_LABELS[place.area];
  const city = AREA_CITY[place.area];
  if (label.includes('·') || city === '수원') {
    const clean = normalizeQueryName(place.name, label.includes('·'));
    if (clean.includes(city)) return clean;
    return `${city} ${clean}`;
  }
  return `${normalizeQueryName(place.name, false)} ${label}`;
}

export function buildExternalMapUrl(target: ExternalMapTarget, place: DeeplinkPlace): string {
  switch (target) {
    case 'naver':
      return `https://map.naver.com/p/search/${encodeURIComponent(searchQueryFor(place))}`;
    case 'kakao': {
      const kakaoId = place.kakaoPlaceId?.trim();
      if (kakaoId) {
        return `https://place.map.kakao.com/${encodeURIComponent(kakaoId)}`;
      }
      if (
        typeof place.lat === 'number' &&
        typeof place.lng === 'number' &&
        (place.lat !== 0 || place.lng !== 0)
      ) {
        return `https://map.kakao.com/link/map/${encodeURIComponent(place.name)},${place.lat},${place.lng}`;
      }
      return `https://map.kakao.com/link/search/${encodeURIComponent(searchQueryFor(place))}`;
    }
    case 'google':
      return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(searchQueryFor(place))}`;
  }
}
