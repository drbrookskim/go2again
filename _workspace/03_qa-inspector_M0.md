# QA M0 기반 — 통과 (Minor 5건, 그중 1건은 M1에서 반드시 해소)

- 일시: 2026-11-22 21:38~21:50 (KST)
- 대상: `_workspace/03_backend-dev_M0.md`(M0-BE). 프런트엔드 M0 완료 메모는 아직 없다. 그래서 `track-client.ts`·`session.ts`·`AppShell`과 `/api/events` 사이 연결 지점은 이번에 판정하지 않는다.
- 기준: `docs/design/api_contract.md` v3, `docs/design/tech_design.md` v3 5.2절 M0, `dasigam-product-principles`(공개 범위 기본값 = 친구 공개, D-01)
- 주의: 작업 중에도 frontend가 `web/`을 계속 고치고 있다. 실서버 확인은 21:40 무렵 `web/`을 스크래치 폴더에 복사한 스냅숏으로 했다. 기계 검사는 현재 트리로 다시 돌렸다.

## 1. 기계 검사 (명령과 결과)

| 명령 (`web/`에서) | 결과 |
|---|---|
| `npm run typecheck` | exit 0 (`package.json#prisma` 지원 중단 경고만 있음) |
| `npm run lint` | exit 0 |
| `npm test` (21:38) | `Test Files 5 passed (5)`, `Tests 22 passed (22)` — 완료 메모와 같음 |
| `npm test` (21:50, FE 테스트 추가 후) | `Test Files 12 passed (12)`, `Tests 80 passed (80)` |
| `npx vitest run tests/m0 tests/api tests/contract tests/domain` (21:50) | `6 passed`, `32 passed` |
| `python3 .claude/skills/spec-traceability-audit/scripts/forbidden_scan.py web/src web/prisma` | `검사 파일 34개, 위반 0건` |
| `python3 .claude/skills/integration-qa/scripts/extract_boundaries.py web` | API 2개, 페이지 3개. 호출처가 없는 API: `/api/events`(FE M0 진행 중). 없는 페이지로 가는 링크: `/welcome`, `/onboarding`(둘 다 M2 산출물. 아래 관찰 O-1 참고) |
| `next build` (격리 사본) | 성공. 라우트: `/`, `/login`, `/me`, `/api/auth/[...nextauth]`, `/api/events`, Middleware |
| `prisma migrate deploy` + `npm run seed` (격리 사본, 새 DB) | `All migrations have been successfully applied.` / `[seed] places=33 users=9 friendships=3 visits=63` |
| `npm run db:reset` | **미검증**. Prisma가 에이전트의 `migrate reset`을 막는다(BE 메모 2절). 대신 `migrate deploy` + `seed`로 새 DB를 만드는 경로가 통과했다 |
| 스키마 대조: tech_design 2.1 ` ```prisma` 블록 ↔ `web/prisma/schema.prisma` (주석·공백 정규화 후 `diff`) | 차이 없음(exit 0) |
| 오류 코드 대조: 계약 문서 전체의 오류 코드 ↔ `src/types/api.ts` `ErrorCode` | 빠진 코드 0, 계약에 없는 코드 0 |
| 타입 이름 대조: 계약의 `타입:` 39개 ↔ `src/types/api.ts` export | 빠진 타입 0 |

**실서버 재현 방법**: `web/`에서 `node_modules`·`.next`·`*.db`를 빼고 스크래치 폴더로 `rsync`했다. `node_modules`는 심볼릭 링크로 걸었다. `DATABASE_URL=file:<절대경로>/qa.db`로 migrate·seed를 한 뒤 `next build && next start -p 3101`을 띄웠다. 상대 경로 `file:./qa.db`를 쓰면 생성된 Prisma 클라이언트가 원본 `web/prisma/` 기준으로 경로를 풀어 빈 DB를 연다. 처음 시도에서 이 문제로 생긴 빈 `web/prisma/qa.db`는 지웠다. 제품 결함이 아니라 QA 환경 문제다.

## 2. 실서버 스모크 (curl, `http://localhost:3101`)

| # | 요청 | 기대 | 결과 |
|---|---|---|---|
| 1 | 미로그인 `GET /` | `/welcome`으로 307, `dg_anon`·`dg_device` 발급 | 307 `location: /welcome`. `dg_anon=anon_…`, `dg_device=dev_…`(HttpOnly, Max-Age 31536000, SameSite=lax) — 통과 |
| 2 | 미로그인 `GET /records?tab=collections` | `/welcome?next=` | 307 `location: /welcome?next=%2Frecords%3Ftab%3Dcollections` — 통과 |
| 3 | 미로그인 `GET /m/h_abc` | 인증 가드에 걸리지 않음 | 404(페이지는 M5에서 만든다). 리디렉트는 없음 — 가드 제외 확인 |
| 4 | 미로그인 `POST /api/events` session_started | 200 | `{"data":{"accepted":true},"error":null}` — 통과(계약상 인증 선택) |
| 5 | `POST /api/events` name=`checkin_completed` | 400 EVENT_NOT_ALLOWED | `{"data":null,"error":{"code":"EVENT_NOT_ALLOWED",…}} 400` — 통과 |
| 6 | `list_viewed` props에 `lat`·`lng` 넣음 | 400, 좌표 미저장 | `400 VALIDATION_ERROR "unknown prop: lat"`. 오류 메시지에 좌표 값 없음. 서버 로그에서 `37.54`/`127.05` 검색 0건 — 통과 |
| 7 | dev 로그인 `POST /api/auth/callback/dev` userId=usr_me | 세션에 usr_me | 302 `/`. `/api/auth/session` → `{"user":{"name":"나","id":"usr_me"},…}` — 통과 |
| 8 | 로그인 상태 `GET /`, `GET /me` | 200 | 200 / 200 — 통과 |
| 9 | 로그인 상태 `checkin_started` + `user_id:"usr_hacker"` + `X-Dasigam-Session: s_qa1` | user_id는 세션 값 | Event 행 `checkin_started|usr_me|anon있음|s_qa1|{"user_id":"usr_me","entry_point":"home"}` — 통과 |
| 10 | `area_list_opened`(props.session_id=s_7f3a, 헤더 s_hdr) | sessionId는 props 값 | Event 행 `sessionId=s_7f3a`. props 키 5개가 사전과 같음 — 통과 |
| 11 | dev 로그인 newUserName=QA신규 → `GET /` | visibility=friends, `/onboarding`으로 보냄 | DB `QA신규|friends|h_ibpzf`, `onboardedAt` null. `GET /` → 307 `/onboarding` — 통과(페이지는 M2) |
| 12 | dev 로그인 userId=usr_nobody | 로그인 실패 | 302 `/login?error=CredentialsSignin`, 세션 null — 통과 |

시드 확인(SQL, 격리 DB):
- 장소: 성수·연남·을지로 각 10곳(pickable 10), outside 3곳
- 맞팔: me–민수(invite_link), me–지은(contacts), me–유나(invite_link)
- 받은 요청: 하나→me pending(contacts)
- 초기 기록자: 서연·도현은 동의함, 준호는 동의 안 함
- phoneHash: 민수·하나·도윤
- 친구 내 맛집: 성수 민수 5·지은 4(합쳐서 7곳), 연남 민수 1·지은 1, 을지로 0
- 집계: PlaceStat ↔ counted Visit 불일치 0건
- 영수증 픽스처: `pl_sn_01`·`pl_yn_01`·`pl_ej_01`·`unreadable.jpg`

tech_design 2.4 시드 표와 맞는다.

## 3. 연결 지점 대조표 (M0-BE 범위)

| 검증 대상 | 생산자 | 소비자 | 결과 |
|---|---|---|---|
| 응답 형식 C-1 | `src/lib/api.ts:18-24` `ok`/`fail` | 테스트·curl | `{data, error}` 형식 일치. 500 응답은 WF 0-4 문구 |
| 인증 C-2 | `src/lib/api.ts:85-92` `withAuth` | (M1부터 쓰는 라우트) | 401 UNAUTHENTICATED 경로 있음. M0에는 인증 필수 API가 없어 실사용은 M1에서 확인 |
| 헤더·쿠키 C-4 | `src/middleware.ts:17-50`(발급 + 같은 요청 헤더에 넣기), `src/lib/api.ts:33-46` | `/api/events` | 실서버 #1·#9로 확인 |
| 공용 타입 | `src/types/api.ts` | route(`events/route.ts:5`), 도메인(`constants.ts:3`) | 계약 타입 39개, 오류 코드 전부 있음 |
| 이벤트 사전 | `src/domain/constants.ts:99-122` `EVENT_DICTIONARY` | `track.ts:14-19`, `events.ts:29-40` | `tests/contract/event-props.test.ts`가 PRD_v3.md 표를 직접 읽어 12종을 대조하고 통과 |
| DB→API | `prisma/schema.prisma` | — | 설계 2.1과 같다. Visit에 좌표 열 없음, `User.visibility @default("friends")` |
| 라우팅 | `src/lib/app-paths.ts:2` | `middleware.ts:22` | (app) 접두사 6개 + `/`. `/m`, `/invite`, `/welcome`, `/login`, `/api`는 가드 밖(테스트와 실서버 #3) |
| 클라이언트 계측 ↔ `/api/events` | `src/lib/track-client.ts`(FE) | `src/app/api/events/route.ts` | **대기**: FE M0 완료 후 검사 |

## 4. 인수 기준 (tech_design 5.2 M0 완료 조건)

| 완료 조건 | 결과 | 근거 |
|---|---|---|
| `npm run build` 성공 | 통과 | 격리 사본 `next build` 성공 |
| `npm run db:reset` 성공 | 미검증 | 에이전트 실행 차단. 같은 역할을 하는 `migrate deploy` + `seed`는 통과 |
| M0: 시드에 성수·연남·을지로 장소 각 10곳과 상권 밖 장소 | 통과 | `tests/m0/seed.test.ts:12`, SQL `group by area` |
| REQ-06 AC-2: 신규 사용자 visibility 기본값 friends | 통과 | `tests/m0/auth.test.ts:31`, 실서버 #11 DB 행 |
| REQ-02 AC-4: formatVisitLine "N회 방문 · 최근 MM.DD"(KST) | 통과 | `tests/domain/format.test.ts:6`, `src/domain/format.ts:5-8` |
| 계측: /api/events는 5종만, 나머지는 EVENT_NOT_ALLOWED | 통과 | `tests/api/events.test.ts:36`, 실서버 #4·#5 |
| 계측: EventProps 키 = PRD 사전 12종 | 통과 | `tests/contract/event-props.test.ts:63`(PRD 파싱, 12종 길이 단언 포함) |
| M0: dev 로그인으로 seed 사용자 me 세션 | 통과 | `tests/m0/auth.test.ts:13`, 실서버 #7 |
| forbidden_scan 위반 0 | 통과 | 34파일 0건 |
| (원칙) 원시 좌표가 DB·로그에 남지 않음 — M0 범위 | 통과 | Visit 좌표 열 없음(`seed.test.ts:65`), `track` 사전 밖 속성 버림(`event-props.test.ts:80`), `/api/events` 좌표 속성 거부(실서버 #6), `api.ts:65` 오류 로그에 이름만 남김 |

## 5. 수정 요청

M0-BE에는 Blocker나 Major가 없다. 아래는 Minor다. 이 모듈에서 고치지 않아도 되고, 배포 전까지 정리하면 된다.

| # | 담당 | 파일:행 | 문제 | 수정 방법 | 심각도 |
|---|---|---|---|---|---|
| m-1 | backend | `web/.env.example:7`, `web/src/server/dev-login.ts:8-10` | 예시 파일 값이 `AUTH_DEV_LOGIN=true`다. 이 파일을 복사해 배포하면 운영에서도 dev 로그인이 켜지고, `userId`만 알면 누구로든 로그인할 수 있다. 계약 G절이 허용하는 동작이지만 기본값이 위험한 쪽이다 | `.env.example`에 "운영 배포 시 반드시 false 또는 삭제"라는 주석을 단다. M6 README의 배포 체크 항목에도 넣는다. 로컬 `next start`용으로 `.env`의 true는 유지해도 된다 | Minor |
| m-2 | backend | `web/package.json` `"prisma": {"seed": …}` | Prisma 6.19가 실행할 때마다 `package.json#prisma` 지원 중단 경고를 낸다. 기능 영향은 없다 | 지금은 두어도 된다. Prisma 7로 올릴 때 `prisma.config.ts`로 옮긴다 | Minor |
| m-3 | backend | `web/prisma/seed.ts` | tech_design 2.4는 시드 방문을 `recordCheckin()` 서비스로 넣으라고 한다. 지금은 같은 트랜잭션에서 PlaceStat을 직접 갱신한다. BE 메모에 "M1에서 교체 예정"이라고 적혀 있다 | M1에서 `recordCheckin()`(과거 occurredAt 옵션)으로 바꾼다. M1 QA에서 다시 확인한다 | Minor(추적) |

## 6. 관찰 (결함 아님, 다음 모듈에서 확인)

- **O-1**: 미로그인 사용자는 `/`에서 `/welcome`으로 가는데, 이 페이지가 M2 전까지 404다. 브라우저 UI로 `/login`에 닿으려면 주소를 직접 쳐야 한다. 새 사용자도 `/onboarding`(404)으로 간다. M2 QA에서 연결을 확인한다.
- **O-2**: `/api/events`는 계약대로 비로그인 요청도 받는다(`user_id` null). 남용 방지(속도 제한)는 계약 범위 밖이라 기록만 한다.
- **O-3**: `next start`(NODE_ENV=production)는 `dg_*` 쿠키에 `Secure`를 붙인다. 브라우저는 localhost를 보안 컨텍스트로 보므로 로컬 http에서도 동작한다. 사내망 IP(http://192.168.x.x)로 실기기를 테스트하면 쿠키가 저장되지 않는다. M6 실기기 스모크 때 유의한다.
- **O-4**: 연결 지점 검사는 FE M0 완료 알림 뒤에 한다. 대상은 `track-client.ts` → `/api/events`(이벤트 이름·props 키·`X-Dasigam-Session`), `session_started(platform=app)` 발생 위치, `(app)/layout.tsx`의 `x-pathname` 의존이다.

## 7. 판정

- **M0-BE: 통과**(Minor 3건은 배포 전 또는 M1에서 정리)
- **M0 전체: 통과** — 8절(FE·연결 지점) 참고.


---

## 8. M0-FE·연결 지점 (2026-11-22 21:52~22:00, `_workspace/03_frontend-dev_M0.md` 기준)

### 8.1 기계 검사 (현재 트리. backend·frontend의 M1 작업이 섞여 있음)

| 명령 | 결과 |
|---|---|
| `npm run typecheck` | 처음 실행은 exit 2, 몇 분 뒤 다시 돌리니 exit 0. 다른 에이전트가 파일을 고치던 중이었다 |
| `npm run lint` | 통과 |
| `npm test` 1회차 | `1 failed | 12 passed (13)`, `6 failed | 86 passed (92)`. 실패는 모두 `tests/api/events.test.ts`에서 났다 |
| `npx vitest run tests/api/events.test.ts` 재실행 | `6 passed`. 원인은 아래 m-4(테스트 DB 공유) |
| `forbidden_scan.py web/src web/prisma web/tests/fe` | 70파일 위반 0건(21:52 기준) |
| `extract_boundaries.py web` | 없는 페이지 링크: `/welcome`·`/onboarding`(M2), `/me/visibility`(M5). `/api/x`·`/api/slow`는 fetch-api 단위 테스트의 가짜 경로라 문제없다 |
| 격리 사본 `next build` | 성공 |

### 8.2 실제 브라우저 스모크 (headless Chrome + CDP, `next start -p 3102`)

드라이버: `/private/tmp/claude-501/-Users-nelcome-Downloads-a-go-to-place/02f2d790-a92a-482b-9c2e-86521f4ad11d/scratchpad/qa-scripts/cdp.mjs`. Chrome은 `--headless=new --remote-debugging-port=9333`로 띄웠다. 동작 순서는 다음과 같다.
1. `/login`에서 usr_me 버튼을 누른다.
2. 홈에서 CTA를 연달아 2번 누른다.
3. sendBeacon(`application/json` Blob)으로 external_map_opened를 보낸다.
4. 하단 탭으로 `/me`에 갔다가 `/`로 돌아온다.
5. CTA를 1번 더 누른다.

| 확인 | 결과 |
|---|---|
| 로그인 후 `/` | 하단 탭 `홈|/|page ; 기록|/records| ; 친구|/friends| ; MY|/me|`, CTA 1개 — 통과(WF 0-1·0-2) |
| `/me`(소프트 이동) | CTA 0개, 현재 탭 MY — 통과(리더 기본값 1) |
| session_started | 요청 본문 `{"name":"session_started","props":{"platform":"app","started_at":…}}`, 헤더 `X-Dasigam-Session: s_3178…`. DB `session_started|usr_me|sessionId=s_3178…` — 통과(TD-17, C-4) |
| CTA 연타 2번 | `checkin_started {"entry_point":"home"}` 1건. 헤더 세션 id가 같다 — 통과(중복 방지) |
| sendBeacon 경로 | `navigator.sendBeacon` → `true`. DB `external_map_opened|usr_me|s_beacon|{…"session_id":"s_beacon"}`. 쿠키 세션으로 user_id가 채워진다 — 통과 |
| 클라이언트 props ↔ 서버 허용 속성 | `track-client.ts`는 `ClientEventPropsMap`(`src/types/api.ts:152`)로 타입을 받는다. 서버 `CLIENT_EVENT_SCHEMA`(`src/domain/events.ts:29`)와 키가 같다는 것은 `tests/contract/event-props.test.ts:73`이 단언한다. 실제 요청 3종이 400 없이 저장됐다 — 통과 |
| `/`로 돌아와 CTA 다시 누름 | **이벤트가 나가지 않음**(아래 m-5) |

### 8.3 인수 기준·원칙

| 항목 | 결과 | 근거 |
|---|---|---|
| WF 0-1 탭 4개, 숫자 배지 없음, aria-current | 통과 | 브라우저 확인, `BottomTabs.tsx:13-27` |
| WF 0-2 CTA 노출(S-01·S-04·S-05·`/friends` 정확히) + entry_point | 통과(단위), 일부 미검증 | `app-chrome.ts:33-39`, `tests/fe/app-chrome.test.tsx:27`. 브라우저로는 `/`와 `/me`만 확인했다. 나머지 화면은 아직 없다 |
| WF 0-4 문구 "연결이 불안정해요"/"잠시 후 다시 시도해 주세요" + `[ 다시 시도 ]`, 5초 시간 초과 | 통과(단위) | `ErrorState.tsx:5-7`, `fetch-api.ts:9,38`, `tests/fe/fetch-api.test.ts:49` |
| REQ-07 AC-3 딥링크 3종 | 통과(단위) | `tests/fe/deeplink.test.ts:8`. 실제 앱 전환은 M3·M6에서 확인 |
| 금지 요소 | 통과 | forbidden_scan 0건 |

### 8.4 수정 요청 (추가)

| # | 담당 | 파일:행 | 문제 | 수정 방법 | 심각도 |
|---|---|---|---|---|---|
| m-4 | backend(테스트 기반) | `web/tests/global-setup.ts:8-14`, `web/vitest.config.mts:20` | 테스트 DB 경로가 `prisma/test.db` 하나로 고정돼 있다. 여러 에이전트가 동시에 `npm test`를 돌리면 globalSetup이 남의 DB를 지워 `events.test.ts` 6건이 무작위로 실패한다(재현: 21:52 1회차 6 failed, 단독 재실행 6 passed). 모듈 판정의 재현성이 떨어진다 | globalSetup에서 실행마다 다른 파일 이름을 쓴다(예: `test-${process.pid}.db`). `process.env.DATABASE_URL`로 워커에 넘기고 teardown에서 지운다 | Minor |
| m-5 | frontend | `web/src/components/checkin/CheckinProvider.tsx:29-40`, `web/src/components/layout/AppShell.tsx:27` | `isOpen` ref는 `closeCheckin()`에서만 풀린다. M0에는 시트가 없어 아무도 닫지 않는다. 그래서 첫 탭 뒤로는 새로 고침 전까지 CTA가 `checkin_started`를 보내지 않는다. 브라우저 재현: 탭 3번(연타 2 + 이동 후 1) → 이벤트 1건. M1에서 시트가 붙어도 시트를 닫지 않고 하단 탭으로 이동하는 경로가 있으면 같은 문제가 남는다. Provider가 레이아웃에 있어 이동해도 상태가 유지된다 | M1에서 시트 닫기(✕·바깥 탭·Esc·완료)마다 `closeCheckin`을 부른다. `usePathname()`이 바뀌면 `closeCheckin()`을 부른다. "시트를 닫은 뒤 CTA를 다시 누르면 checkin_started가 한 번 더 나간다" 테스트를 추가한다 | Minor(M0) → M1 QA에서 재확인 |
