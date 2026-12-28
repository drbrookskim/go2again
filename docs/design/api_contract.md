# 다시감 API 계약 v3

| 항목 | 내용 |
|---|---|
| 근거 | `docs/planning/PRD_v3.md`, `docs/planning/wireframes_v3.md`, `docs/planning/errata_v3.md`, `docs/planning/decisions.md`, `docs/design/tech_design.md` |
| 공용 타입 | `web/src/types/api.ts`. 아래 블록의 `타입:` 이름 그대로 정의하고 서버·클라이언트가 같은 파일을 가져다 쓴다 |
| 규칙 | 이름(경로·필드·오류 코드·이벤트)을 바꾸려면 이 문서를 먼저 고치고 변경 이력에 남긴다 |

## 1. 공통 규칙

- **C-1 응답 형식**: 모든 Route Handler는 `{ "data": T | null, "error": null | { "code": string, "message": string } }`를 돌려준다. 성공 시 `error: null`, 실패 시 `data: null`.
- **C-2 인증**: Auth.js 세션 쿠키. `(로그인)` 표시 API는 세션이 없으면 `401 UNAUTHENTICATED`.
- **C-3 시각**: 모든 시각은 ISO 8601 UTC 문자열(`2026-11-22T03:00:00.000Z`). 화면의 "MM.DD"는 클라이언트가 `src/domain/format.ts`로 KST 변환한다.
- **C-4 헤더**: 클라이언트는 모든 요청에 `X-Dasigam-Session: {session_id}`를 붙인다(서버 기록 이벤트의 `session_id`). 쿠키 `dg_anon`, `dg_device`는 미들웨어가 발급한다.
- **C-5 수치 노출 금지**: 어떤 응답에도 다른 사용자의 친구 수, 장소의 저장 수, 친구 방문 합계, 누적 활동 수치를 담지 않는다. 다른 사용자에 대해 내보내는 수치는 장소별 `visitCount`와 `lastVisitedAt`뿐이다(PRD 6절).
- **C-6 좌표**: 사용자 좌표는 `POST /api/places/nearby` 요청 본문으로만 받는다. 어떤 응답·로그·DB에도 남기지 않는다(REQ-06 AC-5).
- **C-7 열거값**: 아래 공용 타입의 문자열만 허용한다. 그 밖의 값은 `400 VALIDATION_ERROR`.

### 1.1 공용 타입

```ts
type ApiResponse<T> = { data: T | null; error: null | { code: ErrorCode; message: string } };

type Area = 'seongsu' | 'yeonnam' | 'euljiro' | 'outside';
type MvpArea = 'seongsu' | 'yeonnam' | 'euljiro';
type Visibility = 'private' | 'friends' | 'link';
type CheckinMethod = 'receipt' | 'location' | 'search';
type VisitStatus = 'counted' | 'held' | 'unverified';   // unverified = method=search(D-15-a). 집계 제외, 보류 아님
type HeldReason = 'same_user_within_4h' | 'device_multi_account';
type EntryPoint = 'home' | 'record' | 'friend' | 'place_detail';
type ListType = 'my_record' | 'area' | 'friend_map' | 'collection';
type SaveSource = 'friend_list' | 'place_detail';
type ExternalMapTarget = 'naver' | 'kakao' | 'google';
type FriendChannel = 'invite_link' | 'contacts' | 'request';
type SignupRef = 'share' | 'invite' | 'organic';
type ZeroOrigin = 'saved' | 'picked' | 'unverified' | 'held';   // held: Q-15(v3.3)

type PlaceSummary = { placeId: string; name: string; area: Area; category: string };
type UserRef = { userId: string; name: string };
type VisitLine = { visitCount: number; lastVisitedAt: string | null };   // "N회 방문 · 최근 MM.DD"
```

### 1.2 공통 오류 코드

| HTTP | code | 뜻 |
|---|---|---|
| 400 | `VALIDATION_ERROR` | 형식·열거값 오류 |
| 401 | `UNAUTHENTICATED` | 로그인 필요 |
| 403 | `FORBIDDEN` | 남의 자원 |
| 404 | `NOT_FOUND` | 없음(또는 볼 권한 없음을 드러내지 않을 때) |
| 500 | `INTERNAL_ERROR` | 서버 오류. 화면은 WF 0-4 "잠시 후 다시 시도해 주세요" |

API별 오류 코드는 각 블록에 적는다. 화면 문구는 WF v3(정오표 반영) 문구를 쓰고, 오류 `message`를 그대로 화면에 띄우지 않는다.

---

## 2. API

### A. 계측 (M0)

#### POST /api/events  (계측 공통 — K-03, K-06, REQ-01·REQ-04·REQ-07·REQ-09·REQ-14 검증)
- 인증: 선택(`session_started`, `list_viewed`, `area_list_opened`, `checkin_started`, `external_map_opened`는 모두 로그인 화면에서만 발생하므로 실제로는 로그인 상태. `/m/[handle]`의 회원 `session_started` 포함)
- 타입: `ClientEventRequest`, `ClientEventResult`
- 요청:
```json
{ "name": "area_list_opened", "props": { "area": "seongsu", "session_id": "s_7f3a", "opened_at": "2026-11-22T03:00:00.000Z", "item_count": 7 } }
```
- 응답 200: `{ "data": { "accepted": true }, "error": null }`
- 오류: 400 `EVENT_NOT_ALLOWED`(허용 5종 밖 이름: 서버 기록 이벤트를 클라이언트가 보낸 경우 포함), 400 `VALIDATION_ERROR`(사전에 없는 속성·값)
- 비고: 허용 이름은 `session_started`, `checkin_started`, `list_viewed`, `area_list_opened`, `external_map_opened` 5종. `user_id`는 클라이언트가 보내도 무시하고 서버가 세션 값으로 채운다. 클라이언트 속성은 4절 표의 '클라이언트가 보내는 속성'만 받는다.

### B. 체크인 (M1)

#### POST /api/places/nearby  (REQ-01 AC-5, REQ-06 AC-4·AC-5, EX-06)
- 인증: 로그인
- 타입: `NearbyRequest`, `NearbyResult`
- 요청: `{ "lat": 37.5446, "lng": 127.0559 }`
- 응답 200:
```json
{ "data": {
    "candidates": [
      { "placeId": "pl_sn_01", "name": "성수 OO국수", "area": "seongsu", "category": "한식" },
      { "placeId": "pl_sn_02", "name": "성수 XX커피", "area": "seongsu", "category": "카페" }
    ],
    "locationProof": "eyJ1IjoidXNyX21lIiwicCI6WyJwbF9zbl8wMSIsInBsX3NuXzAyIl0sInQiOjE3NjM3ODA0MDB9.c2ln"
  }, "error": null }
```
- 후보 없음(EX-06): `candidates: []`, `locationProof: null`. 화면은 "찾는 곳이 없나요? 영수증으로 기록해 주세요".
- 오류: 400 `INVALID_COORDS`
- 이벤트: 없음
- 비고: 150m 이내(`LOCATION_RADIUS_M`), 가까운 순 최대 5곳. 거리 값은 응답에 넣지 않는다. `locationProof` = HMAC 서명된 `{userId, placeIds, issuedAt}`. 좌표는 이 요청 처리 후 버린다(로그 미기록).

#### POST /api/receipts  (REQ-01 AC-1·AC-2, REQ-06 AC-1·AC-5, EX-05)
- 인증: 로그인
- 타입: `ReceiptUploadResult`
- 요청: `multipart/form-data` — `image`(jpeg/png/heic, 10MB 이하), `capturedAt`(ISO, 선택. **참고값으로만 저장**, 방문 시각·만료 계산에 쓰지 않는다 — D-15-b)
- 응답 200(인식 성공):
```json
{ "data": { "receiptId": "rc_01", "status": "recognized",
    "place": { "placeId": "pl_sn_01", "name": "성수 OO국수", "area": "seongsu", "category": "한식" },
    "expiresAt": "2026-12-22T03:00:00.000Z" }, "error": null }
```
- 응답 200(인식 실패, EX-05): `{ "data": { "receiptId": "rc_02", "status": "unreadable", "place": null, "expiresAt": "2026-12-22T03:00:00.000Z" }, "error": null }`
- 오류: 400 `IMAGE_REQUIRED`, 413 `IMAGE_TOO_LARGE`, 415 `UNSUPPORTED_IMAGE`
- 이벤트: 없음
- 비고: 인식 성공이면 클라이언트는 추가 탭 없이 바로 `POST /api/checkins`(method=receipt)를 호출한다(촬영 = 3번째 탭). 인식 실패면 화면은 "영수증을 읽지 못했어요. 다시 찍거나, 현재 위치로 기록하거나, 장소를 검색해 주세요"(정오표 C-04). `expiresAt = 서버 업로드 시각(Receipt.createdAt) + 30일`(D-15-b).

#### GET /api/places/search?q={검색어}&receiptId={rc_id}  (REQ-01 AC-3, EX-05, D-03)
- 인증: 로그인
- 타입: `PlaceSearchResult`
- 응답 200: `{ "data": { "items": [ { "placeId": "pl_sn_01", "name": "성수 OO국수", "area": "seongsu", "category": "한식" } ] }, "error": null }`
- 결과 없음: `items: []` → 화면 "찾는 곳이 없어요. 현재 위치로 기록해 보세요".
- 오류: 400 `VALIDATION_ERROR`(q 빈 값), 403 `SEARCH_NOT_ALLOWED`(receiptId가 본인의 `unreadable` 영수증이 아님)
- 이벤트: 없음
- 비고: 텍스트 입력이 허용되는 유일한 체크인 경로. 영수증 인식 실패 뒤에만 열린다. 이 경로의 체크인은 미인증(`status: "unverified"`)으로 기록된다(D-15-a).

#### POST /api/checkins  (REQ-01, REQ-02, REQ-07 AC-2, REQ-10 AC-2·AC-3·AC-4, EX-02·EX-03·EX-04·EX-09·EX-11)
- 인증: 로그인
- 타입: `CheckinRequest`, `CheckinResult`
- 요청:
```json
{ "clientCheckinId": "6f1c2a7e-3b0d-4c55-9a8e-2f6c1d0b9e11",
  "placeId": "pl_sn_01",
  "method": "location",
  "locationProof": "eyJ1Ijoi...c2ln",
  "receiptId": null,
  "tapCount": 3,
  "entryPoint": "home",
  "wasOffline": false,
  "capturedAt": "2026-11-22T02:58:10.000Z" }
```
  - `method: "receipt"` → `receiptId` 필수(인식된 영수증, 같은 placeId). `method: "search"` → `receiptId` 필수(본인의 unreadable 영수증). `method: "location"` → `locationProof` 필수.
  - `capturedAt`(선택, D-15-b): 클라이언트가 체크인을 누른 시각. 오프라인 큐는 큐에 담은 시각을 보낸다. **참고값으로만** `Visit.clientCapturedAt`에 저장하고 방문 시각·보류 판정·정렬에 쓰지 않는다. 형식이 틀리면 무시한다(오류 아님).
- 응답 200(counted, 2회째 승격):
```json
{ "data": { "visitId": "vs_123", "placeId": "pl_sn_01", "placeName": "성수 OO국수", "area": "seongsu",
    "status": "counted", "heldReason": null,
    "visitCount": 2, "lastVisitedAt": "2026-11-22T03:00:00.000Z",
    "promoted": true, "replayed": false }, "error": null }
```
- 응답 200(unverified, method=search, D-15-a·D-15-c):
```json
{ "data": { "visitId": "vs_125", "placeId": "pl_sn_01", "placeName": "성수 OO국수", "area": "seongsu",
    "status": "unverified", "heldReason": null,
    "visitCount": 1, "lastVisitedAt": "2026-11-05T03:00:00.000Z",
    "promoted": false, "replayed": false }, "error": null }
```
  - `promoted`는 항상 `false`. `visitCount`·`lastVisitedAt`은 이번 체크인을 넣지 않은 인증 집계값(바뀌지 않음)이며 화면에 표시하지 않는다. 화면은 승격 모달 대신 D-15-c 안내 "기록했어요. 영수증이나 위치로 인증하면 내 맛집 횟수에 들어가요"를 띄운다. 메모 입력(REQ-12)은 그대로 둔다.
- 응답 200(held): `{ "data": { "visitId": "vs_124", "placeId": "pl_sn_01", "placeName": "성수 OO국수", "area": "seongsu", "status": "held", "heldReason": "same_user_within_4h", "visitCount": 2, "lastVisitedAt": "2026-11-22T03:00:00.000Z", "promoted": false, "replayed": false }, "error": null }` — held일 때 `visitCount`·`lastVisitedAt`은 바뀌지 않은 기존 값이며 화면에 표시하지 않는다(WF S-03 보류 상태).
- 오류: 400 `PLACE_REQUIRED`(EX-09), 404 `PLACE_NOT_FOUND`, 400 `LOCATION_PROOF_INVALID`(서명 불일치·남의 proof·7일 초과), 400 `LOCATION_TOO_FAR`(placeId가 proof 후보에 없음), 400 `RECEIPT_REQUIRED`, 400 `RECEIPT_NOT_RECOGNIZED`(receipt 방법인데 unreadable), 400 `RECEIPT_PLACE_MISMATCH`, 409 `RECEIPT_ALREADY_USED`, 403 `SEARCH_NOT_ALLOWED`
- 이벤트: counted·unverified → `checkin_completed`(user_id, place_id, area, method, visit_count, is_promoted, tap_count, saved_within_30d, was_offline) / held → `checkin_held`(user_id, place_id, reason). unverified면 `method=search`, `is_promoted=false`, `visit_count`=응답 `visitCount`(인증 집계값, 이번 건 미포함). 속성은 추가하지 않는다(미인증 = `method=search`로 구분, Q-13). `replayed: true`면 이벤트를 다시 기록하지 않는다.
- 비고: 같은 장소 재체크인을 막는 오류 코드는 없다(EX-02). 상권 밖 장소도 같은 처리(area=outside, EX-11). `occurredAt`은 모든 방법에서 **서버 수신 시각**이다(오프라인 재전송 포함, D-15-b, tech_design 3.2). 클라이언트가 보낸 횟수·시각 값으로 집계하지 않는다. method=search는 보류 판정을 하지 않고 항상 `unverified`다.

#### PATCH /api/visits/{visitId}/memo  (REQ-12 AC-1·AC-2)
- 인증: 로그인(본인 Visit)
- 타입: `MemoRequest`, `MemoResult`
- 요청: `{ "memo": "국물 진함" }` (빈 문자열이면 메모 삭제)
- 응답 200: `{ "data": { "visitId": "vs_123", "memo": "국물 진함" }, "error": null }`
- 오류: 400 `MEMO_TOO_LONG`(40자 초과), 404 `NOT_FOUND`
- 이벤트: 없음
- 비고: 체크인은 이미 완료된 상태다. 실패 시 화면 "메모를 저장하지 못했어요".

### C. 친구 연결·가입 (M2)

#### GET /api/friends  (REQ-03 AC-2·AC-4)
- 인증: 로그인
- 타입: `FriendsResult`
- 응답 200:
```json
{ "data": {
    "friends": [ { "userId": "usr_minsu", "name": "민수" }, { "userId": "usr_jieun", "name": "지은" } ],
    "incomingRequests": [ { "requestId": "fr_01", "from": { "userId": "usr_hana", "name": "하나" }, "channel": "contacts" } ]
  }, "error": null }
```
- 오류: 공통
- 이벤트: 없음
- 비고: 친구 수·요청 수 필드를 두지 않는다(AC-4). 이름 가나다순.

#### POST /api/friend-requests  (REQ-03 AC-2·AC-3·AC-7)
- 인증: 로그인
- 타입: `FriendRequestCreate`, `FriendRequestResult`
- 요청: `{ "toUserId": "usr_doyun", "channel": "contacts" }` — 공유 링크 경유(S-10)는 `"channel": "request"`, `toUserId`는 `POST /api/onboarding/complete`가 준 링크 주인
- 응답 200: `{ "data": { "requestId": "fr_02", "status": "pending" }, "error": null }`
- 오류: 400 `CANNOT_REQUEST_SELF`, 409 `ALREADY_FRIENDS`, 409 `REQUEST_EXISTS`(이미 보낸 요청), 404 `NOT_FOUND`
- 이벤트: 없음(요청만으로는 `friend_connected`를 기록하지 않는다)
- 비고: 상대가 이미 나에게 요청을 보낸 상태면 새 요청 대신 `409 REQUEST_EXISTS`와 함께 화면이 그 요청 수락을 안내한다.

#### POST /api/friend-requests/{requestId}/accept  (REQ-03 AC-2·AC-5·AC-7)
- 인증: 로그인(요청받은 사람만)
- 타입: `FriendAcceptResult`
- 응답 200: `{ "data": { "friend": { "userId": "usr_hana", "name": "하나" }, "channel": "contacts" }, "error": null }`
- 오류: 403 `FORBIDDEN`(내가 받은 요청 아님), 404 `NOT_FOUND`, 409 `ALREADY_ACCEPTED`
- 이벤트: `friend_connected`(user_id=수락한 사람, friend_id=요청 보낸 사람, channel=contacts|request) 1회
- 비고: Friendship 1행 생성과 요청 상태 변경을 한 트랜잭션에서 한다.

#### GET /api/invites/me  (REQ-03 AC-1)
- 인증: 로그인
- 타입: `MyInviteResult`
- 응답 200: `{ "data": { "code": "iv_k3m9", "url": "https://dasigam.example/invite/iv_k3m9?utm_source=invite&utm_medium=link&utm_campaign=iv_k3m9" }, "error": null }`
- 이벤트: 없음
- 비고: 사용자당 고정 코드 1개(없으면 만든다). 화면은 OS 공유 시트(`navigator.share`)로 보낸다. 링크를 보낸 것이 초대자의 수락이다(C-01).

#### GET /api/invites/{code}  (REQ-03 AC-1)
- 인증: 불필요
- 타입: `InvitePreview`
- 응답 200: `{ "data": { "inviter": { "userId": "usr_minsu", "name": "민수" } }, "error": null }`
- 오류: 404 `INVITE_NOT_FOUND`
- 이벤트: 없음
- 비고: `dg_ref` 쿠키(`ref=invite`, code, utm)는 미들웨어가 `/invite/{code}` 요청 때 기록한다(서버 컴포넌트는 쿠키를 쓸 수 없음). `/invite/[code]` 페이지는 비회원을 `/welcome`, 회원을 `/onboarding?invite={code}`로 보낸다. 귀속 규칙(O-M2-2): `dg_ref`가 invite 값이면 이후 `/m/{handle}`(share) 진입으로 덮지 않는다. share는 share로만, invite는 새 invite로 덮는다.

#### POST /api/invites/{code}/accept  (REQ-03 AC-1·AC-2·AC-5)
- 인증: 로그인(피초대자)
- 타입: `InviteAcceptResult`
- 응답 200: `{ "data": { "friend": { "userId": "usr_minsu", "name": "민수" }, "alreadyFriends": false }, "error": null }`
- 오류: 404 `INVITE_NOT_FOUND`, 400 `CANNOT_ACCEPT_OWN_INVITE`
- 이벤트: `friend_connected`(user_id=피초대자, friend_id=초대자, channel=invite_link) 1회. 이미 친구면 `alreadyFriends: true`, 이벤트 없음
- 비고: 1탭 즉시 성립, 대기 상태 없음(C-01). 화면 토스트 "민수 님과 친구가 됐어요" 후 S-09.

#### POST /api/contacts/match  (REQ-03 AC-3, EX-12)
- 인증: 로그인
- 타입: `ContactMatchRequest`, `ContactMatchResult`
- 요청: `{ "phoneHashes": ["9f86d081884c7d65...", "3c59dc048e885024..."] }` (최대 500개, `SHA-256(CONTACT_HASH_SALT + E.164)`)
- 응답 200:
```json
{ "data": { "candidates": [
    { "userId": "usr_doyun", "name": "도윤", "relation": "none" },
    { "userId": "usr_minsu", "name": "민수", "relation": "friend" },
    { "userId": "usr_hana", "name": "하나", "relation": "incoming_request" }
  ] }, "error": null }
```
  - `relation`: `none` | `requested`(내가 보냄) | `incoming_request`(상대가 보냄) | `friend`
- 오류: 400 `TOO_MANY_CONTACTS`(요청당 500개 초과), 429 `RATE_LIMITED`(사용자별 제한 초과, O-M2-1)
- 이벤트: 없음
- 비고: 원문 번호를 받지 않는다. 해시는 매칭 후 저장하지 않는다. 연락처 미지원·거부면 화면이 이 API를 부르지 않고 EX-12 상태를 보인다.
- 열거 방지(O-M2-1): 사용자별로 최근 60분 요청 10회(`CONTACT_MATCH_HOURLY_REQUEST_LIMIT`), 하루(KST) 누적 해시 1,000개(`CONTACT_MATCH_DAILY_HASH_LIMIT`, 보낸 배열 길이 기준)까지. 넘으면 429 `RATE_LIMITED`이고 매칭하지 않는다. 서버는 요청마다 해시 개수만 `ContactMatchLog`에 기록한다(해시 자체는 저장하지 않음). 화면: 토스트 "잠시 후 다시 시도해 주세요"와 초대 링크 버튼을 함께 보인다(리더 결정, 2026-11-22).

#### POST /api/onboarding/complete  (REQ-03 AC-1·AC-7, REQ-05 AC-3, K-03, K-05)
- 인증: 로그인(가입 직후 1회. 다시 불러도 안전)
- 타입: `OnboardingResult`
- 요청: `{}` (서버가 `dg_ref`·`dg_anon` 쿠키를 읽는다)
- 응답 200(초대 링크로 온 경우):
```json
{ "data": { "firstTime": true, "ref": "invite",
    "suggestion": { "type": "invite", "inviteCode": "iv_k3m9", "user": { "userId": "usr_minsu", "name": "민수" } } }, "error": null }
```
- 공유 링크로 온 경우: `"ref": "share", "suggestion": { "type": "share_request", "user": { "userId": "usr_jieun", "name": "지은" } }`
- 일반 가입: `"ref": "organic", "suggestion": null`
- 오류: 공통
- 이벤트: `firstTime: true`일 때만 `signup_completed`(user_id, ref, utm_source, utm_medium, utm_campaign, anon_id) 1회
- 비고: `User.onboardedAt`이 이미 있으면 `firstTime: false`, 이벤트 없음. 다음 화면은 S-09(`/pick`). 이미 친구인 상대면 `suggestion: null`.

### D. 홈·장소 상세·저장 (M3)

#### GET /api/areas/{area}/friend-places  (REQ-04 AC-1~AC-7, REQ-06 AC-3·AC-6, REQ-08 AC-3, EX-08)
- 인증: 로그인. `area`는 `MvpArea`만(그 밖은 400 `INVALID_AREA`)
- 타입: `AreaFriendPlacesResult`
- 응답 200:
```json
{ "data": {
    "area": "seongsu",
    "initialLimit": 5,
    "items": [
      { "place": { "placeId": "pl_sn_01", "name": "성수 OO국수", "area": "seongsu", "category": "한식" },
        "friends": [
          { "userId": "usr_minsu", "name": "민수", "visitCount": 4, "lastVisitedAt": "2026-11-05T03:00:00.000Z" },
          { "userId": "usr_jieun", "name": "지은", "visitCount": 3, "lastVisitedAt": "2026-10-28T03:00:00.000Z" }
        ],
        "saved": false }
    ],
    "seeders": []
  }, "error": null }
```
- 빈 화면(EX-08): `items: []`이면 `seeders`에 초기 기록자 행(최대 5) — `{ "user": { "userId": "usr_seoyeon", "name": "서연" }, "place": { ... }, "visitCount": 5, "lastVisitedAt": "2026-11-05T03:00:00.000Z" }`. 동의한 사람이 없으면 `seeders: []`(화면은 영역 숨김).
- 오류: 400 `INVALID_AREA`
- 이벤트: 없음(화면이 `area_list_opened`·`list_viewed`를 클라이언트에서 보낸다. `item_count = items.length`)
- 비고: `items`는 정렬 완료(친구 방문 합계 ↓ → 최근 방문일 ↓, D-05). 화면은 처음 `initialLimit`개만 보이고 `items.length > initialLimit`일 때만 `[ 더 보기 ]`. 합계 값은 응답에 없다(C-5). 위치 권한을 요청하지 않는다(REQ-04 AC-6).

#### GET /api/seeder-places?area={MvpArea}  (REQ-04 AC-7, EX-08, D-13)
- 인증: 로그인
- 타입: `SeederPlacesResult`
- 응답 200: `{ "data": { "items": [ { "user": { "userId": "usr_seoyeon", "name": "서연" }, "place": { "placeId": "pl_sn_01", "name": "성수 OO국수", "area": "seongsu", "category": "한식" }, "visitCount": 5, "lastVisitedAt": "2026-11-05T03:00:00.000Z" } ] }, "error": null }`
- 오류: 400 `INVALID_AREA`
- 이벤트: 없음
- 비고: S-09 빈 화면용. `area`를 빼면 3개 상권 전체에서 최대 5행. 화면 표기 "이름 · 장소 N회 · 최근 MM.DD"(정오표 C-05).

#### GET /api/places/{placeId}  (REQ-04 AC-8, REQ-06 AC-3·AC-6, REQ-07 AC-3, REQ-10 AC-5)
- 인증: 로그인
- 타입: `PlaceDetailResult`
- 응답 200:
```json
{ "data": {
    "place": { "placeId": "pl_sn_01", "name": "성수 OO국수", "area": "seongsu", "category": "한식", "lat": 37.5446, "lng": 127.0559, "address": "서울 성동구 …" },
    "friendRecords": [
      { "userId": "usr_minsu", "name": "민수", "visitCount": 4, "lastVisitedAt": "2026-11-05T03:00:00.000Z" }
    ],
    "myRecord": { "visitCount": 2, "lastVisitedAt": "2026-11-22T03:00:00.000Z" },
    "saved": false,
    "needsCheck": false
  }, "error": null }
```
- `friendRecords: []`이면 화면 "친구가 다시 간 기록은 아직 없어요". `myRecord`는 방문 0회면 `null`(줄 숨김).
- 오류: 404 `PLACE_NOT_FOUND`
- 이벤트: 없음
- 비고: `place.lat/lng`는 장소 좌표(카카오맵 딥링크용). 외부 지도 URL은 클라이언트 `src/lib/deeplink.ts`가 만든다.

#### POST /api/saves  (REQ-07 AC-1, K-02, K-06)
- 인증: 로그인
- 타입: `SaveRequest`, `SaveResult`
- 요청: `{ "placeId": "pl_sn_01", "source": "friend_list" }`
- 응답 200: `{ "data": { "placeId": "pl_sn_01", "saved": true }, "error": null }`
- 오류: 404 `PLACE_NOT_FOUND`
- 이벤트: `place_saved`(user_id, place_id, source, session_id, saved_at) — 저장되지 않은 상태에서 저장될 때만. 이미 저장 상태면 이벤트 없이 200
- 비고: 해제 뒤 다시 저장하면 `savedAt`이 새로 찍힌다.

#### DELETE /api/saves/{placeId}  (REQ-07 AC-1)
- 인증: 로그인
- 타입: `SaveResult`
- 응답 200: `{ "data": { "placeId": "pl_sn_01", "saved": false }, "error": null }`
- 이벤트: 없음
- 비고: `removedAt`을 기록한다(행 삭제 아님).

#### POST /api/places/{placeId}/reports  (REQ-10 AC-5, EX-07, D-14)
- 인증: 로그인
- 타입: `ReportResult`
- 요청: `{}` (텍스트 입력 없음)
- 응답 200: `{ "data": { "received": true }, "error": null }` — 같은 사람이 다시 신고해도 같은 응답(1건으로 셈)
- 오류: 404 `PLACE_NOT_FOUND`
- 이벤트: 없음
- 비고: 신고 수는 응답에 넣지 않는다. 화면 토스트 "알려 주셔서 고마워요". 라벨은 `GET /api/places/{placeId}`의 `needsCheck`.

### E. 기록·컬렉션·가본 곳 고르기 (M4)

#### GET /api/me/records  (REQ-02 AC-4·AC-5, REQ-07, REQ-08 AC-2, REQ-12)
- 인증: 로그인
- 타입: `MyRecordsResult`
- 응답 200:
```json
{ "data": {
    "myPlaces":   [ { "place": { "placeId": "pl_sn_01", "name": "성수 OO국수", "area": "seongsu", "category": "한식" }, "visitCount": 4, "lastVisitedAt": "2026-11-05T03:00:00.000Z", "memo": "국물 진함" } ],
    "oncePlaces": [ { "place": { "placeId": "pl_ej_03", "name": "을지로 ☐☐집", "area": "euljiro", "category": "한식" }, "visitCount": 1, "lastVisitedAt": "2026-11-18T03:00:00.000Z", "memo": null } ],
    "zeroPlaces": [ { "place": { "placeId": "pl_sn_02", "name": "성수 XX커피", "area": "seongsu", "category": "카페" }, "visitCount": 0, "lastVisitedAt": null, "memo": null, "origin": "saved" },
                    { "place": { "placeId": "pl_yn_04", "name": "연남 ◇◇집", "area": "yeonnam", "category": "한식" }, "visitCount": 0, "lastVisitedAt": null, "memo": null, "origin": "picked" },
                    { "place": { "placeId": "pl_ej_05", "name": "을지로 △△집", "area": "euljiro", "category": "한식" }, "visitCount": 0, "lastVisitedAt": null, "memo": "다음엔 영수증", "origin": "unverified", "unverifiedCount": 1, "heldCount": 0 } ]
  }, "error": null }
```
- 오류: 공통
- 이벤트: 없음(화면이 `list_viewed`(my_record))
- 비고: 장소당 1행. `memo`는 그 장소의 가장 최근 메모. `origin`(`ZeroOrigin`)은 `saved`(REQ-07) | `picked`(REQ-08) | `unverified`(D-15-a: 미인증 체크인만 있는 장소). 겹치면 `unverified` > `picked` > `saved`. 모든 행에 `unverifiedCount`(내 미인증 체크인 수, 0 가능)를 담는다 — 본인 응답에만 있고 다른 사람에게 가는 응답에는 없다(C-5). 묶음은 인증 `visitCount`로만 나눈다. `unverified` 행의 표시 문구는 Q-12(설계 기본값 "방문 0회 · 인증 전 기록 N건"). 정렬: 각 묶음 안에서 `lastVisitedAt` ↓(0회 묶음은 담은·저장 시각 ↓). **v3.3(Q-15)**: 보류(held) 체크인만 있는 장소도 0회 묶음에 `origin: "held"`로 남긴다. 우선순위는 `held` > `unverified` > `picked` > `saved`. 모든 행에 `heldCount`(내 보류 체크인 수, 0 가능)를 담는다. 본인 응답에만 있고 친구·공개 응답(지역 목록·장소 상세·초기 기록자·친구 지도·`/m/[handle]`)에는 없다(C-5).

#### GET /api/collections  (REQ-09 AC-1·AC-3)
- 인증: 로그인
- 타입: `CollectionsResult`
- 응답 200: `{ "data": { "items": [ { "collectionId": "cl_01", "name": "찐맛집", "placeCount": 3 } ] }, "error": null }`
- 이벤트: 없음
- 비고: 내 컬렉션만. `placeCount`는 나에게만 보이는 내 컬렉션 항목 수다(다른 사람 수치 아님).

#### POST /api/collections  (REQ-09 AC-1)
- 인증: 로그인
- 타입: `CollectionCreateRequest`, `CollectionSummary`
- 요청: `{ "name": "부모님 모시고" }`
- 응답 200: `{ "data": { "collectionId": "cl_02", "name": "부모님 모시고", "placeCount": 0 }, "error": null }`
- 오류: 400 `COLLECTION_NAME_INVALID`(빈 값, 20자 초과)
- 이벤트: 없음
- 비고: 공개 범위 필드 없음(REQ-09 AC-3).

#### GET /api/collections/{collectionId}  (REQ-09 AC-1·AC-3)
- 인증: 로그인(본인 컬렉션만)
- 타입: `CollectionDetailResult`
- 응답 200: `{ "data": { "collectionId": "cl_01", "name": "찐맛집", "items": [ { "place": { "placeId": "pl_sn_01", "name": "성수 OO국수", "area": "seongsu", "category": "한식" }, "visitCount": 4, "lastVisitedAt": "2026-11-05T03:00:00.000Z" } ] }, "error": null }`
- 오류: 404 `NOT_FOUND`(남의 컬렉션도 404. 존재를 드러내지 않는다)
- 이벤트: 없음(화면이 `list_viewed`(collection))

#### POST /api/collections/{collectionId}/items  (REQ-09 AC-1·AC-2)
- 인증: 로그인(본인)
- 요청: `{ "placeId": "pl_sn_01" }`
- 응답 200: `{ "data": { "collectionId": "cl_01", "placeId": "pl_sn_01", "added": true }, "error": null }` (이미 있으면 `added: false`)
- 오류: 404 `NOT_FOUND`, 400 `PLACE_NOT_IN_RECORDS`(내 기록·저장·담은 장소가 아님)
- 이벤트: 없음

#### DELETE /api/collections/{collectionId}/items/{placeId}  (REQ-09 AC-1)
- 인증: 로그인(본인)
- 응답 200: `{ "data": { "collectionId": "cl_01", "placeId": "pl_sn_01", "removed": true }, "error": null }`
- 오류: 404 `NOT_FOUND`
- 이벤트: 없음

#### GET /api/seed-places?area={MvpArea}  (REQ-08 AC-1)
- 인증: 로그인
- 타입: `SeedPlacesResult`
- 응답 200: `{ "data": { "area": "seongsu", "items": [ { "place": { "placeId": "pl_sn_01", "name": "성수 OO국수", "area": "seongsu", "category": "한식" }, "alreadyMine": false } ] }, "error": null }`
- 오류: 400 `INVALID_AREA`
- 이벤트: 없음
- 비고: `items: []`이면 화면 "이 동네는 아직 고를 수 있는 곳이 없어요". `alreadyMine`은 이미 내 기록(방문·담기)에 있는 장소(체크 표시, 다시 담지 않음).

#### POST /api/picks  (REQ-08 AC-2·AC-4·AC-5)
- 인증: 로그인
- 타입: `PickRequest`, `PickResult`
- 요청: `{ "placeIds": ["pl_sn_01", "pl_sn_03"] }` (1개 이상)
- 응답 200: `{ "data": { "importedCount": 2 }, "error": null }`
- 오류: 400 `VALIDATION_ERROR`(빈 배열), 404 `PLACE_NOT_FOUND`
- 이벤트: `importedCount ≥ 1`이면 `places_imported`(user_id, source=seed_pick, imported_count) 1회
- 비고: `PlaceStat(visitCount 0, pickedAt)`만 만든다. Visit·`checkin_completed` 없음(담기는 체크인이 아니다). 이미 PlaceStat이 있는 장소는 건너뛰고 세지 않는다.

### F. 공개 범위·공유·친구 지도 (M5)

#### GET /api/me  (REQ-06 AC-2·AC-3)
- 인증: 로그인
- 타입: `MeResult`
- 응답 200: `{ "data": { "userId": "usr_me", "name": "나", "handle": "h_x82kq", "visibility": "friends" }, "error": null }`

#### PATCH /api/me/visibility  (REQ-06 AC-2·AC-3·AC-6, REQ-05 AC-4, EX-10)
- 인증: 로그인
- 타입: `VisibilityRequest`, `MeResult`
- 요청: `{ "visibility": "link" }`
- 응답 200: `{ "data": { "userId": "usr_me", "name": "나", "handle": "h_x82kq", "visibility": "link" }, "error": null }`
- 오류: 400 `INVALID_VISIBILITY`
- 이벤트: 없음
- 비고: `link` → 다른 값으로 바꾸면 이미 보낸 링크는 바로 닫힌다(EX-10). 토스트는 WF S-08 문구.

#### POST /api/share-links  (REQ-05 AC-2·AC-4·AC-5)
- 인증: 로그인
- 타입: `ShareLinkResult`
- 요청: `{}`
- 응답 200: `{ "data": { "code": "sl_7d2p", "url": "https://dasigam.example/m/h_x82kq?utm_source=share&utm_medium=link&utm_campaign=sl_7d2p&ref=h_x82kq" }, "error": null }`
- 오류: 403 `VISIBILITY_NOT_LINK`(링크 공개가 아님)
- 이벤트: 없음(열릴 때 `share_link_opened`)
- 비고: 화면은 `navigator.share`로 보낸다. 파일 내보내기 경로는 없다(AC-5).

#### GET /api/friends/{userId}/places  (REQ-14 AC-1~AC-4, REQ-06 AC-6)
- 인증: 로그인
- 타입: `FriendMapResult`
- 응답 200:
```json
{ "data": { "friend": { "userId": "usr_minsu", "name": "민수" },
    "items": [ { "place": { "placeId": "pl_sn_01", "name": "성수 OO국수", "area": "seongsu", "category": "한식" }, "visitCount": 4, "lastVisitedAt": "2026-11-05T03:00:00.000Z" } ] }, "error": null }
```
- 오류: 403 `NOT_FRIEND`(맞팔 아님, 요청 상태 포함)
- 이벤트: 없음(화면이 `list_viewed`(friend_map))
- 비고: 친구가 나만 보기이거나 내 맛집이 없으면 둘 다 `items: []`로 같은 응답(화면 "아직 볼 수 있는 기록이 없어요"). 상권 구분 없음(outside 포함). 정렬 visitCount ↓ → lastVisitedAt ↓.

#### 페이지 데이터 계약: `/m/[handle]` (S-07, REQ-05 AC-1~AC-4, EX-10, TD-18)
- 공개 API 없음. 서버 컴포넌트가 `getPublicMap(handle, viewer)`를 호출한다.
- 타입: `PublicMapView`
```json
{ "state": "open",
  "owner": { "userId": "usr_jieun", "name": "지은" },
  "items": [ { "place": { "placeId": "pl_sn_01", "name": "성수 OO국수", "area": "seongsu", "category": "한식" }, "visitCount": 4, "lastVisitedAt": "2026-11-05T03:00:00.000Z" } ],
  "viewerIsMember": false }
```
  - `state`: `open`(visibility=link) | `closed`(friends·private 또는 handle 없음 — 구분하지 않음). `closed`면 `owner: null`, `items: []` → 화면 "지금은 볼 수 없는 지도예요" + `[ 다시감 시작하기 ]`.
  - `open`이고 `items: []` → "아직 두 번 이상 다시 간 곳이 없어요".
- 이벤트: handle이 실제 사용자이면 `share_link_opened`(link_owner_id, anon_id, is_member, utm_source, utm_medium, utm_campaign)를 렌더 때 1회 기록(state와 무관, K-05 분모). 같은 요청에서 `dg_ref` 쿠키(ref=share, 링크 주인, utm)를 쓴다. 회원이면 클라이언트가 `session_started`(platform=web)를 보낸다.
- 비고: 로그인·앱 설치 없이 열린다. 회원이 열면 랜딩 영역·가입 버튼을 숨긴다. 장소 행을 누르면 회원은 S-04로 가고 비회원은 링크가 없다(WF S-04 진입: "S-07 목록 행(회원일 때)").

### G. 인증 (M0)

#### /api/auth/* (Auth.js)
- 이 계약의 응답 형식(C-1)을 따르지 않는 Auth.js 기본 라우트다.
- dev 로그인: provider id `dev`, 자격 `{ "userId": "usr_me" }`(시드 사용자) 또는 `{ "newUserName": "새 사용자" }`. `AUTH_DEV_LOGIN=true` 또는 개발 환경에서만 등록.
- 로그인 직후 `(app)` 레이아웃은 `onboardedAt`이 없으면 `/onboarding`으로 보낸다.

---

## 3. 화면이 쓰는 API 요약

| 화면 | API |
|---|---|
| S-01 | `GET /api/areas/{area}/friend-places`, `POST /api/saves`, `DELETE /api/saves/{placeId}`, `POST /api/events` |
| S-02 | `POST /api/places/nearby`, `POST /api/receipts`, `GET /api/places/search`, `POST /api/checkins`, `POST /api/events` |
| S-03 | `PATCH /api/visits/{visitId}/memo` |
| S-04 | `GET /api/places/{placeId}`, `POST /api/saves`, `DELETE /api/saves/{placeId}`, `POST /api/places/{placeId}/reports`, `POST /api/events` |
| S-05 | `GET /api/me/records`, `GET/POST /api/collections`, `GET /api/collections/{id}`, `POST/DELETE /api/collections/{id}/items…`, `POST /api/events` |
| S-06 | `GET /api/friends`, `GET /api/invites/me`, `POST /api/contacts/match`, `POST /api/friend-requests`, `POST /api/friend-requests/{id}/accept` |
| S-06 6-b | `GET /api/friends/{userId}/places`, `POST /api/events` |
| S-07 | 페이지 데이터 계약 `/m/[handle]`, `POST /api/events`(회원) |
| S-08 | `GET /api/me`, `PATCH /api/me/visibility`, `POST /api/share-links` |
| S-09 | `GET /api/seeder-places`, `GET /api/seed-places`, `POST /api/picks` |
| S-10 | `GET /api/invites/{code}`, `POST /api/onboarding/complete`, `POST /api/invites/{code}/accept`, `POST /api/friend-requests` |

---

## 4. 이벤트 계약 (PRD v3 3절 이벤트 사전과 글자까지 같음)

`props` JSON의 키는 아래 '속성' 열 그대로다. 서버가 채우는 값은 클라이언트가 보내도 덮어쓴다.

| 이벤트 | 속성(사전 그대로) | 기록 주체 | 발생 API·화면 | 클라이언트가 보내는 속성 | 값 |
|---|---|---|---|---|---|
| `session_started` | user_id, platform, started_at | 클라이언트 | `POST /api/events` — `(app)` 레이아웃, S-07(회원) | platform, started_at | platform: `app`(로그인 화면) / `web`(S-07) |
| `signup_completed` | user_id, ref, utm_source, utm_medium, utm_campaign, anon_id | 서버 | `POST /api/onboarding/complete` | - | ref: `share`/`invite`/`organic`. utm은 `dg_ref` 쿠키, 없으면 null |
| `checkin_started` | user_id, entry_point | 클라이언트 | `POST /api/events` — S-02 시트 열림 | entry_point | `home`/`record`/`friend`/`place_detail` |
| `checkin_completed` | user_id, place_id, area, method, visit_count, is_promoted, tap_count, saved_within_30d, was_offline | 서버 | `POST /api/checkins`(counted·unverified) | - (요청 본문의 tapCount·wasOffline을 옮김) | area: `seongsu`/`yeonnam`/`euljiro`/`outside`, method: `receipt`/`location`/`search` |
| `checkin_held` | user_id, place_id, reason | 서버 | `POST /api/checkins`(held) | - | reason: `same_user_within_4h`/`device_multi_account` |
| `list_viewed` | user_id, list_type | 클라이언트 | `POST /api/events` — S-01, S-05, S-05 컬렉션, 6-b | list_type | `my_record`/`area`/`friend_map`/`collection` |
| `area_list_opened` | user_id, area, session_id, opened_at, item_count | 클라이언트 | `POST /api/events` — S-01 상권 목록 열림 | area, session_id, opened_at, item_count | area: `seongsu`/`yeonnam`/`euljiro`. item_count = 응답 `items.length` |
| `place_saved` | user_id, place_id, source, session_id, saved_at | 서버 | `POST /api/saves` | - (session_id는 `X-Dasigam-Session` 헤더) | source: `friend_list`/`place_detail` |
| `external_map_opened` | user_id, place_id, target_app, source, session_id | 클라이언트 | `POST /api/events`(sendBeacon) — S-04 외부 지도 버튼 | place_id, target_app, source, session_id | target_app: `naver`/`kakao`/`google`, source: `place_detail` |
| `friend_connected` | user_id, friend_id, channel | 서버 | `POST /api/invites/{code}/accept`, `POST /api/friend-requests/{id}/accept` | - | channel: `invite_link`/`contacts`/`request`. user_id = 성립시킨 사람(피초대자·수락자) |
| `share_link_opened` | link_owner_id, anon_id, is_member, utm_source, utm_medium, utm_campaign | 서버 | `/m/[handle]` SSR | - | is_member: 로그인 여부 |
| `places_imported` | user_id, source, imported_count | 서버 | `POST /api/picks` | - | source: `seed_pick` |

KPI 연결: K-01 `checkin_completed` / K-02 `place_saved` + `checkin_completed`(saved_within_30d) / K-03 `signup_completed`, `session_started`, `checkin_completed`, `list_viewed` / K-04 `friend_connected` / K-05 `share_link_opened` + `signup_completed`(anon_id로 연결) / K-06 `area_list_opened` → `place_saved` 또는 `external_map_opened`(같은 session_id). 검증용: `checkin_started`(REQ-01), `checkin_held`(REQ-10), `places_imported`(REQ-08).

---

## 5. 오류 코드 → 화면 문구

| code | 화면 | 문구(WF v3·정오표) |
|---|---|---|
| `PLACE_REQUIRED` | S-02 | "어디를 다녀왔는지 골라 주세요" (EX-09) |
| `LOCATION_TOO_FAR`, `LOCATION_PROOF_INVALID` | S-02 | 후보 화면으로 돌아가 "찾는 곳이 없나요? 영수증으로 기록해 주세요" (EX-06) |
| `RECEIPT_NOT_RECOGNIZED` | S-02 | "영수증을 읽지 못했어요. 다시 찍거나, 현재 위치로 기록하거나, 장소를 검색해 주세요" (EX-05) |
| 네트워크 실패(fetch 예외) | S-02 | 임시저장 + 토스트 "연결되면 바로 기록할게요" (EX-03) |
| 그 밖의 체크인 저장 실패 | S-02 | "기록하지 못했어요" + `[ 다시 시도 ]` |
| `MEMO_TOO_LONG`·메모 저장 실패 | S-03 | "메모를 저장하지 못했어요" + `[ 다시 시도 ]` |
| `INVALID_VISIBILITY`·저장 실패 | S-08 | "바꾸지 못했어요" + `[ 다시 시도 ]` |
| `VISIBILITY_NOT_LINK` | S-08 | 버튼 비활성 "링크 공개로 바꾸면 만들 수 있어요" |
| `NOT_FRIEND` | 6-b | 친구 목록으로 돌아간다 |
| 담기 실패 | S-09 | "담지 못했어요. 나중에 다시 시도하거나 친구를 초대해 보세요" |
| 가입 실패 | S-10 | "가입하지 못했어요" + `[ 다시 시도 ]` |
| 조회 네트워크·서버 오류 | 공통 | WF 0-4 |

---

## 6. 변경 이력

| 날짜 | 버전 | 내용 | 영향 모듈 |
|---|---|---|---|
| 2026-11-22 | v3 | 최초 작성(PRD v3·WF v3·정오표·결정 기록 기준) | 전체 |
| 2026-11-22 | v3.3 | Q-15(리더 결정): `GET /api/me/records`의 `ZeroOrigin`에 `held` 추가(보류만 있는 장소도 기록 탭에 남김, 우선순위 held > unverified > picked > saved), 모든 행에 `heldCount`(본인 응답 전용). 친구·공개 응답 변경 없음 | M4 BE/FE |
| 2026-11-22 | v3.2.1 | `RATE_LIMITED` 화면 문구 확정(리더 결정): 토스트 "잠시 후 다시 시도해 주세요" + 초대 링크 버튼. `[결정 필요]` 해소 | M2 FE |
| 2026-11-22 | v3.2 | O-M2-1: `POST /api/contacts/match`에 사용자별 제한(최근 60분 10회, 하루 누적 해시 1,000개, 요청당 500개 유지)과 오류 코드 429 `RATE_LIMITED` 추가. O-M2-2: `dg_ref` 귀속 규칙(invite는 share로 덮지 않음)과 쿠키 기록 주체(미들웨어) 명시. 응답 필드 변경 없음 | M2 BE/FE |
| 2026-11-22 | v3.1 | D-15(정오표 '추가' D-15-a·b·c, QA M1 D-1) 반영. ① `VisitStatus`에 `unverified` 추가: method=search 체크인은 항상 unverified, 보류 판정 없음, `promoted` 항상 false, 집계(`visitCount`·`lastVisitedAt`) 미포함 ② `POST /api/checkins` 요청에 선택 필드 `capturedAt`(참고값) 추가, unverified 응답 예시 추가, `occurredAt` = 서버 수신 시각(오프라인 재전송 포함) ③ `POST /api/receipts`의 `capturedAt`은 참고값, `expiresAt` = 서버 업로드 시각 + 30일 ④ `GET /api/me/records` 행에 `unverifiedCount`, `origin`에 `unverified`(`ZeroOrigin` 타입) ⑤ `checkin_completed`는 unverified에도 기록(method=search, is_promoted=false), 이벤트 이름·속성 변경 없음. 친구·공개 응답(지역 목록·장소 상세·초기 기록자·친구 지도·`/m/[handle]`)은 필드 변경 없음 — 집계 규칙만 바뀐다(tech_design 3.2) | M1 BE/FE, M3, M4, M5 |
