// (app) 화면의 하단 탭·공통 CTA 노출 규칙. 경로만 보고 정하는 순수 함수(테스트 대상).
// WF 0-1: 하단 탭은 전 화면(S-07·S-10 제외). S-10 중 (app) 안에 있는 /onboarding에서만 숨긴다(리더 기본값 5).
// WF 0-2·tech_design 4절: CTA는 S-01(home)·S-05(record)·S-06(friend)·S-04(place_detail)에만.
//   6-b(/friends/{userId})·/me·/pick에는 두지 않는다(리더 기본값 1).
import type { EntryPoint } from '@/types/api';

export type TabKey = 'home' | 'records' | 'friends' | 'me';

export const TABS: ReadonlyArray<{ key: TabKey; label: string; href: string }> = [
  { key: 'home', label: 'MY', href: '/home' },
  { key: 'records', label: '기록', href: '/records' },
  { key: 'friends', label: '친구', href: '/friends' },
  { key: 'me', label: '설정', href: '/me' },
];

function under(pathname: string, prefix: string): boolean {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

export function showTabsFor(pathname: string): boolean {
  return !under(pathname, '/onboarding');
}

export function activeTabFor(pathname: string): TabKey | null {
  if (pathname === '/' || under(pathname, '/home')) return 'home';
  if (under(pathname, '/records')) return 'records';
  if (under(pathname, '/friends')) return 'friends';
  if (under(pathname, '/me')) return 'me';
  return null;
}

/** 공통 CTA `[ 📷 다녀왔어요 ]`를 둘 화면이면 checkin_started의 entry_point, 아니면 null */
export function ctaEntryPointFor(pathname: string): EntryPoint | null {
  if (pathname === '/' || under(pathname, '/home')) return 'home';
  if (under(pathname, '/records')) return 'record';
  if (pathname === '/friends') return 'friend';
  if (/^\/places\/[^/]+$/.test(pathname)) return 'place_detail';
  return null;
}
