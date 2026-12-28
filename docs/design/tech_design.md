# 다시감 MVP 기술 설계 v3

| 항목 | 내용 |
|---|---|
| 근거 | `docs/planning/PRD_v3.md`(REQ-01~REQ-14, EX-01~EX-12, 이벤트 사전 12종), `docs/planning/wireframes_v3.md`(S-01~S-10), `docs/planning/errata_v3.md`(원문보다 우선, '추가' D-15-a·b·c 포함), `docs/planning/decisions.md`(수치·규칙 정본, D-15까지) |
| 짝 문서 | `docs/design/api_contract.md` (API·이벤트 이름의 정본. 이 문서와 다르면 계약 문서를 따른다) |
| 버전 | v3.2 (2026-11-22, D-15·계약 v3.2 반영). PRD·WF 버전 번호에 맞춘다. 변경 내역은 9절 |
| 작성 | architect |

**읽는 순서**: 1절(결정) → 3절(도메인 규칙 상수) → 5절(모듈) → api_contract.md. 구현 단계는 5절 표로 작업을 등록한다.

**입력 문서 사이의 충돌과 처리** (PRD > 정오표 반영 WF > 스킬 기본값 순으로 따랐다)

| 충돌 | 따른 쪽 | 설계 반영 |
|---|---|---|
| 스킬 기본값 "공개 범위 기본값은 비공개" ↔ PRD REQ-06 AC-2·D-01 "친구 공개" | PRD·D-01 | `User.visibility` 기본값 `friends` |
| 스킬 기본값 "비공개면 '비공개 목록이에요' 화면" ↔ PRD EX-10 "지금은 볼 수 없는 지도예요" | PRD | S-07 닫힘 상태 문구는 EX-10 문구 |
| WF EX-05 문구(장소 검색 누락) ↔ PRD EX-05 | 정오표 C-04 | PRD 문구 사용 |
| WF S-09 초기 기록자 표기 "5회 다시 감" ↔ S-01 표기 | 정오표 C-05 | "이름 · 장소 N회 · 최근 MM.DD"로 통일 |
| 스킬 딥링크 문서에 구글 지도 없음 ↔ D-08 구글 포함 | D-08 | 6절에 구글 지도 URL 추가(공식 문서 확인) |

---

## 1. 스택과 결정 기록

### 1.1 스택

| 영역 | 선택 | 비고 |
|---|---|---|
| 프레임워크 | Next.js App Router(15.x) + React 19 + TypeScript `strict` | 정확한 버전은 M0에서 설치 시 고정(`package.json`에 `^` 없이) |
| DB | Prisma 6.x + SQLite(로컬 `web/prisma/dev.db`) → Postgres(배포) | provider만 바꾼다 |
| 스타일 | Tailwind CSS, 모바일 우선 360~430px | |
| 인증 | Auth.js(next-auth v5), JWT 세션 | 로컬은 dev 로그인(Credentials). 소셜은 키 확보 후 |
| 테스트 | Vitest(도메인·서비스·라우트 핸들러), Playwright(M6 스모크 3개) | 테스트 DB: `file:./test.db`, 테스트마다 초기화 |
| 오프라인 큐 | IndexedDB(`idb-keyval`) | 영수증 사진 Blob 보관 때문에 localStorage 대신 |
| 런타임 | Node 20 LTS 이상 | |

### 1.2 결정 기록

| ID | 결정 | 선택 | 대안 | 이유 |
|---|---|---|---|---|
| TD-01 | 열거값 저장 방식 | Prisma `String` 열 + `src/domain/constants.ts`의 TS 유니언·검증 | Prisma `enum` | SQLite와 Postgres 양쪽에서 같은 스키마로 돈다. 허용 값은 상수 파일 한 곳에서 검증한다 |
| TD-02 | 재방문 집계 위치 | 서버 트랜잭션 안에서 `Visit` 쓰기와 `PlaceStat` 갱신을 함께 | 조회 시 COUNT | 목록 조회(REQ-04·05·14)가 많아 집계 테이블이 단순하다. 클라이언트가 보낸 횟수는 받지 않는다 |
| TD-03 | `PlaceStat.status` 열 | 두지 않고 `visitCount`에서 파생(`>= 2`면 내 맛집) | 상태 열 저장 | 두 값이 어긋날 여지를 없앤다. 스킬 3절의 status는 파생값으로 대신한다 |
| TD-04 | 위치 인증 방식 | `POST /api/places/nearby`가 좌표를 받아 150m 안 후보와 서명된 `locationProof`를 돌려주고, 체크인은 proof만 보낸다. 좌표는 요청 처리 후 버린다 | 체크인 요청에 좌표 동봉 | ① 좌표가 URL·접근 로그·오프라인 큐 어디에도 남지 않는다(REQ-06 AC-5) ② 오프라인 체크인도 좌표 없이 큐에 담긴다 ③ 클라이언트 시계를 믿지 않는다. 방문 시각은 서버 수신 시각이다(D-15-b, TD-22) |
| TD-05 | 좌표 전달 메서드 | `POST`(본문) | `GET ?lat=&lng=` | 쿼리스트링은 서버·프록시 로그에 남는다 |
| TD-06 | 영수증 촬영 | 화면 안 카메라(`getUserMedia`) + 자체 `[ 촬영 ]` 버튼. 미지원·거부 시 `<input type="file" capture>`로 대체 | 처음부터 file input | iOS 기본 카메라는 셔터 뒤에 '사진 사용' 탭이 한 번 더 있어 3탭(REQ-01 AC-2)을 넘는다. WF S-02 B-2 화면 구조와도 같다 |
| TD-07 | 체크인 멱등성 | 클라이언트가 만든 `clientCheckinId`(UUID), `(userId, clientCheckinId)` 유니크 | 서버 중복 감지 | 오프라인 재전송(EX-03)에서 한 방문이 두 번 세지지 않는다. 재방문 자체는 막지 않는다(EX-02) |
| TD-08 | 기기 식별 | 미들웨어가 발급하는 `dg_device` 쿠키(httpOnly, 1년) | 브라우저 지문 | 지문 수집은 개인정보 부담이 크다. 쿠키 삭제로 우회할 수 있다는 한계는 Phase 3 제재 범위로 둔다 |
| TD-09 | 비회원 식별 | 미들웨어가 발급하는 `dg_anon` 쿠키 | 없음 | `share_link_opened.anon_id` ↔ `signup_completed.anon_id`를 이어 K-05를 계산한다 |
| TD-10 | 가입 경로 기록 | `/m/[handle]`·`/invite/[code]` 진입 때 `dg_ref` 쿠키(ref, utm, 링크 주인·초대 코드)를 쓰고, 첫 로그인 뒤 `POST /api/onboarding/complete`가 읽어 `signup_completed`를 1회 기록 | Auth.js `createUser` 이벤트 | Auth.js 이벤트에서는 요청 쿠키를 다루기 어렵다. `User.onboardedAt`으로 1회만 기록한다 |
| TD-11 | 서버 기록 이벤트 | `signup_completed`, `checkin_completed`, `checkin_held`, `place_saved`, `friend_connected`, `share_link_opened`, `places_imported` 7종은 서버가 기록 | 전부 클라이언트 | 저장·성립이 서버에서 확정된다. `share_link_opened`는 SSR 페이지에서 기록한다 |
| TD-12 | 클라이언트 이벤트 | `session_started`, `checkin_started`, `list_viewed`, `area_list_opened`, `external_map_opened` 5종만 `POST /api/events`로 받는다(허용 목록) | 이름 제한 없음 | 서버 확정 이벤트를 클라이언트가 위조하지 못하게 한다. `user_id`는 서버가 세션에서 채운다 |
| TD-13 | 보류 체크인 시 이벤트 | 보류(`held`)면 `checkin_held`만 기록하고 `checkin_completed`는 기록하지 않는다 | 둘 다 기록 | K-01이 `checkin_completed`로 계산되므로 보류 건이 지표에 섞이지 않는다(PRD K-01 정의 "보류된 체크인은 빼고"). 열린 질문 Q-07로 planner 확인 |
| TD-14 | 친구 관계 저장 | `Friendship` 대칭 1행(`userLowId < userHighId`) + `FriendRequest` | 방향 2행 | 맞팔 1건 = 1행이라 `friend_connected` 1회 기록과 맞는다 |
| TD-15 | 지역 목록 페이지네이션 | 서버가 정렬된 전체 목록을 주고 클라이언트가 5곳만 먼저 보여 준다(`initialLimit: 5`) | 서버 페이지네이션 | 친구 수가 적은 MVP 규모에서 단순하다. '더 보기'는 네트워크 호출 없이 펼친다 |
| TD-16 | 화면에 보이지 않을 수치는 응답에서 뺀다 | 지역 목록 응답에 친구 방문 합계를 넣지 않는다(정렬은 서버에서 끝냄) | 합계 필드 포함 | 응답에 있으면 언젠가 화면에 나온다. PRD REQ-04 AC-5 |
| TD-17 | `platform` 값 | `(app)` 라우트 그룹 화면 = `app`, 공개 웹 `/m/[handle]` = `web` | PWA standalone 여부 | WF 계측 표(S-01 = app, S-07 = web)를 그대로 따른다. 네이티브 앱이 없는 MVP의 해석이라 Q-03으로 남긴다 |
| TD-18 | 공개 지도 데이터 경로 | `/m/[handle]` 서버 컴포넌트가 서비스 함수를 직접 호출(공개 API 없음) | `GET /api/public/...` | 쓰는 곳이 SSR 하나뿐이라 API를 따로 열지 않는다. 데이터 형태는 계약 문서 '페이지 데이터 계약'에 고정 |
| TD-19 | 영수증 파일 저장 | `FileStorage` 어댑터, 로컬은 `web/storage/receipts/`(git 제외) | 처음부터 S3 | 키 없이 돈다. 30일 삭제는 `npm run jobs:purge-receipts`와 업로드 시 지연 삭제 두 가지로 보장 |
| TD-20 | 앱 안 지도 SDK | 넣지 않는다. S-01 `[목록|지도]`의 지도는 상권 중심 정적 표시(P2, M3 여력 시) | 지도 SDK | 보완재 원칙. 위치 권한 요청 없음(REQ-04 AC-6) |
| TD-21 | 미인증 체크인 표현(D-15-a) | `Visit.status`에 세 번째 값 `unverified`. method=search면 항상 unverified이고 보류 판정을 하지 않으며 PlaceStat을 건드리지 않는다. 본인 기록 화면의 미인증 건수는 `GET /api/me/records`가 Visit에서 센다 | `Visit.verified` 불리언 열 / `PlaceStat.unverifiedCount` 열 | 집계 규칙("PlaceStat = counted만")이 그대로라 M3·M5의 모든 `visitCount ≥ 2` 쿼리가 자동으로 미인증을 뺀다. 친구·공개 응답 필드가 바뀌지 않는다. 미인증 건수는 본인 화면에만 쓰여 집계 열을 둘 이유가 없다 |
| TD-22 | 방문 시각(D-15-b) | 모든 방법에서 `Visit.occurredAt` = 서버 수신 시각(오프라인 재전송 포함). 클라이언트 `capturedAt`은 `Visit.clientCapturedAt`(체크인 요청)·`Receipt.capturedAt`(업로드 요청)에 참고값으로만 저장. `Receipt.expiresAt` = 서버 업로드 시각 + 30일 | 클라이언트 capturedAt을 `[now − 7일, now]`로 보정해 방문 시각으로(v3) | v3 방식은 capturedAt을 거슬러 올려 4시간 규칙을 피할 수 있었다(QA M1 D-1). 대가: 오프라인 체크인의 방문 시각이 실제보다 늦게 찍힌다(사용자 결정으로 감수). proof 재전송 우회는 Q-14 |

---

## 2. 데이터 모델

### 2.1 Prisma 스키마 초안 (`web/prisma/schema.prisma`)

```prisma
generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "sqlite" // 배포: "postgresql"
  url      = env("DATABASE_URL")
}

/// REQ-03, REQ-05, REQ-06. 공개 범위 기본값 friends(D-01)
model User {
  id              String    @id @default(cuid())
  handle          String    @unique              // /m/[handle] (REQ-05). 무작위 생성, 이름에서 만들지 않음
  name            String
  visibility      String    @default("friends")  // private | friends | link (REQ-06 AC-2·AC-3)
  phoneHash       String?   @unique              // 연락처 매칭(REQ-03 AC-3). 원문 번호는 저장하지 않음
  isSeeder        Boolean   @default(false)      // 초기 기록자 후보(REQ-04 AC-7)
  seederConsentAt DateTime?                      // 명시적 공개 동의 시각(D-13). null이면 노출하지 않음
  signupRef       String?                        // share | invite | organic
  onboardedAt     DateTime?                      // signup_completed 1회 기록 기준(TD-10)
  createdAt       DateTime  @default(now())

  accounts         Account[]
  visits           Visit[]
  placeStats       PlaceStat[]
  receipts         Receipt[]
  saves            Save[]
  collections      Collection[]
  reports          Report[]
  invite           Invite?
  shareLinks       ShareLink[]
  sentRequests     FriendRequest[] @relation("RequestFrom")
  receivedRequests FriendRequest[] @relation("RequestTo")
  friendshipsLow   Friendship[]    @relation("FriendLow")
  friendshipsHigh  Friendship[]    @relation("FriendHigh")
}

/// Auth.js OAuth 계정(소셜 로그인 도입 시 사용). dev 로그인은 쓰지 않음
model Account {
  id                String  @id @default(cuid())
  userId            String
  type              String
  provider          String
  providerAccountId String
  refresh_token     String?
  access_token      String?
  expires_at        Int?
  token_type        String?
  scope             String?
  id_token          String?
  session_state     String?
  user              User    @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@unique([provider, providerAccountId])
}

/// REQ-01, REQ-04, REQ-08, EX-11. 좌표는 장소의 공개 좌표이며 사용자 위치가 아님
model Place {
  id              String   @id @default(cuid())
  name            String
  area            String                         // seongsu | yeonnam | euljiro | outside
  category        String                         // 한식, 카페 등 표시용
  lat             Float
  lng             Float
  address         String?
  provider        String   @default("seed")      // seed | kakao
  providerPlaceId String?
  pickable        Boolean  @default(false)       // '가본 곳 고르기' 목록 노출(REQ-08 AC-1)
  createdAt       DateTime @default(now())

  visits          Visit[]
  placeStats      PlaceStat[]
  saves           Save[]
  reports         Report[]
  collectionItems CollectionItem[]

  @@unique([provider, providerPlaceId])
  @@index([area])
}

/// 체크인 1건. REQ-01, REQ-02, REQ-10(held), REQ-12(memo). 좌표 열 없음(REQ-06 AC-5)
model Visit {
  id              String   @id @default(cuid())
  userId          String
  placeId         String
  method          String                         // receipt | location | search
  status          String                         // counted | held | unverified(method=search, D-15-a, TD-21)
  heldReason      String?                        // same_user_within_4h | device_multi_account
  occurredAt      DateTime                       // 방문 시각 = 서버 수신 시각(D-15-b, TD-22)
  clientCapturedAt DateTime?                     // 클라이언트가 보낸 capturedAt. 참고값, 판정·집계·정렬에 쓰지 않음
  createdAt       DateTime @default(now())       // 서버 반영 시각
  deviceId        String                         // dg_device 쿠키(TD-08)
  clientCheckinId String                         // 멱등 키(TD-07)
  wasOffline      Boolean  @default(false)
  tapCount        Int?                           // 계측용, 집계에 쓰지 않음
  receiptId       String?  @unique
  memo            String?                        // 40자 이하(D-12)
  user            User     @relation(fields: [userId], references: [id], onDelete: Cascade)
  place           Place    @relation(fields: [placeId], references: [id])
  receipt         Receipt? @relation(fields: [receiptId], references: [id])

  @@unique([userId, clientCheckinId])
  @@index([userId, placeId, occurredAt])
  @@index([placeId, deviceId, occurredAt])
}

/// 사용자×장소 집계. REQ-02(visitCount·lastVisitedAt), REQ-08(pickedAt, 방문 0회)
model PlaceStat {
  id            String    @id @default(cuid())
  userId        String
  placeId       String
  visitCount    Int       @default(0)            // counted Visit 수. held·unverified 제외(D-15-a). 친구·공개에 보이는 유일한 횟수
  lastVisitedAt DateTime?                        // counted Visit의 최대 occurredAt
  pickedAt      DateTime?                        // '가본 곳 고르기'로 담은 시각
  createdAt     DateTime  @default(now())
  updatedAt     DateTime  @updatedAt
  user          User      @relation(fields: [userId], references: [id], onDelete: Cascade)
  place         Place     @relation(fields: [placeId], references: [id])

  @@unique([userId, placeId])
  @@index([placeId, visitCount])
}

/// 영수증. REQ-01, REQ-06 AC-5(30일 삭제), EX-05
model Receipt {
  id                String    @id @default(cuid())
  userId            String
  filePath          String?                      // 삭제 후 null
  status            String                       // recognized | unreadable
  recognizedPlaceId String?
  capturedAt        DateTime                     // 클라이언트 촬영 시각. 참고값([now−7일, now] 보정, 없으면 서버 시각, D-15-b)
  expiresAt         DateTime                     // 서버 업로드 시각(createdAt) + 30일(D-15-b)
  deletedAt         DateTime?
  createdAt         DateTime  @default(now())
  user              User      @relation(fields: [userId], references: [id], onDelete: Cascade)
  visit             Visit?

  @@index([expiresAt, deletedAt])
}

/// 저장. REQ-07. 해제는 removedAt(재저장 시 savedAt 갱신, removedAt null)
model Save {
  id        String    @id @default(cuid())
  userId    String
  placeId   String
  source    String                               // friend_list | place_detail
  savedAt   DateTime  @default(now())
  removedAt DateTime?
  user      User      @relation(fields: [userId], references: [id], onDelete: Cascade)
  place     Place     @relation(fields: [placeId], references: [id])

  @@unique([userId, placeId])
}

/// 맞팔 1건 = 1행(TD-14). REQ-03
model Friendship {
  id         String   @id @default(cuid())
  userLowId  String                              // 두 id 중 사전순 앞
  userHighId String
  channel    String                              // invite_link | contacts | request
  createdAt  DateTime @default(now())
  userLow    User     @relation("FriendLow", fields: [userLowId], references: [id], onDelete: Cascade)
  userHigh   User     @relation("FriendHigh", fields: [userHighId], references: [id], onDelete: Cascade)

  @@unique([userLowId, userHighId])
}

/// 맞팔 요청. REQ-03 AC-2·AC-7. 초대 링크 경로는 요청을 만들지 않음(C-01)
model FriendRequest {
  id          String    @id @default(cuid())
  fromUserId  String
  toUserId    String
  channel     String                             // contacts | request(공유 링크 경유, D-09)
  status      String    @default("pending")      // pending | accepted
  createdAt   DateTime  @default(now())
  respondedAt DateTime?
  fromUser    User      @relation("RequestFrom", fields: [fromUserId], references: [id], onDelete: Cascade)
  toUser      User      @relation("RequestTo", fields: [toUserId], references: [id], onDelete: Cascade)

  @@unique([fromUserId, toUserId])
}

/// 초대 링크. 사용자당 1개 고정 코드. REQ-03 AC-1
model Invite {
  id        String   @id @default(cuid())
  code      String   @unique
  inviterId String   @unique
  createdAt DateTime @default(now())
  inviter   User     @relation(fields: [inviterId], references: [id], onDelete: Cascade)
}

/// 공유 링크 생성 기록. code가 utm_campaign 값. REQ-05 AC-2
model ShareLink {
  id        String   @id @default(cuid())
  code      String   @unique
  userId    String
  createdAt DateTime @default(now())
  user      User     @relation(fields: [userId], references: [id], onDelete: Cascade)
}

/// 컬렉션. REQ-09. 공개 범위 열 없음(REQ-09 AC-3, 나만 봄)
model Collection {
  id        String           @id @default(cuid())
  userId    String
  name      String
  createdAt DateTime         @default(now())
  user      User             @relation(fields: [userId], references: [id], onDelete: Cascade)
  items     CollectionItem[]
}

model CollectionItem {
  collectionId String
  placeId      String
  addedAt      DateTime   @default(now())
  collection   Collection @relation(fields: [collectionId], references: [id], onDelete: Cascade)
  place        Place      @relation(fields: [placeId], references: [id])

  @@id([collectionId, placeId])
}

/// 연락처 매칭 요청 기록(O-M2-1 열거 방지). 해시는 저장하지 않고 개수만
model ContactMatchLog {
  id        String   @id @default(cuid())
  userId    String
  hashCount Int
  createdAt DateTime @default(now())
  user      User     @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@index([userId, createdAt])
}

/// 폐업·정보 불일치 신고. 같은 사람 반복 신고 = 1건(D-14). REQ-10 AC-5
model Report {
  id        String   @id @default(cuid())
  userId    String
  placeId   String
  createdAt DateTime @default(now())
  user      User     @relation(fields: [userId], references: [id], onDelete: Cascade)
  place     Place    @relation(fields: [placeId], references: [id])

  @@unique([userId, placeId])
}

/// 계측 이벤트(PRD 3절 이벤트 사전 12종). props는 사전 속성 이름 그대로의 JSON 문자열
model Event {
  id        String   @id @default(cuid())
  name      String
  userId    String?
  anonId    String?
  sessionId String?
  props     String
  createdAt DateTime @default(now())

  @@index([name, createdAt])
}
```

### 2.2 모델 ↔ REQ

| 모델 | 연결 REQ | 핵심 규칙 |
|---|---|---|
| User | REQ-03, REQ-05, REQ-06, REQ-04 AC-7 | `visibility` 기본 `friends`. `seederConsentAt`이 있어야 초기 기록자로 노출 |
| Place | REQ-01, REQ-04, REQ-08, EX-11 | `area`는 4값. 상권 밖은 `outside` |
| Visit | REQ-01, REQ-02, REQ-10, REQ-12 | 지우지 않는다. 보류·미인증도 행으로 남긴다. 좌표 열 없음. `occurredAt` = 서버 수신 시각 |
| PlaceStat | REQ-02, REQ-08 | `visitCount >= 2` = 내 맛집. 0이면 '방문 0회인 곳'. counted Visit만 반영, 미인증 체크인은 PlaceStat을 만들거나 바꾸지 않는다(D-15-a) |
| Receipt | REQ-01, REQ-06 AC-5, EX-05 | `expiresAt` 지나면 파일 삭제, 행은 남김 |
| Save | REQ-07 | `saved_within_30d` 계산 근거 |
| Friendship / FriendRequest / Invite | REQ-03 | 성립 = Friendship 생성 순간 |
| ShareLink | REQ-05 | utm_campaign 값 |
| Collection / CollectionItem | REQ-09 | 나만 봄 |
| Report | REQ-10 AC-5, EX-07 | 서로 다른 신고자 3명 이상이면 "확인 필요" |
| ContactMatchLog | REQ-03 AC-3 | 사용자별 매칭 제한 계산용. 해시 개수만, 해시 원문 없음(O-M2-1) |
| Event | 3절 KPI 전부 | 이벤트 이름·속성은 PRD 사전과 글자까지 같다 |

### 2.3 금지 필드 점검

- 스키마에 점수·별 개수·반응 수·친구 수 열이 없다: `rating`, `stars`, `likeCount`, `followerCount`, `rank` 없음. <!-- forbidden-ok: 금지 필드 점검 문장 -->
- 사용자 좌표 열이 없다. `Place.lat/lng`는 장소의 공개 좌표다. 이동 경로를 남길 수 있는 테이블이 없다.
- 컬렉션 공개 범위 열이 없다(REQ-09 AC-3).
- 친구 수·저장 수는 저장된 열이 아니라 COUNT로만 셀 수 있고, 그런 수치를 돌려주는 API가 없다(계약 문서 공통 규칙 C-5).

### 2.4 시드 (`web/prisma/seed.ts`, `prisma/seed-data/*.json`)

외부 API 키 없이 전체 흐름이 돌도록 다음을 넣는다. 장소 이름은 가상의 이름이다.

| 대상 | 내용 | 확인할 흐름 |
|---|---|---|
| 장소 | 성수·연남·을지로 각 10곳(`pickable: true`), 상권 밖(`outside`) 3곳. 상권마다 서로 150m 안에 붙은 장소 3곳 이상 | 근처 후보, 가본 곳 고르기, EX-11 |
| 사용자 | `me`(dev 기본), 친구 `민수`·`지은`(me와 맞팔), `하나`(me에게 맞팔 요청 pending), `도윤`(me와 친구 아님, link 공개), `서연`·`도현`(isSeeder, 동의함), `준호`(isSeeder, 동의 안 함), `유나`(me와 맞팔, visibility=private) | S-06 요청함, 나만 보기 숨김, 초기 기록자 동의 필터 |
| 방문 | 민수·지은이 성수에 내 맛집 6곳 이상(정렬 동률 1쌍 포함), 연남 2곳. 을지로는 친구 기록 0곳 | 5곳 + 더 보기, D-05 동률, 콜드 스타트 |
| 초기 기록자 | 서연(성수·을지로), 도현(연남) 내 맛집. 준호(을지로, 미동의) | REQ-04 AC-7 |
| 전화번호 해시 | 민수·도윤·하나에 `phoneHash` | 연락처 매칭 |
| 영수증 스텁 픽스처 | `web/fixtures/receipts/{placeId}.jpg` 형식 3장, `unreadable.jpg` 1장 | 인식 성공·실패(EX-05) |

`npm run db:reset` = `prisma migrate reset --force` + 시드. 시드는 `PlaceStat`을 직접 쓰지 않고 `recordCheckin()` 서비스로 방문을 넣어 집계 경로를 함께 검증한다(occurredAt을 과거로 넣는 시드 전용 옵션 사용).

---

## 3. 도메인 규칙

### 3.1 상수 (`web/src/domain/constants.ts` 한 곳에 모은다)

| 상수 | 값 | 출처 | 사용 위치 |
|---|---|---|---|
| `PROMOTION_MIN_VISITS` | 2 | REQ-02 AC-2·AC-5 | `src/domain/visit.ts`, 모든 '내 맛집' 쿼리 |
| `HOLD_SAME_USER_WINDOW_MS` | 4시간(14,400,000) | D-02, REQ-10 AC-4(가) | `src/domain/visit.ts` |
| `HOLD_DEVICE_ACCOUNT_LIMIT` | 3 (그날 그 기기·장소에서 3번째 계정부터 보류) | D-02, D-02 해석, 정오표 | `src/domain/visit.ts` |
| `DAY_BOUNDARY_TIMEZONE` | `Asia/Seoul` (하루 = KST 달력일) | 설계 결정(Q-09) | `src/domain/time.ts` |
| `LOCATION_RADIUS_M` | 150 | D-03, REQ-01 AC-5 | `src/domain/geo.ts` |
| `NEARBY_CANDIDATE_LIMIT` | 5 (가까운 순) | 설계 제안(Q-09) | `src/server/services/places.ts` |
| `RECEIPT_RETENTION_DAYS` | 30 | D-04, REQ-06 AC-5 | `src/server/services/receipts.ts`, 퍼지 잡 |
| `OFFLINE_MAX_AGE_DAYS` | 7 (locationProof 유효 기간 = 오프라인 재전송 허용 기간, 영수증 `capturedAt` 참고값 보정 하한. 방문 시각에는 쓰지 않음, D-15-b) | 설계 제안(Q-09) | `src/server/location-proof.ts`, `src/server/services/receipts.ts` |
| `MEMO_MAX_LENGTH` | 40 | D-12, REQ-12 AC-2 | `src/domain/visit.ts`, 메모 입력 컴포넌트 |
| `AREA_LIST_INITIAL_LIMIT` | 5 | REQ-04 AC-4 | 지역 목록 응답 `initialLimit`, S-01 |
| `REPORT_LABEL_THRESHOLD` | 3 (서로 다른 신고자 수) | REQ-10 AC-5, D-14 | `src/domain/report.ts` |
| `SAVED_WITHIN_DAYS` | 30 | REQ-07 AC-2, K-02 | `src/domain/visit.ts` |
| `MVP_AREAS` | `seongsu`, `yeonnam`, `euljiro` (+ 체크인용 `outside`) | PRD 2절, D-06 | `src/domain/constants.ts` |
| `AREA_LABELS` | 성수, 연남, 을지로 | WF S-01 | UI |
| `VISIBILITY` | `private`(나만 보기), `friends`(친구 공개, 기본), `link`(링크 공개) | D-01, REQ-06 AC-3 | `src/domain/privacy.ts` |
| `EXTERNAL_MAP_TARGETS` | `naver`, `kakao`, `google` | D-08 | `src/lib/deeplink.ts` |
| `SESSION_IDLE_MINUTES` | 30 | 설계 제안(Q-09) | `src/lib/session.ts` |
| `COLLECTION_NAME_MAX_LENGTH` | 20 | 설계 제안(Q-09) | 컬렉션 API·시트 |
| `CONTACT_MATCH_MAX` | 500 (요청당 해시 수) | 계약 `TOO_MANY_CONTACTS` | `src/server/services/contacts.ts` |
| `CONTACT_MATCH_HOURLY_REQUEST_LIMIT` | 10 (최근 60분 요청 수) | O-M2-1, 계약 v3.2 | `contacts.ts` → 429 `RATE_LIMITED` |
| `CONTACT_MATCH_DAILY_HASH_LIMIT` | 1,000 (KST 하루 누적 해시 수) | O-M2-1, 계약 v3.2 | `contacts.ts` → 429 `RATE_LIMITED` |

PRD·결정 기록에 없는 수치(표에서 '설계 제안')는 동작을 바꾸지 않는 기술 상수이며 열린 질문 Q-09에 모았다.

### 3.2 규칙 표

| 규칙 | 조건 / 상수 | 위치 | REQ / 예외 |
|---|---|---|---|
| 체크인 필수값 | `placeId` 하나. 없으면 저장하지 않음 | `src/domain/visit.ts` `validateCheckinInput` | REQ-01 AC-4, EX-09 |
| 인증 방법 | `receipt`(인식된 영수증 + 같은 장소), `location`(유효한 `locationProof`에 placeId 포함), `search`(본인의 `unreadable` 영수증이 있을 때만) | `src/server/services/checkin.ts` | REQ-01 AC-1·AC-3·AC-6, EX-05, D-03 |
| 미인증 | `method = search`면 `status = unverified`(`isVerifiedMethod`). 보류 판정(가)(나)를 하지 않고 PlaceStat을 건드리지 않는다. 응답 `visitCount`·`lastVisitedAt`은 기존 인증 집계값, `promoted` 항상 false. `checkin_completed`(method=search, is_promoted=false) 기록 | `src/domain/visit.ts`, `checkin.ts` `recordUnverifiedTx` | REQ-02, D-15-a |
| 방문 시각 | 모든 방법: `occurredAt` = 서버 수신 시각(오프라인 재전송도 동일). 요청 `capturedAt`은 `clientCapturedAt`에 참고값으로만(형식 오류는 무시). proof 유효 기간 7일은 그대로 검사 | `src/domain/visit.ts`, `checkin.ts` | REQ-10 AC-3, EX-03, D-15-b |
| 위치 후보 | 장소 좌표와 하버사인 거리 ≤ 150m, 가까운 순 최대 5곳. 좌표는 응답 후 버림 | `src/domain/geo.ts`, `src/server/services/places.ts` | REQ-01 AC-5, REQ-06 AC-5 |
| 재방문 집계 | counted면 같은 트랜잭션에서 `visitCount + 1`, `lastVisitedAt = max(기존, occurredAt)`. 새 장소 행 없음 | `src/domain/visit.ts` `applyCountedVisit` | REQ-02 AC-1, EX-02 |
| 승격 | 이번 체크인으로 `visitCount`가 정확히 2가 되면 `promoted: true`(1회만) | `src/domain/visit.ts` | REQ-02 AC-2 |
| 비정상(가) | 인증 체크인(receipt·location)만 판정. 같은 사용자·같은 장소의 인증 Visit(counted·held, unverified 제외)과 `|occurredAt 차이| ≤ 4시간`이면 held, reason `same_user_within_4h`. 4시간 정각도 보류("이내") | `src/domain/visit.ts` `judgeHold` | REQ-10 AC-4, EX-04, D-02 |
| 비정상(나) | 인증 체크인만 판정. 같은 `deviceId`·같은 장소·같은 KST 날짜(서버 `occurredAt` 기준)에 인증 체크인(counted·held)한 계정을 첫 체크인 순으로 세어 이 계정이 3번째 이후면 held, reason `device_multi_account`. 앞선 두 계정은 소급하지 않음 | `src/domain/visit.ts` `judgeHold` | REQ-10 AC-4, D-02 해석, 정오표 |
| 판정 순서 | (가) → (나). 둘 다 해당하면 (가) 사유 | `judgeHold` | |
| 보류 처리 | Visit 행은 `status: held`로 남기고 PlaceStat은 건드리지 않음. 응답 `status: "held"` | `src/server/services/checkin.ts` | REQ-02 AC-3, EX-04 |
| 멱등 | `(userId, clientCheckinId)`가 이미 있으면 처음 결과를 `replayed: true`로 다시 돌려주고 이벤트를 다시 기록하지 않음 | `checkin.ts` | REQ-10 AC-3 |
| saved_within_30d | 해제되지 않은 Save가 있고 `occurredAt − 30일 ≤ savedAt ≤ occurredAt` | `src/domain/visit.ts` | REQ-07 AC-2 |
| 메모 | 1줄, 40자 이하(코드포인트 기준), 줄바꿈 제거. 메모 없이도 체크인 완료 | `src/domain/visit.ts` `normalizeMemo` | REQ-12 AC-1·AC-2 |
| 미인증 집계 제외 | 친구·공개에 보이는 모든 수치·목록(지역 목록·카드 친구 표시·장소 상세 친구 기록·초기 기록자·친구 지도·`/m/[handle]`)은 `PlaceStat.visitCount`·`lastVisitedAt`만 쓴다. 미인증 건수(`unverifiedCount`)는 `/api/me/records` 본인 응답 밖으로 나가지 않는다 | 각 서비스 | REQ-04 AC-2, REQ-05, REQ-14, D-15-a |
| 친구에게 보이는가 | 맞팔(Friendship 존재) **그리고** 주인의 `visibility ∈ {friends, link}` | `src/domain/privacy.ts` `visibleToFriend` | REQ-04 AC-2·AC-8, REQ-06 AC-3, REQ-14 AC-2 |
| 웹 링크로 열리는가 | 주인의 `visibility = link` | `privacy.ts` `openableByLink` | REQ-05 AC-4, EX-10 |
| 나만 보기 숨김 | 숨긴 사실을 드러내지 않는다: 목록·상세에서는 행을 빼고, 친구 지도는 빈 목록과 같은 응답 | `privacy.ts` + 각 서비스 | REQ-06 AC-6, REQ-14 AC-3 |
| 지역 목록 | 대상 = 나와 맞팔이고 친구에게 보이는 사용자의 `PlaceStat(visitCount ≥ 2)` 중 `place.area = 선택 상권`. 나 자신 제외 | `src/server/services/area-list.ts` | REQ-04 AC-2 |
| 지역 목록 정렬 | 친구 visitCount 합계 내림차순 → 친구 lastVisitedAt 최댓값 내림차순 → placeId 오름차순(결정적 순서용) | `src/domain/order.ts` `orderFriendPlaces` | REQ-04 AC-3, D-05 |
| 카드 친구 표시 | 장소마다 친구를 visitCount 내림차순 → lastVisitedAt 내림차순으로 "이름 N회" | `order.ts` | REQ-04 AC-5 |
| 콜드 스타트 | 해당 상권 친구 목록이 0곳이면 `isSeeder && seederConsentAt != null && visibility != private`인 사용자의 그 상권 내 맛집을 (visitCount ↓, lastVisitedAt ↓) 순 최대 5행 | `src/server/services/seeders.ts` | REQ-04 AC-7, EX-08, D-13 |
| 친구 지도 정렬 | visitCount 내림차순 → lastVisitedAt 내림차순 → placeId | `order.ts` `orderFriendMap` | REQ-14 AC-4 |
| 장소 상세 친구 기록 | 그 장소 visitCount ≥ 2이고 친구에게 보이는 맞팔 친구만 | `src/server/services/place-detail.ts` | REQ-04 AC-8 |
| 내 기록 묶음 | `visitCount ≥ 2` 내 맛집 / `= 1` 한 번 다녀온 곳 / `= 0`(pick) 또는 해제 안 된 Save만 있는 장소, 또는 미인증 Visit만 있는 장소 → 방문 0회인 곳(origin `unverified` > `picked` > `saved`). 장소당 1행, 행마다 `unverifiedCount`(Visit에서 셈) | `src/server/services/records.ts` | REQ-02 AC-4, REQ-07, REQ-08 AC-2 |
| 가본 곳 고르기 | 담기는 `PlaceStat(visitCount 0, pickedAt)` upsert. 이미 PlaceStat이 있거나 미인증 Visit이 있는 장소는 건너뛰고 세지 않음. Visit을 만들지 않음 | `src/server/services/picks.ts` | REQ-08 AC-2·AC-4 |
| 신고 라벨 | `Report` 고유 신고자 수 ≥ 3이면 `needsCheck: true` | `src/domain/report.ts` | REQ-10 AC-5, EX-07, D-14 |
| 영수증 삭제 | `expiresAt = 서버 업로드 시각 + 30일`(D-15-b). 만료 파일 삭제 후 `filePath = null`, `deletedAt` 기록 | `scripts/purge-receipts.ts`, 업로드 시 지연 삭제 | REQ-06 AC-5, D-04 |
| 연락처 매칭 제한 | 사용자별 최근 60분 10회, KST 하루 누적 해시 1,000개(보낸 배열 길이). 넘으면 429 `RATE_LIMITED`, 매칭하지 않음. 화면은 토스트 "잠시 후 다시 시도해 주세요" + 초대 링크 버튼 | `src/server/services/contacts.ts` | REQ-03 AC-3, O-M2-1 |
| 가입 경로 귀속 | `dg_ref`는 미들웨어가 기록. invite 값이면 이후 `/m/{handle}`(share) 진입으로 덮지 않는다. share는 share로, invite는 새 invite로만 덮는다 | `src/middleware.ts` | REQ-03 AC-1, REQ-05 AC-3, O-M2-2 |
| 표시 형식 | `"{N}회 방문 · 최근 MM.DD"`(KST), 친구 행 `"{이름} {N}회 · 최근 MM.DD"` | `src/domain/format.ts` | REQ-02 AC-4, REQ-05 AC-1 |

### 3.3 체크인 처리 순서 (`POST /api/checkins`, 하나의 DB 트랜잭션)

1. 입력 검증(EX-09: placeId 없음 → `PLACE_REQUIRED`).
2. 멱등 키 조회 → 있으면 이전 결과 반환(`replayed: true`).
3. 인증 방법 검증(3.2 '인증 방법'). `occurredAt` = 서버 수신 시각, 요청 `capturedAt`은 `clientCapturedAt`으로만.
4. method=search면 `unverified`: Visit만 쓰고 6으로(보류 판정·PlaceStat 없음, `promoted = false`). 그 밖에는 `judgeHold(occurredAt, 직전 인증 방문, 같은 기기 당일 인증 계정 순서)`.
5. Visit 쓰기. counted면 PlaceStat upsert·증가, `promoted` 계산.
6. 이벤트: counted·unverified → `checkin_completed`(unverified는 method=search, is_promoted=false), held → `checkin_held`(TD-13).
7. 응답. 클라이언트는 `status`·`promoted`·`visitCount`로 S-03 상태(1회째·승격·N번째·보류·미인증)를 고른다.

### 3.4 S-03 상태 선택 (`src/components/checkin/CheckinResultModal.tsx`)

| 응답 | 화면 |
|---|---|
| `status: held` | "방문 기록을 확인하고 있어요" / "확인되면 횟수에 반영돼요". 횟수·날짜 숨김 |
| `status: unverified` | 승격 모달 대신 "기록했어요. 영수증이나 위치로 인증하면 내 맛집 횟수에 들어가요"(D-15-c). 횟수·날짜·'내 맛집' 표현 숨김. 메모 입력 유지 |
| `visitCount: 1` | "기록했어요" + "장소명 · 1회 방문 · 최근 MM.DD". '내 맛집' 표현 없음(REQ-02 AC-6) |
| `promoted: true` | "2번째 방문이에요!" / "내 맛집에 올라갔어요" |
| `visitCount >= 3` | "N번째 방문이에요" |
| 오프라인 반영 건 | 위 상태 앞에 "연결되어 기록했어요" |

---

## 4. 화면 ↔ 라우트

`(app)` 그룹은 로그인 필요. 로그인하지 않은 사용자는 `/welcome`으로 보낸다. 모든 page 파일 첫 줄에 화면 ID 주석(`// S-01`)을 적는다.

| 화면 ID | URL | 인증 | 파일 | 호출 API | 발생 이벤트 |
|---|---|---|---|---|---|
| S-01 홈 | `/?area=seongsu` (기본: 마지막으로 본 상권, 첫 진입 성수. localStorage) | 필요 | `src/app/(app)/page.tsx` | `GET /api/areas/{area}/friend-places`, `POST /api/saves`, `DELETE /api/saves/{placeId}` | `session_started`(app), `area_list_opened`, `list_viewed`(area), `place_saved`(friend_list, 서버) |
| S-02 체크인 시트 | URL 없음(하단 CTA가 여는 시트) | 필요 | `src/components/checkin/CheckinSheet.tsx` | `POST /api/places/nearby`, `POST /api/receipts`, `GET /api/places/search`, `POST /api/checkins` | `checkin_started`, `checkin_completed`·`checkin_held`(서버) |
| S-03 완료·승격 모달 | URL 없음 | 필요 | `src/components/checkin/CheckinResultModal.tsx`, `MemoInput.tsx` | `PATCH /api/visits/{visitId}/memo` | 없음(직전 응답 사용) |
| S-04 장소 상세 | `/places/{placeId}` | 필요 | `src/app/(app)/places/[placeId]/page.tsx` | `GET /api/places/{placeId}`, `POST /api/saves`, `DELETE /api/saves/{placeId}`, `POST /api/places/{placeId}/reports` | `place_saved`(place_detail, 서버), `external_map_opened`, `checkin_started`(place_detail) |
| S-05 기록 탭 | `/records`, `/records?tab=collections` | 필요 | `src/app/(app)/records/page.tsx` | `GET /api/me/records`, `GET /api/collections`, `POST /api/collections` | `list_viewed`(my_record / collection) |
| S-05 컬렉션 상세 | `/records/collections/{collectionId}` | 필요 | `src/app/(app)/records/collections/[collectionId]/page.tsx` | `GET /api/collections/{id}`, `POST/DELETE .../items` | `list_viewed`(collection) |
| S-06 친구 | `/friends` | 필요 | `src/app/(app)/friends/page.tsx` | `GET /api/friends`, `GET /api/invites/me`, `POST /api/contacts/match`, `POST /api/friend-requests`, `POST /api/friend-requests/{id}/accept` | `friend_connected`(contacts/request, 서버), `checkin_started`(friend) |
| S-06 6-b 친구의 내 맛집 | `/friends/{userId}` | 필요 | `src/app/(app)/friends/[userId]/page.tsx` | `GET /api/friends/{userId}/places` | `list_viewed`(friend_map) |
| S-07 비회원 웹 랜딩 | `/m/{handle}?utm_source=share&utm_medium=link&utm_campaign={code}&ref={handle}` | 불필요 | `src/app/m/[handle]/page.tsx`(SSR) | 서버 컴포넌트가 `getPublicMap()` 직접 호출(TD-18) | `share_link_opened`(서버), `session_started`(web, 회원만) |
| S-08 공개 범위 | `/me/visibility` (MY 탭 `/me`에서 진입) | 필요 | `src/app/(app)/me/visibility/page.tsx`, `src/app/(app)/me/page.tsx` | `GET /api/me`, `PATCH /api/me/visibility`, `POST /api/share-links` | 없음 |
| S-09 가본 곳 고르기 | `/pick`(빈 화면), `/pick?step=choose&area=seongsu` | 필요 | `src/app/(app)/pick/page.tsx` | `GET /api/seeder-places`, `GET /api/seed-places?area=`, `POST /api/picks` | `places_imported`(서버) |
| S-10 온보딩 소개 | `/welcome` | 불필요 | `src/app/welcome/page.tsx` | 없음(시작하기 → `/login`) | 없음 |
| S-10 가입 후 맞팔 제안 | `/onboarding` | 필요 | `src/app/(app)/onboarding/page.tsx` | `POST /api/onboarding/complete`, `POST /api/invites/{code}/accept`, `POST /api/friend-requests` | `signup_completed`(서버), `friend_connected`(invite_link, 서버) |
| 초대 링크 진입 | `/invite/{code}?utm_source=invite&utm_medium=link&utm_campaign={code}` | 불필요 | `src/app/invite/[code]/page.tsx` | `GET /api/invites/{code}` | 없음(`dg_ref` 쿠키 기록 후 `/welcome` 또는 `/onboarding`) |
| 로그인(dev) | `/login` | 불필요 | `src/app/login/page.tsx` | Auth.js `/api/auth/*` | 없음 |

하단 탭(홈·기록·친구·MY)은 `src/app/(app)/layout.tsx`에 두고 S-07·S-10·`/login`에는 없다. 공통 CTA `[ 📷 다녀왔어요 ]`는 S-01·S-05·S-06·S-04에 고정하고 `entry_point`를 각각 `home`·`record`·`friend`·`place_detail`로 넘긴다.

**MY 탭(`/me`)**: WF에 따로 그린 화면이 없어 `공개 범위` 진입 행과 `로그아웃`만 둔다. 다른 요소를 추가하지 않는다.

---

## 5. 모듈 목록 (구현 단계 작업 단위)

### 5.1 순서와 의존

```
M0 기반 ──┬─> M1 체크인·집계·예외 가드 ──┬─> M3 홈·장소 상세·저장·딥링크 ──┬─> M4 기록·컬렉션·가본 곳 고르기 ──┐
          └─> M2 친구 연결·가입 ─────────┘                                └─> M5 공개 범위·공유·친구 지도 ──┴─> M6 통합 스모크·계측 검증
```

- 기본 진행 순서: M0 → M1 → M2 → M3 → M4 → M5 → M6.
- 병렬 가능: M0 이후 M1과 M2는 서로 의존이 없다. M3 이후 M4와 M5도 서로 의존이 없다.
- 담당 표기: BE = backend-dev(스키마·서비스·라우트·서버 이벤트·도메인 테스트), FE = frontend-dev(화면·클라이언트 이벤트·딥링크·오프라인 큐). QA = qa-inspector가 모듈마다 검사.
- 모듈 완료 공통 조건: `npm run typecheck && npm run lint && npm test` 통과, `python3 .claude/skills/spec-traceability-audit/scripts/forbidden_scan.py web/src web/prisma` 위반 0건.

### 5.2 모듈 표

| 모듈 | 포함 REQ | 담당 | 산출 파일 | 완료 조건(테스트 이름) | 의존 |
|---|---|---|---|---|---|
| **M0 기반** | REQ-06 AC-2(기본값 열), 계측 기반(이벤트 사전 12종 타입) | BE + FE | `web/package.json`, `tsconfig.json`(strict), `next.config.ts`, `tailwind.config.ts`, `vitest.config.ts`, `.env.example`, `prisma/schema.prisma`(2.1 전체), `prisma/seed.ts`, `prisma/seed-data/{places,users,visits}.json`, `fixtures/receipts/*`, `src/auth.ts`(Auth.js + dev Credentials), `src/middleware.ts`(`dg_anon`·`dg_device` 쿠키, 인증 가드), `src/app/login/page.tsx`, `src/app/(app)/layout.tsx`(하단 탭·CTA 자리), `src/app/(app)/me/page.tsx`(골격), `src/server/db.ts`, `src/lib/api.ts`(`ok`/`fail` 응답 도우미, `withAuth`), `src/types/api.ts`(계약 문서의 모든 타입), `src/domain/constants.ts`, `src/domain/format.ts`, `src/domain/time.ts`, `src/lib/track.ts`(서버 `track`), `src/lib/track-client.ts`, `src/lib/session.ts`, `src/app/api/events/route.ts`, `src/server/adapters/{place-provider,receipt-verifier,file-storage}.ts`(인터페이스 + 시드/스텁 구현) | `npm run build`·`npm run db:reset` 성공 / `test('M0: 시드에 성수·연남·을지로 장소 각 10곳과 상권 밖 장소가 있다')` / `test('REQ-06 AC-2: 신규 사용자 visibility 기본값은 friends')` / `test('REQ-02 AC-4: formatVisitLine은 "N회 방문 · 최근 MM.DD"(KST)')` / `test('계측: POST /api/events는 클라이언트 이벤트 5종만 받고 나머지는 EVENT_NOT_ALLOWED')` / `test('계측: EventProps 키가 PRD 이벤트 사전 12종 속성과 같다')` / `test('M0: dev 로그인으로 seed 사용자 me 세션을 얻는다')` | - |
| **M1 체크인·재방문 집계·예외 가드** | REQ-01, REQ-02(AC-1·2·3·6), REQ-06(AC-1·4·5), REQ-10(AC-1~4), REQ-12 | BE: 도메인·서비스·라우트 / FE: S-02·S-03·오프라인 큐·카메라 | `src/domain/visit.ts`, `src/domain/geo.ts`, `src/server/location-proof.ts`, `src/server/services/{checkin,places,receipts}.ts`, `src/app/api/places/nearby/route.ts`, `src/app/api/places/search/route.ts`, `src/app/api/receipts/route.ts`, `src/app/api/checkins/route.ts`, `src/app/api/visits/[visitId]/memo/route.ts`, `src/components/checkin/{CheckinSheet,CheckinResultModal,MemoInput,ReceiptCamera}.tsx`, `src/components/CheckinCta.tsx`, `src/lib/offline-queue.ts`, `src/lib/camera.ts`, `scripts/purge-receipts.ts` | `REQ-01 AC-4: placeId 없으면 PLACE_REQUIRED, Visit 미생성` / `REQ-01 AC-5: 150m 이내 장소만 후보, 151m는 제외` / `REQ-01 AC-6: method receipt·location·search 각각 checkin_completed 1회` / `REQ-01 AC-3: search는 본인 unreadable 영수증 없으면 SEARCH_NOT_ALLOWED` / `REQ-02 AC-1: 같은 장소 재체크인은 visitCount+1, PlaceStat 행 1개 유지` / `REQ-02 AC-2: 2회째만 promoted true, 3회째 false` / `REQ-02 AC-3: held 체크인은 visitCount·lastVisitedAt 불변` / `REQ-02 AC-6: 1회째 응답 visitCount 1, promoted false` / `REQ-10 AC-4: 같은 사용자·장소 4시간 이내(정각 포함) held same_user_within_4h, 4시간 1초 뒤 counted` / `REQ-10 AC-4: 같은 기기 같은 날 3번째 계정부터 held device_multi_account, 앞선 2계정 소급 없음` / `REQ-10 AC-4: held면 checkin_held만 기록되고 checkin_completed 없음` / `REQ-10 AC-3: 같은 clientCheckinId 재전송은 replayed, 방문·이벤트 중복 없음` / `REQ-10 AC-2: 이미 기록한 장소 재체크인이 막히지 않는다` / `REQ-06 AC-5: Visit·Event·로그에 위도·경도 값이 남지 않는다` / `REQ-06 AC-5: 만료 영수증 파일 삭제 후 filePath null` / `REQ-07 AC-2: 저장 후 30일 안 체크인은 saved_within_30d true` / `REQ-12 AC-2: 41자 메모는 MEMO_TOO_LONG` / D-15: `REQ-02 D-15-a: search 체크인은 unverified, PlaceStat 불변` / `REQ-02 D-15-a: 인식 실패 영수증 2장 + 같은 장소 search 2회는 promoted false(QA M1 D-1 S2·S3)` / `REQ-02 D-15-a: unverified면 checkin_completed(method=search, is_promoted=false) 1회, checkin_held 없음` / `REQ-10 D-15-b: occurredAt은 서버 수신 시각, capturedAt을 50시간 전으로 보내도 clientCapturedAt에만 저장` / `REQ-10 D-15-b: 오프라인 재전송 체크인도 occurredAt = 서버 수신 시각` / `REQ-10 AC-4: unverified 방문은 4시간 직전 방문·기기 계정 수에서 빠진다(search 직후 location은 counted)` / `REQ-06 AC-5: 영수증 expiresAt = 서버 업로드 시각 + 30일` / FE: `REQ-01 AC-2: 위치 경로 3탭에 저장(컴포넌트 테스트, tap_count 3)` / `REQ-10 AC-1: 위치 거부 시 촬영 화면과 EX-01 문구` / `REQ-10 AC-3: 오프라인 저장 후 온라인 복구 시 큐 비움` / `D-15-c: status unverified 응답이면 승격 모달 대신 D-15-c 안내, 횟수 숨김` | M0 |
| **M2 친구 연결·가입** | REQ-03(AC-1~7), REQ-05 AC-3(가입 ref) | BE: 친구·초대·온보딩 서비스 / FE: S-06(6-b 제외)·S-10·초대 진입 | `src/server/services/{friends,invites,onboarding,contacts}.ts`, `src/app/api/friends/route.ts`, `src/app/api/friend-requests/route.ts`, `src/app/api/friend-requests/[requestId]/accept/route.ts`, `src/app/api/invites/me/route.ts`, `src/app/api/invites/[code]/route.ts`, `src/app/api/invites/[code]/accept/route.ts`, `src/app/api/contacts/match/route.ts`, `src/app/api/onboarding/complete/route.ts`, `src/app/(app)/friends/page.tsx`, `src/app/welcome/page.tsx`, `src/app/(app)/onboarding/page.tsx`, `src/app/invite/[code]/page.tsx`, `src/lib/contacts.ts`(Contact Picker + 해시) | `REQ-03 AC-1: 초대 코드 accept 1회로 Friendship 생성, 초대자 추가 수락 없음` / `REQ-03 AC-5: invite accept 시 friend_connected(channel=invite_link) 1회, 재호출 시 추가 기록 없음` / `REQ-03 AC-2: 연락처 요청은 pending 동안 친구 목록에 없고 friend_connected 미기록` / `REQ-03 AC-5: 요청 수락 시 friend_connected(channel=contacts) 1회` / `REQ-03 AC-7: 공유 링크 경유 요청은 channel=request, 주인 수락 전 미성립` / `REQ-03 AC-4: GET /api/friends 응답에 친구 수 필드가 없다` / `REQ-03 AC-3: 해시 일치 사용자만 후보, 나 자신·이미 친구는 상태 표시` / `REQ-03 AC-3 O-M2-1: 60분 11번째 요청·하루 해시 1,000개 초과는 429 RATE_LIMITED, 매칭 없음` / `REQ-05 AC-3 O-M2-2: invite dg_ref는 이후 share 진입으로 덮이지 않는다` / `REQ-03 AC-6: 아이디 검색 API가 없다(라우트 목록 검사)` / `REQ-05 AC-3: dg_ref=share로 가입 완료 시 signup_completed ref=share 1회` / `M2: onboarding/complete 재호출 시 signup_completed 중복 없음` / FE: `REQ-03 EX-12: 연락처 미지원·거부 시 후보 영역 숨김과 초대 링크 안내` | M0 |
| **M3 홈 지역 목록·장소 상세·저장·외부 지도·신고** | REQ-04(AC-1~8), REQ-06(AC-3·6: 목록·상세), REQ-07, REQ-10 AC-5 | BE: 목록·상세·저장·신고·초기 기록자 / FE: S-01·S-04·딥링크 | `src/domain/order.ts`, `src/domain/privacy.ts`, `src/domain/report.ts`, `src/server/services/{area-list,seeders,place-detail,saves,reports}.ts`, `src/app/api/areas/[area]/friend-places/route.ts`, `src/app/api/seeder-places/route.ts`, `src/app/api/places/[placeId]/route.ts`, `src/app/api/places/[placeId]/reports/route.ts`, `src/app/api/saves/route.ts`, `src/app/api/saves/[placeId]/route.ts`, `src/app/(app)/page.tsx`, `src/app/(app)/places/[placeId]/page.tsx`, `src/components/home/{AreaChips,FriendPlaceCard,SeederList}.tsx`, `src/lib/deeplink.ts` | `REQ-04 AC-2: 맞팔 친구의 visitCount>=2만, 1회·저장만·친구 아님 제외` / `REQ-04 AC-2: visibility=private 친구 장소는 지역 목록에 없음` / `REQ-04 AC-3: 친구 방문 합계 내림차순, 동률은 최근 방문일 최신순(D-05)` / `REQ-04 AC-4: initialLimit 5, 6곳 이상이면 hasMore` / `REQ-04 AC-5: 응답 항목에 친구 이름·횟수 외 수치 필드 없음` / `REQ-04 AC-7: 친구 목록 0곳이면 동의한 초기 기록자만, 미동의 제외` / `REQ-04 AC-8: 장소 상세 친구 기록은 2회 이상·나만 보기 제외, 없으면 빈 배열` / `REQ-06 AC-6: 나만 보기 친구는 상세 응답에 흔적 없음` / `REQ-07 AC-1: 저장 시 place_saved(source) 1회` / `REQ-07 AC-3: deeplink 3종 URL 형식(naver·kakao·google)` / `REQ-10 AC-5: 같은 사람 반복 신고는 1건, 서로 다른 3명이면 needsCheck` / `REQ-06 AC-4: 홈·지역 목록 코드에 위치 API 호출 없음(정적 검사)` / `REQ-04 D-15-a: 미인증 체크인은 지역 목록·장소 상세 친구 기록·초기 기록자 횟수에 들어가지 않는다` / FE: `REQ-04 AC-1: 상권 칩 탭 시 area_list_opened(area, item_count)` / `REQ-07 AC-3: 외부 지도 버튼이 external_map_opened(target_app, source=place_detail) 후 이동` | M1, M2 |
| **M4 기록 탭·컬렉션·가본 곳 고르기** | REQ-02(AC-4·5), REQ-08, REQ-09, REQ-12(메모 표시) | BE: 기록·컬렉션·고르기 / FE: S-05·S-09 | `src/server/services/{records,collections,picks}.ts`, `src/app/api/me/records/route.ts`, `src/app/api/collections/route.ts`, `src/app/api/collections/[collectionId]/route.ts`, `src/app/api/collections/[collectionId]/items/route.ts`, `src/app/api/collections/[collectionId]/items/[placeId]/route.ts`, `src/app/api/seed-places/route.ts`, `src/app/api/picks/route.ts`, `src/app/(app)/records/page.tsx`, `src/app/(app)/records/collections/[collectionId]/page.tsx`, `src/app/(app)/pick/page.tsx`, `src/components/records/*` | `REQ-02 AC-4: 내 기록은 장소당 1행, 방문 건별 나열 없음` / `REQ-02 AC-5: visitCount 1 장소는 oncePlaces에만` / `REQ-08 AC-2: 담은 장소는 visitCount 0, Visit 미생성` / `REQ-08 AC-3: 담은 장소는 지역 목록·친구 지도·공개 지도에 없음` / `REQ-08 AC-4: 담은 장소 첫 체크인 시 visitCount 1` / `REQ-08 AC-5: 담기 완료 시 places_imported(source=seed_pick, imported_count)` / `REQ-09 AC-1: 컬렉션 만들기·넣기·빼기, 항목도 N회 방문 형식` / `REQ-09 AC-2: 컬렉션 없이도 승격 동작` / `REQ-09 AC-3: 다른 사용자 컬렉션 조회는 404` / `REQ-12 AC-1: 메모 없는 기록 행은 memo null` / `REQ-02 D-15-a: 미인증 기록만 있는 장소는 zeroPlaces(origin unverified, unverifiedCount N), 인증 1회 + 미인증 1회는 oncePlaces` / `REQ-08 AC-2: 미인증 Visit이 있는 장소는 담기에서 건너뛴다` | M1, M3(초기 기록자 서비스) |
| **M5 공개 범위·공유 링크·비회원 랜딩·친구의 내 맛집 지도** | REQ-05(AC-1·2·4·5), REQ-06(AC-2·3·6), REQ-14 | BE: 공개 범위·공유 링크·공개 지도·친구 지도 / FE: S-07·S-08·6-b | `src/server/services/{visibility,share-links,public-map,friend-map}.ts`, `src/app/api/me/route.ts`, `src/app/api/me/visibility/route.ts`, `src/app/api/share-links/route.ts`, `src/app/api/friends/[userId]/places/route.ts`, `src/app/m/[handle]/page.tsx`, `src/app/(app)/me/visibility/page.tsx`, `src/app/(app)/friends/[userId]/page.tsx` | `REQ-05 AC-1: 링크 공개 사용자의 /m/{handle}은 로그인 없이 visitCount>=2 목록` / `REQ-05 AC-2: 열람 시 share_link_opened에 utm_source·utm_medium·utm_campaign 그대로` / `REQ-05 AC-4: friends·private 사용자의 링크는 EX-10 상태, 목록 없음` / `REQ-05 AC-5: 파일 내보내기 라우트 없음` / `REQ-06 AC-3: visibility 3값만 허용, 그 외 INVALID_VISIBILITY` / `REQ-06 AC-3: 나만 보기로 바꾸면 지역 목록·상세·친구 지도·링크 모두에서 빠짐` / `REQ-06 AC-6: 나만 보기 친구의 지도 응답 = 기록 없는 친구 응답` / `REQ-14 AC-2: 맞팔 아닌 사용자 지도는 NOT_FRIEND` / `REQ-14 AC-1: 상권 구분 없이 visitCount>=2만, 0·1회 제외` / `REQ-14 AC-4: 방문 횟수 내림차순, 동률 최근 방문일순` / `REQ-05 AC-2: share-links는 link 공개가 아니면 VISIBILITY_NOT_LINK` / `REQ-14 D-15-a: 친구 지도·/m/[handle]의 visitCount에 미인증 방문이 없고 unverifiedCount 필드도 없다` / FE: `REQ-14 AC-5: 6-b 열람 시 list_viewed(friend_map)` | M2, M3 |
| **M6 통합 스모크·계측 정합·운영 스크립트** | Must 전체(REQ-01~06, REQ-10) 흐름, 이벤트 12종 | QA 주도, BE·FE 수정 | `tests/e2e/{checkin-promotion,invite-friend-area,share-link-signup}.spec.ts`, `tests/contract/event-dictionary.test.ts`, `scripts/release-held-visit.ts`(운영자용 보류 해제), `web/README.md`(실행·시드·dev 로그인·잡) | `E2E REQ-01·REQ-02: dev 로그인 → 위치 체크인 2회(4시간 간격 시드) → 승격 모달` / `E2E REQ-03·REQ-04: 초대 링크 가입 → 맞팔하기 → 성수 목록에 초대자 내 맛집` / `E2E REQ-05·REQ-06: 링크 공개 → 비회원 열람 → 가입 → signup_completed ref=share` / `계측: 12종 이벤트가 각각 1개 이상 기록되고 속성 키가 사전과 같다` / `REQ-10: release-held-visit 실행 시 visitCount 반영` / `req_trace.py --targets web` Must 누락 0·이벤트 누락 0 / `forbidden_scan.py web` 위반 0 | M0~M5 |

### 5.3 모듈별 REQ 커버리지 확인

| REQ | MoSCoW | 모듈 |
|---|---|---|
| REQ-01 | Must | M1 |
| REQ-02 | Must | M1(집계·승격), M4(기록 화면 묶음) |
| REQ-03 | Must | M2 |
| REQ-04 | Must | M3 |
| REQ-05 | Must | M5(링크·랜딩), M2(가입 ref=share) |
| REQ-06 | Must | M0(기본값), M1(위치·영수증), M3(목록·상세 필터), M5(설정·링크·친구 지도) |
| REQ-07 | Should | M3(저장·딥링크), M1(saved_within_30d) |
| REQ-08 | Should | M4 |
| REQ-09 | Should | M4 |
| REQ-10 | Must | M1(AC-1~4), M3(AC-5), M6(보류 해제 스크립트) |
| REQ-11 | Could | 범위 밖(Phase 2). 모델·API 없음 |
| REQ-12 | Could | M1(입력·저장), M4(표시). 일정이 밀리면 S-03 버튼만 숨긴다(WF S-03 비고) |
| REQ-13 | Could | 범위 밖(Phase 2). 태그 모델 없음 |
| REQ-14 | Should | M5 |

---

## 6. 외부 연동 어댑터

| 어댑터 | 인터페이스(`src/server/adapters/`) | MVP 구현(키 불필요) | 교체 대상 |
|---|---|---|---|
| `PlaceProvider` | `nearby(lat, lng, radiusM, limit)`, `search(q, limit)`, `getById(id)`, `listPickable(area)` | `SeedPlaceProvider`: DB `Place`(시드) 조회. 거리 계산은 `src/domain/geo.ts` | 카카오 로컬 API(`KakaoPlaceProvider`, `KAKAO_REST_KEY` 있을 때). 외부 장소는 `provider=kakao`로 Place에 캐시 |
| `ReceiptVerifier` | `verify(file: Buffer, meta) → { status: 'recognized', placeId } \| { status: 'unreadable' }` | `StubReceiptVerifier`: 업로드 파일 이름이 `{placeId}.jpg`이면 그 장소로 인식, 아니면 `unreadable`. 환경변수 `RECEIPT_STUB_MODE=filename\|always_fail\|always_first_pickable`로 QA가 경로를 고른다 | OCR API(사업자명·주소 → PlaceProvider 검색 매칭) |
| `FileStorage` | `put(key, buf)`, `delete(key)` | `LocalFileStorage`: `web/storage/receipts/`(`.gitignore`) | S3 호환 스토리지 + 수명 주기 규칙 30일 |
| 인증 공급자 | Auth.js provider | `dev` Credentials: `/login`에서 시드 사용자 고르기 또는 '새 사용자로 시작'. `AUTH_DEV_LOGIN=true`이거나 `NODE_ENV !== 'production'`일 때만 등록 | 카카오 로그인(Q-04) |
| 연락처 | `src/lib/contacts.ts` `pickContacts() → string[](E.164)` | Contact Picker API(지원 브라우저). 번호를 E.164로 정규화 후 `SHA-256(CONTACT_HASH_SALT + 번호)`로 해시해 보낸다. 미지원·거부는 EX-12 화면 | 네이티브 래퍼 또는 다른 수단(Q-01) |
| 외부 지도 | `src/lib/deeplink.ts` `buildExternalMapUrl(target, place)` | 아래 URL. 화면에서 URL을 직접 만들지 않는다 | - |

### 6.1 외부 지도 URL (D-08: 네이버 지도·카카오맵·구글 지도)

| target_app | URL | 확인 결과(2026-11-22) |
|---|---|---|
| `naver` | `https://map.naver.com/p/search/{encodeURIComponent(장소명 + ' ' + 상권 라벨)}` | HTTP 200 응답 확인. 네이버가 이 경로를 공식 문서로 공개하지 않아 검색 결과가 실제로 그 장소를 띄우는지는 브라우저로 확인하지 못했다 → Q-06 |
| `kakao` | 좌표 있음: `https://map.kakao.com/link/map/{encodeURIComponent(장소명)},{lat},{lng}` / 없음: `https://map.kakao.com/link/search/{encodeURIComponent(장소명)}` | 카카오맵 공식 가이드(apis.map.kakao.com/web/guide, URL 링크 절)에 두 형식이 그대로 있다. `/link/search/`는 302로 `map.kakao.com/?q=`로 이동 확인 |
| `google` | `https://www.google.com/maps/search/?api=1&query={encodeURIComponent(장소명 + ' ' + 상권 라벨)}` | Google Maps URLs 공식 문서의 search 형식(`api=1`, `query` 필수) 확인 |

- 상권 밖(`outside`) 장소는 상권 라벨 대신 `address`의 구 이름을 붙인다(없으면 장소명만).
- 링크는 `target="_blank" rel="noopener"`로 열고, 이동 직전 `external_map_opened`를 `navigator.sendBeacon`으로 보낸다(페이지 이탈로 이벤트가 빠지지 않게).
- 스킬 참고 문서 `references/deeplinks.md`에는 구글 지도가 없다. 구현은 이 표를 따른다(스킬 문서 갱신은 리더 판단).

---

## 7. 계측 설계

- 진입점: 서버 `track(name, props, ctx)`(`src/lib/track.ts`), 클라이언트 `trackClient(name, props)`(`src/lib/track-client.ts` → `POST /api/events`). 두 함수의 타입은 `src/types/api.ts`의 `EventPropsMap` 하나에서 나온다.
- 속성 이름은 PRD 3절 이벤트 사전과 글자까지 같다(snake_case). 사전에 없는 속성을 넣지 않는다.
- `session_id`: `src/lib/session.ts`가 sessionStorage에 만들고 30분 무활동이면 새로 만든다. 새로 만들 때 `session_started`를 보낸다. 서버 기록 이벤트(`place_saved`)는 요청 헤더 `X-Dasigam-Session`으로 받는다.
- 전체 이벤트 ↔ 발생 지점 ↔ API 대응은 `api_contract.md` 4절에 있다.

| 이벤트 | 기록 주체 | 발생 지점 |
|---|---|---|
| `session_started` | 클라이언트 | `(app)` 레이아웃 진입(platform=app), `/m/[handle]` 회원 열람(platform=web) |
| `signup_completed` | 서버 | `POST /api/onboarding/complete` |
| `checkin_started` | 클라이언트 | S-02 시트 열림 |
| `checkin_completed` | 서버 | `POST /api/checkins`(counted·unverified) |
| `checkin_held` | 서버 | `POST /api/checkins`(held) |
| `list_viewed` | 클라이언트 | S-01(area), S-05(my_record·collection), 6-b(friend_map) |
| `area_list_opened` | 클라이언트 | S-01 상권 목록이 열릴 때(칩 탭, 첫 진입 기본 상권 포함 — Q-08) |
| `place_saved` | 서버 | `POST /api/saves` |
| `external_map_opened` | 클라이언트 | S-04 외부 지도 버튼 |
| `friend_connected` | 서버 | `POST /api/invites/{code}/accept`, `POST /api/friend-requests/{id}/accept` |
| `share_link_opened` | 서버 | `/m/[handle]` SSR |
| `places_imported` | 서버 | `POST /api/picks` |

---

## 8. 열린 질문

**구현 착수를 막는 항목: 없음.** 아래는 모두 기본값을 정해 두고 진행할 수 있다. 다만 Q-01은 M2의 REQ-03 AC-3 인수 판정 전에 결정이 필요하다.

| ID | 구분 | 질문 | 설계 기본값(결정 전까지) | 대안 | 영향 모듈 |
|---|---|---|---|---|---|
| Q-01 | **[결정 필요] M2 인수 판정 전** | 연락처 친구 후보(REQ-03 AC-3, Must)를 웹에서 어떻게 제공할까? ① 웹 Contact Picker API는 iOS Safari에서 지원되지 않는다. ② 다시감 사용자의 전화번호를 받는 화면이 WF에 없어 매칭할 상대 번호가 없다 | Contact Picker 지원 브라우저에서만 후보를 보이고, 미지원은 EX-12 화면(초대 링크 안내). 사용자 전화번호는 소셜 로그인 프로필에서 받는다고 가정하고 시드에 해시를 넣는다 | (a) 기본값대로 가고 iOS는 EX-12로 처리(인수 기준 문구 유지, 지원 범위 명시) (b) 네이티브 래퍼(Capacitor 등)로 연락처 접근 (c) 온보딩에 전화번호 입력 추가(WF·PRD 변경 필요) | M2 |
| Q-02 | [결정 필요] 비차단 | 보류된 체크인을 누가 어떻게 "확인"해 횟수에 반영할까? S-03 문구가 "확인되면 횟수에 반영돼요"라고 약속한다 | 운영자 스크립트 `scripts/release-held-visit.ts {visitId}`로 수동 해제(M6). 자동 해제 없음 | 일정 기간 후 자동 반영 / 관리자 화면(Phase 3) | M6 |
| Q-03 | [결정 필요] 비차단 | MVP는 모바일 웹(필요 시 PWA)만 만든다. PRD·WF의 "앱"과 `platform(app/web)`을 어떻게 나눌까? | TD-17: `(app)` 화면 = app, `/m/[handle]` = web | PWA 설치(standalone) 여부로 구분 | M0, M5 |
| Q-04 | [결정 필요] 비차단 | 실제 로그인 수단(카카오·구글 등)과 키 확보 시점 | dev 로그인만 구현. Auth.js provider 추가만으로 바꿀 수 있게 `Account` 모델을 둔다 | - | M0, M2 |
| Q-05 | [결정 필요] 비차단 | 영수증 OCR 공급자와 '인식 성공' 기준(상호명 일치? 주소 일치?) | `StubReceiptVerifier`(파일 이름 기준) | 외부 OCR API | M1 |
| Q-06 | 확인 필요 | 네이버 지도 `map.naver.com/p/search/{검색어}` 형식은 공식 문서가 없다. 모바일에서 네이버 지도 앱으로 넘어가는지와 검색 결과 정확도를 실기기로 확인하지 못했다 | 표 6.1 형식 사용 | 네이버 지도 앱 스킴(`nmap://search?query=…&appname=…`) + 웹 대체 | M3 |
| Q-07 | planner 확인 | 보류 체크인에서 `checkin_completed`를 기록하지 않는 해석(TD-13)이 맞는가? | 보류는 `checkin_held`만 | 둘 다 기록하고 분석 시 제외 | M1 |
| Q-08 | planner 확인 | `area_list_opened`를 홈 첫 진입 때 기본 상권 목록이 열릴 때도 기록할까? 사전은 "칩을 눌러 열었을 때"다. 첫 진입을 빼면 K-06 시작점이 빠지는 세션이 생긴다 | 첫 진입 포함해 기록. `item_count` = 그 상권 목록 전체 장소 수(5곳 자르기 전) | 칩 탭만 기록 | M3 |
| Q-09 | 비차단 | PRD·결정 기록에 없는 기술 상수: 근처 후보 최대 5곳, 오프라인 방문 시각 보정 7일, 세션 무활동 30분, 컬렉션 이름 20자, 하루 경계 KST, 초기 기록자 최대 5행 | 3.1 표 값 | 사용자·planner가 다른 값을 주면 상수만 바꾼다 | M1, M3, M4 |
| Q-10 | 비차단 | 받은 맞팔 요청의 `[ 나중에 ]`가 서버 상태를 바꿔야 하나? | 바꾸지 않는다. 요청은 pending으로 남고 화면에서 접기만 한다 | `dismissed` 상태 추가 | M2 |
| Q-12 | ux·planner 확인 (M4 FE 전) | 미인증 기록만 있는 장소를 S-05에서 어떻게 보일까? WF v3에 상태가 없다 | '방문 0회인 곳' 묶음, `origin: unverified` 행에 "방문 0회 · 인증 전 기록 N건"(계약 v3.1). 인증 체크인이 있는 행은 기존 표기 | 별도 묶음 / 표시 안 함 | M4 |
| Q-13 | planner 확인 | 미인증도 `checkin_completed`(method=search)로 기록한다. K-01에서 미인증을 뺄지, 사전에 속성을 추가할지 PRD에 정해 달라. 설계는 속성을 추가하지 않았다 | 기록함. 분석에서 method=search로 구분 | 미인증은 미기록 / 사전 개정 | M1, M6 |
| Q-14 | **[결정 필요]** 비차단(M6 전) | D-15-b로 `occurredAt`이 서버 수신 시각이 되면서, 한 번 받은 `locationProof`(유효 7일)나 한 자리에서 여러 번 받은 proof를 4시간 넘겨 다시 보내면 매장에 다시 가지 않고 counted 2회 → 승격된다. v3에서는 occurredAt = proof 서명 시각이라 같은 proof 재전송은 4시간 규칙에 걸렸다 | 현재 구현은 막지 않는다 | (a) `Visit.evidenceAt`(proof 서명 시각·영수증 업로드 시각)을 저장하고 (가)를 `occurredAt` 또는 `evidenceAt` 차이 ≤ 4시간으로 판정(권장, 계약 변경 없음) (b) proof 1회용(`Visit.proofNonce` 유니크, 409 오류 코드 추가 — 계약 변경) (c) 감수하고 Phase 3 | M1 BE |
| Q-11 | 비차단 | 이미 가입한 회원이 초대 링크를 열면? PRD는 "그 링크로 가입을 마치면"만 정한다 | 회원에게도 같은 맞팔 제안(`/onboarding?invite=`)을 보이고 1탭이면 성립(channel=invite_link) | 회원에게는 아무것도 하지 않음 | M2 |

---

## 9. 변경 이력

| 날짜 | 버전 | 내용 | 영향 모듈 |
|---|---|---|---|
| 2026-11-22 | v3 | 최초 작성 | 전체 |
| 2026-11-22 | v3.1 | D-15(정오표 '추가' D-15-a·b·c, QA M1 D-1) 반영, 계약 v3.1과 짝. TD-21·TD-22 추가. 스키마: `Visit.status`에 `unverified`, `Visit.clientCapturedAt` 추가, `Receipt.capturedAt`은 참고값, `Receipt.expiresAt` = 업로드 시각 + 30일. 규칙: method=search는 항상 unverified(보류 판정 없음, PlaceStat 불변, promoted false), `occurredAt` = 서버 수신 시각(오프라인 포함), 4시간·기기 판정은 인증 Visit끼리만, 친구·공개 수치는 `visitCount`만, 내 기록에 `unverifiedCount`·origin `unverified`, 담기는 미인증 장소 건너뜀. S-03 미인증 상태 추가. 5.2 테스트 이름 추가(M1·M3·M4·M5). Q-12·Q-13·Q-14 추가 | M1 BE/FE, M3, M4, M5 |
| 2026-11-22 | v3.2 | 계약 v3.2·v3.2.1과 짝을 맞춤. `ContactMatchLog` 모델·2.2 행, 상수 `CONTACT_MATCH_MAX`·`CONTACT_MATCH_HOURLY_REQUEST_LIMIT`·`CONTACT_MATCH_DAILY_HASH_LIMIT`, 규칙 '연락처 매칭 제한'(O-M2-1, 429 `RATE_LIMITED`, 화면 토스트 + 초대 링크 버튼)·'가입 경로 귀속'(O-M2-2), M2 테스트 이름 2개 추가 | M2 BE/FE |
