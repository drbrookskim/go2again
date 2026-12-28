// 다시감 도메인 상수. tech_design v3 3.1 표의 값을 한 곳에 모은다(TD-01).
// 열거값은 Prisma String 열로 저장하고 여기서 허용 값을 검증한다.
import type {
  Area,
  CheckinMethod,
  ClientEventName,
  EntryPoint,
  EventName,
  ExternalMapTarget,
  FriendChannel,
  HeldReason,
  ListType,
  MvpArea,
  Platform,
  SaveSource,
  SignupRef,
  Visibility,
  VisitStatus,
} from '@/types/api';

// REQ-02 AC-2·AC-5: visitCount가 이 값 이상이면 '내 맛집'
export const PROMOTION_MIN_VISITS = 2;
// REQ-10 AC-4(가), D-02: 같은 사용자·같은 장소 4시간 이내(정각 포함) 재체크인은 보류
export const HOLD_SAME_USER_WINDOW_MS = 4 * 60 * 60 * 1000;
// REQ-10 AC-4(나), D-02 해석: 같은 기기·장소·KST 날짜에서 3번째 계정부터 보류
export const HOLD_DEVICE_ACCOUNT_LIMIT = 3;
// 하루 경계(Q-09)
export const DAY_BOUNDARY_TIMEZONE = 'Asia/Seoul';
// REQ-01 AC-5, D-03
export const LOCATION_RADIUS_M = 150;
// 근처 후보 최대 개수(Q-09)
export const NEARBY_CANDIDATE_LIMIT = 5;
// REQ-06 AC-5, D-04
export const RECEIPT_RETENTION_DAYS = 30;
// 오프라인 방문 시각 보정 하한(Q-09)
export const OFFLINE_MAX_AGE_DAYS = 7;
// REQ-12 AC-2, D-12
export const MEMO_MAX_LENGTH = 40;
// REQ-04 AC-4
export const AREA_LIST_INITIAL_LIMIT = 5;
// REQ-10 AC-5, D-14
export const REPORT_LABEL_THRESHOLD = 3;
// REQ-07 AC-2, K-02
export const SAVED_WITHIN_DAYS = 30;
// 세션 무활동 기준(Q-09)
export const SESSION_IDLE_MINUTES = 30;
// 컬렉션 이름 최대 길이(Q-09)
export const COLLECTION_NAME_MAX_LENGTH = 20;
// 초기 기록자 최대 행(Q-09)
export const SEEDER_ROW_LIMIT = 5;
// 연락처 매칭 최대 해시 수(api_contract POST /api/contacts/match)
export const CONTACT_MATCH_MAX = 500;
// 연락처 매칭 열거 방지(O-M2-1): 사용자별 하루(KST) 누적 해시 수, 시간당(최근 60분) 요청 수
export const CONTACT_MATCH_DAILY_HASH_LIMIT = 1000;
export const CONTACT_MATCH_HOURLY_REQUEST_LIMIT = 10;
// 영수증 업로드 최대 크기(api_contract POST /api/receipts)
export const RECEIPT_MAX_BYTES = 10 * 1024 * 1024;

export const DAY_MS = 24 * 60 * 60 * 1000;

// ───────── 열거값 ─────────

export const MVP_AREAS = [
  'seongsu',
  'yeonnam',
  'euljiro',
  'suwon_all',
  'suwon',
  'suwon_station',
  'suwon_samsung',
  'suwon_gwonseon',
  'suwon_ingye',
  'suwon_yeongtong',
] as const satisfies readonly MvpArea[];
export const AREAS = [...MVP_AREAS, 'outside'] as const satisfies readonly Area[];
export const AREA_LABELS: Record<MvpArea, string> = {
  seongsu: '서울 성수',
  yeonnam: '서울 연남',
  euljiro: '서울 을지로',
  suwon_all: '수원 전체',
  suwon: '수원 행궁·팔달',
  suwon_station: '수원역',
  suwon_samsung: '수원 삼성전자',
  suwon_gwonseon: '수원 권선시장',
  suwon_ingye: '수원 인계',
  suwon_yeongtong: '수원 망포·영통',
};
export const AREA_CITIES = ['서울', '수원'] as const;
export type AreaCity = (typeof AREA_CITIES)[number];
/** UI에 노출할 활성 도시·상권 (서울 지도 데이터·타입은 유지) */
export const VISIBLE_AREA_CITIES = ['수원'] as const satisfies readonly AreaCity[];
export const AREA_CITY: Record<MvpArea, AreaCity> = {
  seongsu: '서울',
  yeonnam: '서울',
  euljiro: '서울',
  suwon_all: '수원',
  suwon: '수원',
  suwon_station: '수원',
  suwon_samsung: '수원',
  suwon_gwonseon: '수원',
  suwon_ingye: '수원',
  suwon_yeongtong: '수원',
};
export const VISIBLE_MVP_AREAS: readonly MvpArea[] = MVP_AREAS.filter(
  (a) => a !== 'suwon_all' && (VISIBLE_AREA_CITIES as readonly AreaCity[]).includes(AREA_CITY[a]),
);
/** 집계 상권(예: suwon_all)을 실제 DB Place.area 목록으로 확장한다 */
export function expandAreaFilter(area: MvpArea): MvpArea[] {
  if (area === 'suwon_all') {
    return MVP_AREAS.filter((a) => a !== 'suwon_all' && AREA_CITY[a] === '수원');
  }
  return [area];
}
export const AREA_SHORT_LABELS: Record<MvpArea, string> = {
  seongsu: '성수',
  yeonnam: '연남',
  euljiro: '을지로',
  suwon_all: '전체',
  suwon: '행궁·팔달',
  suwon_station: '수원역',
  suwon_samsung: '삼성전자',
  suwon_gwonseon: '권선시장',
  suwon_ingye: '인계',
  suwon_yeongtong: '망포·영통',
};

// REQ-06 AC-2·AC-3, D-01: 기본값 friends
export const VISIBILITY = ['private', 'friends', 'link'] as const satisfies readonly Visibility[];
export const DEFAULT_VISIBILITY: Visibility = 'friends';
export const VISIBILITY_LABELS: Record<Visibility, string> = {
  private: '나만 보기',
  friends: '친구 공개',
  link: '링크 공개',
};

export const CHECKIN_METHODS = ['receipt', 'location', 'search'] as const satisfies readonly CheckinMethod[];
export const VISIT_STATUSES = ['counted', 'held', 'unverified'] as const satisfies readonly VisitStatus[];
export const HELD_REASONS = ['same_user_within_4h', 'device_multi_account'] as const satisfies readonly HeldReason[];
export const ENTRY_POINTS = ['home', 'record', 'friend', 'place_detail'] as const satisfies readonly EntryPoint[];
export const LIST_TYPES = ['my_record', 'area', 'friend_map', 'collection'] as const satisfies readonly ListType[];
export const SAVE_SOURCES = ['friend_list', 'place_detail'] as const satisfies readonly SaveSource[];
export const EXTERNAL_MAP_TARGETS = ['naver', 'kakao', 'google'] as const satisfies readonly ExternalMapTarget[];
export const FRIEND_CHANNELS = ['invite_link', 'contacts', 'request'] as const satisfies readonly FriendChannel[];
export const SIGNUP_REFS = ['share', 'invite', 'organic'] as const satisfies readonly SignupRef[];
export const PLATFORMS = ['app', 'web'] as const satisfies readonly Platform[];

// ───────── 계측(TD-11, TD-12) ─────────

export const CLIENT_EVENT_NAMES = [
  'session_started',
  'checkin_started',
  'list_viewed',
  'area_list_opened',
  'external_map_opened',
] as const satisfies readonly ClientEventName[];

/** PRD v3 3절 이벤트 사전: 이벤트별 속성 이름(글자까지 같음) */
export const EVENT_DICTIONARY = {
  session_started: ['user_id', 'platform', 'started_at'],
  signup_completed: ['user_id', 'ref', 'utm_source', 'utm_medium', 'utm_campaign', 'anon_id'],
  checkin_started: ['user_id', 'entry_point'],
  checkin_completed: [
    'user_id',
    'place_id',
    'area',
    'method',
    'visit_count',
    'is_promoted',
    'tap_count',
    'saved_within_30d',
    'was_offline',
  ],
  checkin_held: ['user_id', 'place_id', 'reason'],
  list_viewed: ['user_id', 'list_type'],
  area_list_opened: ['user_id', 'area', 'session_id', 'opened_at', 'item_count'],
  place_saved: ['user_id', 'place_id', 'source', 'session_id', 'saved_at'],
  external_map_opened: ['user_id', 'place_id', 'target_app', 'source', 'session_id'],
  friend_connected: ['user_id', 'friend_id', 'channel'],
  share_link_opened: ['link_owner_id', 'anon_id', 'is_member', 'utm_source', 'utm_medium', 'utm_campaign'],
  places_imported: ['user_id', 'source', 'imported_count'],
} as const satisfies Record<EventName, readonly string[]>;

// ───────── 쿠키·헤더 ─────────

export const COOKIE_ANON = 'dg_anon';
export const COOKIE_DEVICE = 'dg_device';
export const COOKIE_REF = 'dg_ref';
export const HEADER_SESSION = 'x-dasigam-session';

export function isOneOf<T extends string>(list: readonly T[], value: unknown): value is T {
  return typeof value === 'string' && (list as readonly string[]).includes(value);
}
