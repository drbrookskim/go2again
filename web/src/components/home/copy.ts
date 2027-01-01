// S-01·S-04 문구. WF v3(정오표 C-05 반영) 그대로. 점수·저장 수·친구 수·방문 합계는 쓰지 않는다.
import type { FriendVisit } from '@/types/api';

// S-01
export const HOME_TITLE = 'Go2Again';
export const areaSectionTitle = (areaLabel: string) => `${areaLabel} · 친구가 다시 간 곳`;
export const MORE = '더 보기';
export const SAVE = 'MY';
export const SAVED = 'MY 등록됨';
/** EX-08 */
export const AREA_EMPTY = '아직 이 동네에 친구 기록이 없어요. 가본 곳을 골라 담거나 친구를 초대해 보세요';
export const PICK_PLACES = '공개 맛집에서 골라보기';
export const INVITE_FRIENDS = '친구 초대하기';
export const SEEDERS_TITLE = '초기 기록자';

/** 카드 친구 줄: "민수 4회 · 지은 3회 다시 감"(REQ-04 AC-5). 응답 순서(방문 횟수 ↓) 그대로 */
export function friendsLine(friends: FriendVisit[]): string {
  return `${friends.map((f) => `${f.name} ${f.visitCount}회`).join(' · ')} 다시 감`;
}

// S-04
export const BACK = '뒤로';
export const FRIEND_RECORDS_TITLE = '친구가 다시 간 기록';
export const NO_FRIEND_RECORDS = '친구가 다시 간 기록은 아직 없어요';
export const myRecordLine = (line: string) => `내 기록: ${line}`;
/** EX-07 */
export const NEEDS_CHECK = '확인 필요: 정보가 바뀌었을 수 있어요';
export const REPORT = '정보가 달라요';
export const REPORT_THANKS = '알려 주셔서 고마워요';

export const googleRatingLine = (rating: number, count: number): string =>
  `Google 지도 참고 ${rating.toFixed(1)} · 리뷰 ${count.toLocaleString('ko-KR')}건`;
