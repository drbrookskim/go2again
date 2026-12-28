// S-02·S-03 문구. WF v3 + 정오표(C-04) 그대로 옮긴 것이다. 바꾸려면 리더에게 먼저 알린다.

// S-02 단계 A
export const CHOOSE_TITLE = '어디서 다녀왔다고 알려 드릴까요?';
export const METHOD_RECEIPT = '카메라';
export const METHOD_RECEIPT_SUB = '상호명 촬영';
export const METHOD_LOCATION = '현재 위치';
export const METHOD_LOCATION_SUB = 'GPS · 동의 필요';
export const METHOD_MANUAL = '수동 입력';
export const METHOD_MANUAL_SUB = '검색 · 직접 입력';
export const CLOSE_LABEL = '닫기';

// S-02 로딩
export const LOCATING = '근처 장소를 찾고 있어요';
export const READING_RECEIPT = '영수증을 읽고 있어요';

// S-02 B-1 근처 후보
export const CANDIDATES_TITLE = '근처에 이런 곳이 있어요';
export const SELECT_LABEL = '선택';
export const NOT_HERE = '찾는 곳이 없나요?';
export const RECORD_WITH_RECEIPT = '영수증으로 기록하기';
/** EX-06 후보 없음 */
export const NO_CANDIDATES = '찾는 곳이 없나요? 영수증으로 기록해 주세요';

// EX-01 위치 권한 거부
export const LOCATION_DENIED_NOTICE = '위치 없이도 괜찮아요. 영수증으로 기록할게요';

// EX-05 영수증 인식 실패(정오표 C-04)
export const RECEIPT_UNREADABLE = '영수증을 읽지 못했어요. 다시 찍거나, 현재 위치로 기록하거나, 장소를 검색해 주세요';
export const RETAKE = '다시 찍기';
export const RECORD_WITH_LOCATION = '현재 위치로 기록';
export const SEARCH_PLACE = '장소 검색';

// S-02 B-3 장소 검색
export const SEARCH_TITLE = '어디를 다녀왔나요?';
export const SEARCH_PLACEHOLDER = '장소 이름 검색';
export const SEARCH_EMPTY = '찾는 곳이 없어요. 현재 위치로 기록해 보세요';

// EX-09 장소 미선택
export const PICK_PLACE_HINT = '어디를 다녀왔는지 골라 주세요';

// EX-03 네트워크 끊김
export const OFFLINE_TOAST = '연결되면 바로 기록할게요';

/** 연결 뒤 서버가 거절한 오프라인 건(리더 결정 2026-11-22) */
export const offlineDroppedToast = (n: number) => `오프라인 기록 ${n}건을 저장하지 못했어요`;

// 저장 실패(네트워크 정상)
export const SAVE_FAILED = '기록하지 못했어요';

// S-03
export const RESULT_FIRST_TITLE = '기록했어요';
export const RESULT_PERSONAL_FIRST_SUB = '나만의 맛집에 등록했어요 · 인증 2회부터 친구 공개';
export const RESULT_PERSONAL_SUB = '나만의 맛집에 등록했어요';
export const RESULT_PROMOTED_TITLE = '2번째 방문이에요!';
export const RESULT_PROMOTED_SUB = '공유한 내 맛집에 올라갔어요';
export const resultNthTitle = (n: number) => `${n}번째 방문이에요`;
export const RESULT_HELD_TITLE = '방문 기록을 확인하고 있어요';
export const RESULT_HELD_BODY = '확인되면 횟수에 반영돼요';
export const RESULT_OFFLINE_PREFIX = '연결되어 기록했어요';
export const MEMO_OPEN = '한 줄 메모 남기기 (선택)';
export const CONFIRM = '확인';
export const MEMO_TITLE = '한 줄 메모 (선택)';
export const MEMO_SAVE = '저장';
export const MEMO_FAILED = '메모를 저장하지 못했어요';
/** D-15-c 미인증 체크인(응답 status='unverified') 안내 */
export const RESULT_UNVERIFIED = '기록했어요. 영수증이나 위치로 인증하면 공유한 내 맛집 횟수에 들어가요';
/** S-03 렌더 실패 시 대체 토스트 */
export const RESULT_FALLBACK_TOAST = '기록했어요';
