// S-05·S-09 문구. WF v3(정오표 C-05 반영)와 리더 결정 Q-12·Q-15 그대로. 바꾸려면 리더에게 먼저 알린다.
import { formatVisitLine } from '@/domain/format';

// S-05
export const RECORDS_TITLE = '북마크';
export const TAB_ALL = '전체';
export const TAB_COLLECTIONS = '컬렉션';
export const ACTUAL_VISITS = '실제방문';
export const PLANNED_VISITS = '방문예정';
export const MY_PLACES = '공유한 내 맛집';
export const PERSONAL_PLACES = '나만의 맛집';
export const HELD_PLACES = '확인 중인 방문';
export const ONCE_PLACES = '한 번 다녀온 곳';
export const ZERO_PLACES = '방문 0회인 곳';
export const RECORDS_EMPTY = '아직 기록이 없어요. 다녀온 곳이 있다면 아래 버튼으로 남겨 보세요';
export const PENDING_OFFLINE = '연결되면 바로 기록할게요';
/** "장소명 · N회 방문 · 최근 MM.DD" (REQ-02 AC-4) */
export const placeVisitLine = (name: string, visitCount: number, lastVisitedAt: string | null) =>
  visitCount > 0 ? `${name} · ${formatVisitLine(visitCount, lastVisitedAt)}` : `${name} · 방문 0회`;
/** Q-12: 미인증만 있는 장소 */
export const unverifiedLine = (name: string, n: number) => `${name} · 방문 0회 · 인증 전 기록 ${n}건`;
/** Q-15: 보류만 있는 장소 */
export const heldLine = (name: string) => `${name} · 방문 기록을 확인하고 있어요`;

// 컬렉션(REQ-09)
export const NEW_COLLECTION = '+ 새 컬렉션';
export const NEW_COLLECTION_TITLE = '새 컬렉션';
export const NAME_LABEL = '이름';
export const NAME_SUGGESTIONS = ['찐맛집', '부모님 모시고'] as const;
export const COLLECTION_PRIVATE = '컬렉션은 나만 볼 수 있어요';
export const CREATE = '만들기';
export const COLLECTIONS_EMPTY = '컬렉션을 만들어 장소를 묶어 보세요';
export const ADD = '넣기';
export const REMOVE = '빼기';

// S-09
export const PICK_TITLE = '공개 맛집에서 골라보기';
export const PICK_EMPTY_LINE = '아직 이 동네에 친구 기록이 없어요. 가본 곳을 골라 담거나 친구를 초대해 보세요';
export const INVITE_FRIENDS = '친구 초대하기';
export const PICK_NOTICE_1 = "체크한 곳은 기록의 '방문예정'으로 들어가요. (MY 미등록)";
export const PICK_NOTICE_2 = '다녀온 뒤 영수증·위치로 2번 인증하면 공유한 내 맛집이 돼요';
export const pickButton = (n: number) => `선택한 ${n}곳 담기`;
export const PICKING = '담는 중이에요';
export const PICK_FAILED = '담지 못했어요. 나중에 다시 시도하거나 친구를 초대해 보세요';
export const NO_SEED_PLACES = '이 동네는 아직 고를 수 있는 곳이 없어요';
