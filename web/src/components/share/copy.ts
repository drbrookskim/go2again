// S-07·S-08·6-b 문구. WF v3 그대로(+ 리더 기본값 3). 미인증·보류 수치와 친구 수는 쓰지 않는다.

// S-07
export const BRAND = 'Go2Again 고고맛집';
export const ownerTitle = (name: string) => `${name} 님의 공유한 내 맛집`;
export const LANDING_SUB = '두 번 이상 다시 간 곳이에요';
export const TAGLINE = '별 다섯 개보다, 친구가 세 번 간 집.';
export const START_CTA = 'Go2Again 고고맛집 시작하기';
/** EX-10 */
export const MAP_CLOSED = '지금은 볼 수 없는 지도예요';
export const MAP_EMPTY = '아직 두 번 이상 다시 간 곳이 없어요';
export const MAP_LOAD_FAILED = '지도를 불러오지 못했어요';

// S-08
export const VISIBILITY_TITLE = '친구들과의 맛집 지도';
export const VISIBILITY_QUESTION = '공유한 내 맛집 목록을 누구에게 보여 줄까요?';
export const VISIBILITY_OPTIONS = [
  { value: 'private', label: '나만 보기', desc: '나만 볼 수 있어요' },
  { value: 'friends', label: '친구 공개', desc: '맞팔 친구만 볼 수 있어요' },
  { value: 'link', label: '전체공개', desc: '누구나 볼 수 있고 공유 링크도 열려요' },
] as const;
export const MAKE_LINK = '공유한 내 맛집 지도 링크 만들기';
export const MAKE_LINK_DISABLED = '전체공개로 바꾸면 만들 수 있어요';
export const LOCATION_NOTICE_1 = '위치는 체크인할 때 한 번만 써요.';
export const LOCATION_NOTICE_2 = '이동 경로는 남기지 않아요.';
export const LINK_OFF_TOAST = '전체공개를 껐어요. 이미 보낸 링크는 열리지 않아요';
export const PRIVATE_TOAST = '친구에게도 보이지 않아요';
export const CHANGE_FAILED = '바꾸지 못했어요';
export const SHARE_LINK_LABEL = '공유한 내 맛집 지도 링크';

// 6-b
export const friendMapTitle = (name: string) => `${name}'s 공유 맛집`;
export const FRIEND_MAP_EMPTY = '아직 볼 수 있는 기록이 없어요';
