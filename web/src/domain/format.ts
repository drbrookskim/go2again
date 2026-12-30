// REQ-02 AC-4, REQ-05 AC-1 표시 형식. 점수가 아니라 방문 사실(횟수·최근 방문일)만 보여 준다.
import { AREA_LABELS } from './constants';
import { formatMonthDayKst } from './time';
import type { Area } from '@/types/api';

const PROVINCE_SHORT: Record<string, string> = {
  서울특별시: '서울',
  부산광역시: '부산',
  대구광역시: '대구',
  인천광역시: '인천',
  광주광역시: '광주',
  대전광역시: '대전',
  울산광역시: '울산',
  세종특별자치시: '세종',
  경기도: '경기',
  강원특별자치도: '강원',
  강원도: '강원',
  충청북도: '충북',
  충청남도: '충남',
  전북특별자치도: '전북',
  전라북도: '전북',
  전라남도: '전남',
  경상북도: '경북',
  경상남도: '경남',
  제주특별자치도: '제주',
};

/** 주소에서 짧은 지역명 추출(예: "강원특별자치도 강릉시 가작로 8" → "강원 강릉") */
export function shortRegionFromAddress(address: string | null | undefined): string | null {
  if (!address) return null;
  const parts = address.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return null;
  const prov = PROVINCE_SHORT[parts[0]] ?? parts[0].replace(/(특별시|광역시|특별자치시|특별자치도|도)$/, '');
  if (parts.length === 1) return prov || null;
  const second = parts[1].replace(/(시|군|구)$/, '');
  if (!second || second === prov) return prov || null;
  return `${prov} ${second}`;
}

/** 장소의 지역 라벨. MVP 외 지역(`outside`)은 실제 주소에서 지역명을 추출한다. */
export function formatPlaceRegion(area: Area, address?: string | null): string | null {
  if (area !== 'outside' && area !== 'suwon_all') return AREA_LABELS[area];
  return shortRegionFromAddress(address) ?? (area === 'suwon_all' ? AREA_LABELS.suwon_all : null);
}

/** "{N}회 방문 · 최근 MM.DD" (KST). 방문일이 없으면 "{N}회 방문" */
export function formatVisitLine(visitCount: number, lastVisitedAt: string | Date | null): string {
  const head = `${visitCount}회 방문`;
  return lastVisitedAt ? `${head} · 최근 ${formatMonthDayKst(lastVisitedAt)}` : head;
}

/** 친구 행 "{이름} {N}회 · 최근 MM.DD" */
export function formatFriendVisitLine(
  name: string,
  visitCount: number,
  lastVisitedAt: string | Date | null,
): string {
  const head = `${name} ${visitCount}회`;
  return lastVisitedAt ? `${head} · 최근 ${formatMonthDayKst(lastVisitedAt)}` : head;
}

/** 초기 기록자 행 "이름 · 장소 N회 · 최근 MM.DD" (정오표 C-05) */
export function formatSeederLine(
  name: string,
  placeName: string,
  visitCount: number,
  lastVisitedAt: string | Date | null,
): string {
  const head = `${name} · ${placeName} ${visitCount}회`;
  return lastVisitedAt ? `${head} · 최근 ${formatMonthDayKst(lastVisitedAt)}` : head;
}
