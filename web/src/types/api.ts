// 다시감 공용 API 타입. docs/design/api_contract.md v3의 `타입:` 이름 그대로 정의한다.
// 서버(Route Handler)와 클라이언트(화면)가 이 파일 하나를 같이 가져다 쓴다.
// 이름을 바꾸려면 api_contract.md를 먼저 고친다.

// ───────────────────────── 1.1 공용 타입 ─────────────────────────

export type ErrorCode =
  // 공통
  | 'VALIDATION_ERROR'
  | 'UNAUTHENTICATED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'INTERNAL_ERROR'
  // A. 계측
  | 'EVENT_NOT_ALLOWED'
  // B. 체크인
  | 'INVALID_COORDS'
  | 'IMAGE_REQUIRED'
  | 'IMAGE_TOO_LARGE'
  | 'UNSUPPORTED_IMAGE'
  | 'SEARCH_NOT_ALLOWED'
  | 'PLACE_REQUIRED'
  | 'PLACE_NOT_FOUND'
  | 'LOCATION_PROOF_INVALID'
  | 'LOCATION_TOO_FAR'
  | 'RECEIPT_REQUIRED'
  | 'RECEIPT_NOT_RECOGNIZED'
  | 'RECEIPT_PLACE_MISMATCH'
  | 'RECEIPT_ALREADY_USED'
  | 'MEMO_TOO_LONG'
  // C. 친구·가입
  | 'CANNOT_REQUEST_SELF'
  | 'ALREADY_FRIENDS'
  | 'REQUEST_EXISTS'
  | 'ALREADY_ACCEPTED'
  | 'INVITE_NOT_FOUND'
  | 'CANNOT_ACCEPT_OWN_INVITE'
  | 'TOO_MANY_CONTACTS'
  | 'RATE_LIMITED'
  // D. 홈·상세
  | 'INVALID_AREA'
  // E. 기록·컬렉션
  | 'COLLECTION_NAME_INVALID'
  | 'PLACE_NOT_IN_RECORDS'
  // F. 공개 범위·공유
  | 'INVALID_VISIBILITY'
  | 'VISIBILITY_NOT_LINK'
  | 'NOT_FRIEND';

export type ApiError = { code: ErrorCode; message: string };
export type ApiResponse<T> = { data: T | null; error: null | ApiError };

export type Area =
  | 'seongsu'
  | 'yeonnam'
  | 'euljiro'
  | 'suwon_all'
  | 'suwon'
  | 'suwon_station'
  | 'suwon_samsung'
  | 'suwon_gwonseon'
  | 'suwon_ingye'
  | 'suwon_yeongtong'
  | 'outside';
export type MvpArea =
  | 'seongsu'
  | 'yeonnam'
  | 'euljiro'
  | 'suwon_all'
  | 'suwon'
  | 'suwon_station'
  | 'suwon_samsung'
  | 'suwon_gwonseon'
  | 'suwon_ingye'
  | 'suwon_yeongtong';
export type Visibility = 'private' | 'friends' | 'link';
export type CheckinMethod = 'receipt' | 'location' | 'search';
/** unverified = method=search(D-15-a). 집계 제외, 보류 아님 */
export type VisitStatus = 'counted' | 'held' | 'unverified';
export type HeldReason = 'same_user_within_4h' | 'device_multi_account';
export type EntryPoint = 'home' | 'record' | 'friend' | 'place_detail';
export type ListType = 'my_record' | 'area' | 'friend_map' | 'collection';
export type SaveSource = 'friend_list' | 'place_detail';
export type ExternalMapTarget = 'naver' | 'kakao' | 'google';
export type FriendChannel = 'invite_link' | 'contacts' | 'request';
export type SignupRef = 'share' | 'invite' | 'organic';
export type Platform = 'app' | 'web';
export type ZeroOrigin = 'saved' | 'picked' | 'unverified' | 'held';

export type PlaceSummary = { placeId: string; name: string; area: Area; category: string; address?: string | null };
export type UserRef = { userId: string; name: string; handle?: string | null; image?: string | null };
/** "N회 방문 · 최근 MM.DD" */
export type VisitLine = { visitCount: number; lastVisitedAt: string | null };

// ───────────────────────── A. 계측 (M0) ─────────────────────────

/** 클라이언트가 POST /api/events로 보낼 수 있는 이벤트 5종(TD-12) */
export type ClientEventName =
  | 'session_started'
  | 'checkin_started'
  | 'list_viewed'
  | 'area_list_opened'
  | 'external_map_opened';

/** 서버만 기록하는 이벤트 7종(TD-11) */
export type ServerEventName =
  | 'signup_completed'
  | 'checkin_completed'
  | 'checkin_held'
  | 'place_saved'
  | 'friend_connected'
  | 'share_link_opened'
  | 'places_imported';

export type EventName = ClientEventName | ServerEventName;

/** PRD v3 3절 이벤트 사전 12종. 속성 이름은 사전과 글자까지 같다 */
export type EventPropsMap = {
  session_started: { user_id: string | null; platform: Platform; started_at: string };
  signup_completed: {
    user_id: string;
    ref: SignupRef;
    utm_source: string | null;
    utm_medium: string | null;
    utm_campaign: string | null;
    anon_id: string | null;
  };
  checkin_started: { user_id: string | null; entry_point: EntryPoint };
  checkin_completed: {
    user_id: string;
    place_id: string;
    area: Area;
    method: CheckinMethod;
    visit_count: number;
    is_promoted: boolean;
    tap_count: number | null;
    saved_within_30d: boolean;
    was_offline: boolean;
  };
  checkin_held: { user_id: string; place_id: string; reason: HeldReason };
  list_viewed: { user_id: string | null; list_type: ListType };
  area_list_opened: {
    user_id: string | null;
    area: MvpArea;
    session_id: string;
    opened_at: string;
    item_count: number;
  };
  place_saved: {
    user_id: string;
    place_id: string;
    source: SaveSource;
    session_id: string | null;
    saved_at: string;
  };
  external_map_opened: {
    user_id: string | null;
    place_id: string;
    target_app: ExternalMapTarget;
    source: 'place_detail';
    session_id: string;
  };
  friend_connected: { user_id: string; friend_id: string; channel: FriendChannel };
  share_link_opened: {
    link_owner_id: string;
    anon_id: string | null;
    is_member: boolean;
    utm_source: string | null;
    utm_medium: string | null;
    utm_campaign: string | null;
  };
  places_imported: { user_id: string; source: 'seed_pick'; imported_count: number };
};

/** 클라이언트가 보내는 속성(api_contract 4절 '클라이언트가 보내는 속성'). user_id는 서버가 채운다 */
export type ClientEventPropsMap = {
  session_started: { platform: Platform; started_at: string };
  checkin_started: { entry_point: EntryPoint };
  list_viewed: { list_type: ListType };
  area_list_opened: { area: MvpArea; session_id: string; opened_at: string; item_count: number };
  external_map_opened: {
    place_id: string;
    target_app: ExternalMapTarget;
    source: 'place_detail';
    session_id: string;
  };
};

export type ClientEventRequest = {
  [K in ClientEventName]: { name: K; props: ClientEventPropsMap[K] };
}[ClientEventName];

export type ClientEventResult = { accepted: true };

// ───────────────────────── B. 체크인 (M1) ─────────────────────────

export type NearbyRequest = { lat: number; lng: number };
export type NearbyResult = { candidates: PlaceSummary[]; locationProof: string | null };

export type ReceiptUploadResult = {
  receiptId: string;
  status: 'recognized' | 'unreadable';
  place: PlaceSummary | null;
  expiresAt: string;
};

export type PlaceSearchResult = { items: PlaceSummary[] };

export type CheckinRequest = {
  clientCheckinId: string;
  placeId: string;
  method: CheckinMethod;
  locationProof?: string | null;
  receiptId?: string | null;
  tapCount?: number | null;
  entryPoint?: EntryPoint | null;
  wasOffline?: boolean;
  /** 참고값(D-15-b). Visit.clientCapturedAt에만 저장하고 방문 시각·판정·정렬에 쓰지 않는다 */
  capturedAt?: string | null;
};

export type CheckinResult = {
  visitId: string;
  placeId: string;
  placeName: string;
  area: Area;
  status: VisitStatus;
  heldReason: HeldReason | null;
  visitCount: number;
  lastVisitedAt: string | null;
  promoted: boolean;
  replayed: boolean;
};

export type MemoRequest = { memo: string };
export type MemoResult = { visitId: string; memo: string | null };

// ───────────────────────── C. 친구 연결·가입 (M2) ─────────────────────────

export type IncomingFriendRequest = { requestId: string; from: UserRef; channel: 'contacts' | 'request' };
export type OutgoingFriendRequest = { requestId: string; to: UserRef; channel: 'contacts' | 'request' };
export type FriendsResult = {
  me?: UserRef;
  friends: UserRef[];
  incomingRequests: IncomingFriendRequest[];
  outgoingRequests?: OutgoingFriendRequest[];
};
export type FriendRemoveResult = { userId: string; removed: boolean };

export type FriendRequestCreate = { toUserId: string; channel: 'contacts' | 'request' };
export type FriendRequestResult = { requestId: string; status: 'pending' };

export type FriendAcceptResult = { friend: UserRef; channel: 'contacts' | 'request' };

export type MyInviteResult = { code: string; url: string };
export type InvitePreview = { inviter: UserRef };
export type InviteAcceptResult = { friend: UserRef; alreadyFriends: boolean };

export type ContactRelation = 'none' | 'requested' | 'incoming_request' | 'friend';
export type ContactMatchRequest = { phoneHashes: string[] };
export type ContactCandidate = UserRef & { relation: ContactRelation };
export type ContactMatchResult = { candidates: ContactCandidate[] };

export type OnboardingSuggestion =
  | { type: 'invite'; inviteCode: string; user: UserRef }
  | { type: 'share_request'; user: UserRef };
export type OnboardingResult = {
  firstTime: boolean;
  ref: SignupRef;
  suggestion: OnboardingSuggestion | null;
};

// ───────────────────────── D. 홈·장소 상세·저장 (M3) ─────────────────────────

export type FriendVisit = UserRef & VisitLine;

export type AreaFriendPlaceItem = { place: PlaceSummary; friends: FriendVisit[]; saved: boolean };
export type SeederPlaceItem = { user: UserRef; place: PlaceSummary } & VisitLine;

export type AreaFriendPlacesResult = {
  area: MvpArea;
  initialLimit: number;
  items: AreaFriendPlaceItem[];
  seeders: SeederPlaceItem[];
};

export type SeederPlacesResult = { items: SeederPlaceItem[] };

export type ExternalRating = {
  source: 'google';
  rating: number;
  userRatingCount: number;
};

export type PlaceDetail = PlaceSummary & {
  lat: number;
  lng: number;
  address: string | null;
  phone?: string | null;
  kakaoPlaceId?: string | null;
};
export type MyLatestVisit = { visitId: string; memo: string | null };
export type PlaceDetailResult = {
  place: PlaceDetail;
  friendRecords: FriendVisit[];
  myRecord: VisitLine | null;
  myLatestVisit?: MyLatestVisit | null;
  /** 이 장소에 적용된 내 공유 범위(장소별 설정이 없으면 계정 기본 공개 범위) */
  myVisibility?: Visibility;
  saved: boolean;
  needsCheck: boolean;
  externalRating: ExternalRating | null;
};

export type PlaceVisibilityResult = {
  placeId: string;
  visibility: Visibility;
};

export type SaveRequest = { placeId: string; source: SaveSource; visited?: boolean };
export type SaveResult = { placeId: string; saved: boolean };

export type ReportResult = { received: true };

// ───────────────────────── E. 기록·컬렉션·가본 곳 고르기 (M4) ─────────────────────────

/**
 * 본인 응답 전용. unverifiedCount = 내 미인증 체크인 수(D-15-a), heldCount = 내 보류 체크인 수(Q-15).
 * 둘 다 다른 사람에게 가는 응답에는 없다(C-5).
 */
export type RecordItem = { place: PlaceSummary; memo: string | null; unverifiedCount: number; heldCount: number } & VisitLine;
export type ZeroRecordItem = RecordItem & { origin: ZeroOrigin };
export type MyRecordsResult = {
  myPlaces: RecordItem[];
  oncePlaces: RecordItem[];
  zeroPlaces: ZeroRecordItem[];
};
export type RecordDeleteResult = { placeId: string; deleted: boolean };

export type CollectionSummary = { collectionId: string; name: string; placeCount: number };
export type CollectionsResult = { items: CollectionSummary[] };
export type CollectionCreateRequest = { name: string };
export type CollectionPlaceItem = { place: PlaceSummary } & VisitLine;
export type CollectionDetailResult = { collectionId: string; name: string; items: CollectionPlaceItem[] };
export type CollectionDeleteResult = { collectionId: string; deleted: boolean };
export type CollectionItemRequest = { placeId: string };
export type CollectionItemAddResult = { collectionId: string; placeId: string; added: boolean };
export type CollectionItemRemoveResult = { collectionId: string; placeId: string; removed: boolean };

export type SeedPlaceItem = { place: PlaceSummary; alreadyMine: boolean };
export type SeedPlacesResult = { area: MvpArea | 'all'; items: SeedPlaceItem[] };
export type PickRequest = { placeIds: string[] };
export type PickResult = { importedCount: number };

// ───────────────────────── F. 공개 범위·공유·친구 지도 (M5) ─────────────────────────

export type MeResult = { userId: string; name: string; handle: string; visibility: Visibility };
export type VisibilityRequest = { visibility: Visibility };
export type ShareLinkResult = { code: string; url: string };

export type FriendMapItem = {
  place: PlaceSummary;
  visibility?: Visibility;
  memo?: string | null;
  mySaved?: boolean;
} & VisitLine;
export type FriendMapResult = { friend: UserRef; items: FriendMapItem[] };

/** /m/[handle] 페이지 데이터 계약(TD-18). 공개 API 없음 */
export type PublicMapView = {
  state: 'open' | 'closed';
  owner: UserRef | null;
  items: FriendMapItem[];
  viewerIsMember: boolean;
};
