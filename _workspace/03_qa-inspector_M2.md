# QA M2 친구 연결·가입 — 수정 필요 (Blocker 1, Major 1)

- 일시: 2026-11-22 22:25~22:45 KST
- 대상: `_workspace/03_backend-dev_M2.md`(M2-BE). FE M2 완료 알림은 아직 받지 않았다.
- 실서버 스모크 스크립트: `/private/tmp/claude-501/-Users-nelcome-Downloads-a-go-to-place/02f2d790-a92a-482b-9c2e-86521f4ad11d/scratchpad/qa-scripts/m2_smoke.sh`
- 실서버 환경: 격리 사본에 절대 경로 DB를 쓰고 `next start -p 3105`로 띄웠다.

## 1. 기계 검사

| 명령 | 결과 |
|---|---|
| `npm run typecheck` / `npm run lint` | exit 0 / exit 0 |
| `npm test` | `19 passed`, `158 passed` |
| `forbidden_scan.py web/src web/prisma web/scripts` | 96파일 위반 0건 |
| tech_design 5.2 M2 완료 조건 테스트 이름 11개 | BE 10개는 모두 있다. FE `REQ-03 EX-12: 연락처 미지원·거부 시 후보 영역 숨김과 초대 링크 안내` 1개는 없다(FE 미완료) |
| 격리 사본 `next build` | 성공. 새 API 8개와 `/friends`·`/invite/[code]`·`/onboarding`·`/welcome` 라우트가 있다 |

## 2. 실서버 스모크

| # | 시나리오 | 결과 |
|---|---|---|
| I0 | 미로그인 상태로 초대 미리보기 / 없는 코드 | 200 `{inviter:{민수}}` / 404 INVITE_NOT_FOUND |
| I1 | 비회원이 `/invite/iv_k3m9?utm…`에 들어감 | `dg_ref={"ref":"invite","code":"iv_k3m9",utm 3종}`이 쓰이고 `/welcome`으로 307. 새 사용자로 로그인하면 `/`에서 `/onboarding`으로 307 |
| I2 | onboarding 2번 호출 | 1회째 `firstTime:true, ref:invite, suggestion:invite(민수)`, 2회째 `firstTime:false`. `signup_completed`는 1건이고, utm 3종과 anon_id(쿠키의 dg_anon과 같은 값)가 들어 있다 — **REQ-05 AC-3 쪽 통과** |
| I3 | 초대 accept 2번 | `alreadyFriends:false` → `true`. `friend_connected(invite_link, user_id=피초대자)` 1건 — **REQ-03 AC-1·AC-5 통과** |
| I4·I5 | 친구 목록 / 없는 코드로 accept | `{friends:[민수], incomingRequests:[]}` / 404 |
| S1 | 비회원이 `/m/h_j7e2u?utm_source=share…`에 들어감 → 가입 → onboarding | `dg_ref` share가 쓰인다. `ref:share, suggestion:share_request(지은)`. `signup_completed` ref=share, utm_campaign=sl_qa, anon_id = 들어올 때 받은 dg_anon — **K-05 연결 통과** |
| S2 | 지은에게 request 요청 2번 | pending → 409 REQUEST_EXISTS |
| S3·S4 | 지은의 받은 요청 / 수락 전 요청자의 친구 목록 | `incomingRequests`에 `channel:"request"` / 친구 없음 — **REQ-03 AC-7, AC-2 통과** |
| S5·S6 | 요청자 본인이 수락 시도 / 지은이 수락 2번 | 403 FORBIDDEN / 200 → 409 ALREADY_ACCEPTED. `friend_connected(request, user_id=지은)` 1건 |
| R1 | 나에게 / 이미 친구(민수) / 받은 요청이 있는 상대(하나) / 없는 사용자 / channel=invite_link | CANNOT_REQUEST_SELF / ALREADY_FRIENDS / REQUEST_EXISTS / NOT_FOUND / VALIDATION_ERROR |
| K1 | 연락처 해시 매칭(민수·도윤·하나·미가입 번호·형식 오류 값) | 도윤 none, 민수 friend, 하나 incoming_request. 미가입·형식 오류는 결과에 없다 — **REQ-03 AC-3 통과** |
| K2·K3 | 해시 501개 / 도윤에게 요청 뒤 다시 매칭 | 400 TOO_MANY_CONTACTS / relation `requested` |
| F1 | 내 친구 목록 | 이름과 id만 있고 수치 필드가 없다(가나다순) — **REQ-03 AC-4, C-5 통과** |
| X | `/api/users/search`, `/api/users`, `/api/search/users` | 모두 404 — **REQ-03 AC-6 통과** |

## 3. 연결 지점 (BE 쪽)

| 대상 | 결과 |
|---|---|
| 응답 형식 ↔ `types/api.ts`(`FriendsResult`, `OnboardingResult`, `ContactMatchResult` 등) | 계약 C절 예시와 필드가 같다 |
| `dg_ref`(미들웨어) → onboarding → `signup_completed` | 실서버에서 쿠키 값과 이벤트 속성이 일치한다 |
| `share_link_opened.anon_id` ↔ `signup_completed.anon_id` | 같은 dg_anon을 쓴다. share_link_opened는 M5에서 대조한다 |
| FE(S-06·S-10·`/invite`) ↔ API | **대기**(FE M2 완료 뒤) |

## 4. 수정 요청

없음(Blocker·Major·Minor 0건).

## 5. 관찰 (설계 범위, 리더 참고)

- **O-M2-1 연락처 매칭으로 전화번호를 열거할 수 있다**: 솔트를 `NEXT_PUBLIC_CONTACT_HASH_SALT`로 브라우저에 공개한다. 그래서 로그인한 사용자 누구나 한국 휴대전화 번호 공간(약 10^8)을 500개씩 해시해 `POST /api/contacts/match`에 보내면, "가입자 이름 ↔ 전화번호"를 모을 수 있다. 계산상 약 20만 회 요청이다. 계약대로 구현한 것이라 결함은 아니다. 사용자당 호출 횟수·누적 해시 수 제한을 M6 배포 체크에 넣을지 리더 판단이 필요하다(REQ-06 개인정보 취지).
- **O-M2-2 `dg_ref`는 마지막 진입 기준**: 초대 링크를 연 뒤 공유 링크를 열면 share로 덮인다. 로그인한 회원이 `/m/…`을 열어도 쿠키가 쓰인다. 다만 onboarding은 `onboardedAt` 기준으로 1회만 기록하므로 지표 중복은 없다. 귀속 규칙을 정해 두려면 리더 확인이 필요하다.

## 6. 판정

- **M2-BE: 통과**
- M2 전체: FE 완료 뒤 연결 지점(EX-12 포함)을 검사한다.

## 7. 리더 결정 (2026-11-22) — M2 연결 지점 검사 때 확인

- O-M2-1: 지금 막는다. 연락처 매칭 제한은 사용자별 하루 해시 1,000개, 시간당 10회, 요청당 500개다. 넘으면 429 `RATE_LIMITED`. backend가 M3-BE와 함께 반영한다. 확인 항목은 세 가지다. 11번째 호출이 429인가. 누적 1,001번째 해시가 429인가. 429가 계약과 `ErrorCode`에 추가됐는가.
- O-M2-2: invite 귀속을 share가 덮지 않는다(share는 share만 덮는다). 확인 방법: `/invite/…`를 연 뒤 `/m/…`을 열고 가입하면 `signup_completed` ref가 invite여야 한다.


---

## 8. M2-FE·연결 지점 (2026-11-22 22:50~23:05, `_workspace/03_frontend-dev_M2.md` 기준)

환경: 격리 사본 `next start -p 3107`, headless Chrome + CDP.
스크립트: `/private/tmp/claude-501/-Users-nelcome-Downloads-a-go-to-place/02f2d790-a92a-482b-9c2e-86521f4ad11d/scratchpad/qa-scripts/` 아래 `m2fe_b.mjs`·`m2fe_c.mjs`(흐름), `diag_onb.mjs`(루프 진단).

### 8.1 브라우저 흐름

| 흐름 | 결과 |
|---|---|
| A 비회원이 `/invite/iv_k3m9?utm…`에 들어감 | `/welcome`(문구 3줄 일치) → `시작하기` → `/login` → `새 사용자로 시작` → **`/onboarding`에서 화면이 비고 RSC 요청이 끝없이 반복된다**(B-1). 주소를 직접 열어 다시 들어가면 "민수 님이 초대했어요 / 맞팔하기 / 나중에"가 보이고, `signup_completed` ref=invite에 utm 3종이 기록된다 |
| B 비회원이 `/m/h_j7e2u?utm…`에 들어감 → 가입(직접 열어 우회) | "지은 님에게 맞팔 요청을 보낼까요?" → `요청 보내기` → `/api/friend-requests` 200 → `/pick`(M4라 404). DB `request|pending`. `signup_completed` ref=share, utm_campaign=sl_fe — **연결 지점 일치** |
| C 일반 가입 | A와 같은 무한 루프(B-1) |
| D 기존 회원 `/friends` | 초대 링크 보내기, EX-12 문구(Contact Picker 없음), 받은 요청 하나 `수락`·`나중에`, 내 친구는 이름만 있고 숫자 없음. `초대 링크 보내기`를 누르면 공유 시트·클립보드를 못 쓰는 환경이라 읽기 전용 입력칸에 링크가 보인다(리더 기본값 3). `수락` → 하나가 친구로 옮겨지고 `friend_connected(contacts, user_id=usr_me)` — **통과** |
| E 회원이 초대 링크를 엶 | `/invite/iv_jieun1` → 307 `/onboarding?invite=iv_jieun1` → 이미 친구라 제안 없음 → `/pick` — 설계대로(Q-11) |
| F 없는 초대 코드 `/invite/nope_x` | **회원·비회원 모두 500**(M2-FE-2) |

### 8.2 수정 요청

| # | 담당 | 파일:행 | 문제 | 수정 방법 | 심각도 |
|---|---|---|---|---|---|
| M2-B1 | frontend(+backend 확인) | `web/src/app/login/page.tsx:15-22`(`loginAs` 서버 액션 `redirect(next)`), `web/src/app/(app)/layout.tsx:12-13`(`x-pathname`으로 하는 onboarding 분기) | **새 사용자 가입 직후 `/onboarding`이 빈 화면으로 멈춘다.** 재현(`diag_onb.mjs`): `/login` → `새 사용자로 시작` → `POST /login` 303 → `GET /onboarding?_rsc=…`가 같은 해시로 100ms마다 끝없이 반복되고, 12초 넘게 `innerText` ""이며 `onboarding/complete`가 불리지 않는다. 같은 세션으로 `/onboarding`을 직접 열면 정상이다(curl 200, RSC 응답 정상). 기존 회원 로그인(→ `/`)은 정상이다. 가입 → 맞팔 → 지표(K-05 `signup_completed`) 흐름이 브라우저에서 막혀 M6 E2E 3종 중 2종이 막힌다 | 추정 원인: 서버 액션 응답 안에서 `/`를 렌더할 때 레이아웃이 받는 `x-pathname`이 `/login`(POST 경로)이라 `redirect('/onboarding')`이 섞인다. 그 뒤 클라이언트 라우터 상태가 어긋나 RSC 재요청이 반복되는 것으로 보인다(확정 아님). 수정안: ① `loginAs`에서 새 사용자는 `redirect('/onboarding')`으로 바로 보내고, 기존 사용자는 `next`로 보낸다. ② onboarding 분기를 레이아웃의 헤더 의존 대신 미들웨어나 페이지 단위로 옮긴다. 수정 뒤 `diag_onb.mjs`로 RSC 요청이 1~2회에서 끝나는지 확인한다 | **Blocker** |
| M2-FE-2 | frontend | `web/src/app/invite/[code]/page.tsx:6,21`, `web/src/components/feedback/NoticeToast.tsx:15` | 서버 컴포넌트가 `'use client'` 모듈의 함수 `noticeHref()`를 부른다. 그래서 없는 초대 코드면 500이 난다(서버 로그 "Attempted to call noticeHref() from the server but noticeHref is on the client"). curl 재현: 회원 `/invite/nope_x` → 500, 비회원 → 500 | `noticeHref`와 `NoticeCode`를 클라이언트 지시어가 없는 모듈(예: `src/lib/notice.ts`)로 옮기고, 페이지와 `NoticeToast` 양쪽에서 가져다 쓴다. "없는 코드면 307 /welcome?notice=…" 라우트 테스트를 추가한다 | **Major** |
| M2-FE-3 | frontend | `web/src/components/friends/OnboardingScreen.tsx`(act, 409 처리) | `REQUEST_EXISTS`를 언제나 "보냈어요"로 처리한다. 상대가 이미 나에게 요청을 보낸 경우에도 "요청을 보냈어요"라는 토스트가 뜬다. 계약 C절은 이 경우 "그 요청 수락을 안내"하라고 정한다 | BE의 409 메시지(`incoming request exists`)로 구분하지 말고 `GET /api/friends`의 incomingRequests로 확인한다. 있으면 수락을 안내한다(문구는 리더 확인) | Minor |

### 8.3 미검증

- Contact Picker 후보 행(none·requested·friend·incoming_request): headless에 API가 없어 단위 테스트로만 확인했다.
- 요청 보내기 토스트 문구: 화면에서는 잡지 못했다(단위 테스트로 확인).
- O-M2-1(429)과 O-M2-2(invite 귀속): backend M3 반영분이라 M3 검사에서 확인한다.

### 8.4 판정

**M2 수정 필요**(Blocker M2-B1, Major M2-FE-2). 수정 뒤 재검사 1회째를 한다.

---

## 9. 재검사 1회째 (2026-11-22 23:20~23:30, M4 스냅숏 `next start -p 3109`) — **통과**

| 항목 | 재현 | 결과 |
|---|---|---|
| M2-B1 가입 직후 무한 루프 | `diag_onb.mjs`: `/login` → 새 사용자로 시작 | `POST /login` 303 → `POST /api/onboarding/complete`(1회) → 제안 없음 → `/pick`(M4-FE 전이라 404). `_rsc` 반복 요청 없음. 원인이었던 `x-pathname` 분기는 `/onboarding`을 `(onboarding)` 라우트 그룹으로 옮기면서 없어졌다 — **해소** |
| M2-FE-2 없는 초대 코드 500 | curl `/invite/nope_x` | 회원 307 `/?notice=invite_not_found`, 비회원 307 `/welcome?notice=invite_not_found` — **해소** |
| M2-FE-3 받은 요청이 있는데 "보냈어요" 안내 | 코드 `OnboardingScreen.tsx:83-88` | REQUEST_EXISTS면 `GET /api/friends`의 incomingRequests를 확인하고, 있으면 그 요청을 수락한다. 계약의 "수락 안내" 대신 1탭으로 바로 수락하는데, 사용자 의도(맞팔)와 같아 허용한다. 브라우저 재현은 하지 않았다(미검증) |
| typecheck | `npm run typecheck` | exit 0(M3 검사 때의 낡은 `.next/types` 오류가 사라짐) |
| O-M2-1·O-M2-2 | M3 보고서 2절 RATE·REF | 통과 |

**판정: M2 통과**(재검사 1회).

추가 확인(23:40, `m2fe_a.mjs`): 비회원이 `/invite/iv_k3m9`로 들어와 `/welcome` → `시작하기` → 새 사용자 가입을 거치면 `/onboarding`에 "맞팔하기"가 바로 보인다. `맞팔하기`를 누르면 `invites/iv_k3m9/accept` 200 → `/pick`으로 간다. 브라우저에서 초대 1탭 맞팔 흐름이 끝까지 이어진다. 토스트 문구는 화면에서 잡지 못했다(단위 테스트로 확인).
