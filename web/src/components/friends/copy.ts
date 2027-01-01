// S-06·S-10 문구. WF v3 그대로(+ 리더 기본값 3·4). 바꾸려면 리더에게 먼저 알린다.
// 친구 수 숫자는 어디에도 쓰지 않는다(REQ-03 AC-4).

// S-06
export const FRIENDS_TITLE = '친구';
export const SEND_INVITE = '초대 링크 보내기';
export const FIND_CONTACTS = '연락처에서 찾기';
export const INCOMING_TITLE = '받은 친구요청';
export const ACCEPT = '수락';
export const LATER = '나중에';
export const MY_FRIENDS_TITLE = '내 친구들';
export const NO_FRIENDS = '아직 연결된 친구가 없어요. 초대 링크를 보내 친구를 연결해 보세요';
export const NO_REQUESTS = '받은 요청이 없어요';
/** EX-12 연락처 미지원·거부 */
export const CONTACTS_UNAVAILABLE = '초대 링크를 보내 친구를 연결해 보세요';
export const REQUEST = '요청';
export const REQUESTED = '요청함';
/** 리더 기본값 4 */
export const ALREADY_FRIEND = '이미 친구예요';
export const ACCEPT_INCOMING = '수락하기';
export const INVITE_LINK_LABEL = '초대 링크';

// S-10 소개
export const WELCOME_LINE1 = '별 다섯 개보다,';
export const WELCOME_LINE2 = '친구가 세 번 간 집.';
export const WELCOME_SUB = '리뷰 없이 3초 만에 체크인하고, 두 번 이상 간 내 진짜 단골집만 링크 하나로 공유해요.';
export const START = '시작하기';

// S-10 가입 후
export const invitedBy = (name: string) => `${name} 님이 초대했어요`;
export const INVITE_BODY = '서로 친구가 되면 다시 간 곳을 볼 수 있어요';
export const FOLLOW_BACK = '친구요청 수락';
export const becameFriends = (name: string) => `${name} 님과 친구가 됐어요`;
export const askRequest = (name: string) => `${name} 님에게 친구요청을 보낼까요?`;
export const requestBody = (name: string) => `${name} 님이 수락하면 친구가 돼요`;
export const SEND_REQUEST = '요청 보내기';
export const requestSent = (name: string) => `요청을 보냈어요. ${name} 님이 수락하면 친구가 돼요`;
export const SIGNUP_FAILED = '가입하지 못했어요';
