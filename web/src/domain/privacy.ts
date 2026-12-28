// REQ-06 공개 범위 규칙(순수 함수). 기본값 friends(D-01). 숨긴 사실은 드러내지 않는다(REQ-06 AC-6).
import type { Visibility } from '@/types/api';

/** 맞팔 친구에게 보이는가: 맞팔이고 주인의 공개 범위가 friends 또는 link(REQ-04 AC-2·AC-8, REQ-14 AC-2) */
export function visibleToFriend(isMutualFriend: boolean, ownerVisibility: string): boolean {
  return isMutualFriend && (ownerVisibility === 'friends' || ownerVisibility === 'link');
}

/** 웹 링크(/m/[handle])로 열리는가: link만(REQ-05 AC-4, EX-10) */
export function openableByLink(ownerVisibility: string): boolean {
  return ownerVisibility === 'link';
}

/** 초기 기록자로 노출해도 되는가: 시딩 사용자이고 명시적 동의가 있고 나만 보기가 아님(REQ-04 AC-7, D-13) */
export function exposableAsSeeder(u: { isSeeder: boolean; seederConsentAt: Date | null; visibility: string }): boolean {
  return u.isSeeder && u.seederConsentAt !== null && (u.visibility as Visibility) !== 'private';
}
