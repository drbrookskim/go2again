# 03 frontend-dev — M6 E2E 완료 메모 (frontend2 인계)

- 날짜: 2026-11-23
- 범위: tech_design 5.2 M6 E2E 3종(리더 결정 QA-M6-1). 이전 frontend가 20:43에 만든 스펙·config를 이어받아 점검·수정·실행했다.
- 앱 코드(src/)는 고치지 않았다. 가드(`src/server/runtime-guard.ts`, `next.config.ts`)도 손대지 않았다(backend 몫).

## 1. 파일 (`web/`)

| 파일 | 상태 | 내용 |
|---|---|---|
| `playwright.config.ts` | 수정 | 포트 3200 → **3130**(리더 지시 3130대). 설치된 Chrome(`channel: 'chrome'`), Pixel 7 모바일, workers 1. webServer: e2e.db 삭제 → `prisma migrate deploy` → 시드 → `next build`(distDir `.next-e2e`) → `next start -p 3130`. env에 `DATABASE_URL=file:./e2e.db`, **`DEPLOY_ENV=local`**, `AUTH_DEV_LOGIN=true`, `NEXT_DIST_DIR=.next-e2e`, `APP_BASE_URL`, `RECEIPT_STUB_MODE=filename`. `reuseExistingServer: false` |
| `tests/e2e/helpers.ts` | 보강 | dev 로그인·가입, e2e.db 이벤트 조회. 추가: `watchConsole()`와 확장 `test`(auto fixture `consoleIssues`). 콘솔 error·pageerror를 모아 테스트 끝에 `[e2e-console]`(하이드레이션이면 `[e2e-console HYDRATION]`)로 출력하고 annotation(`hydration-error`/`console-error`)으로 남긴다. **실패시키지 않는다**(판정은 qa) |
| `tests/e2e/checkin-promotion.spec.ts` | 수정 | helpers의 `test` 사용, 버튼·링크 이름 `exact: true` |
| `tests/e2e/invite-friend-area.spec.ts` | 수정 | `성수` 칩 `exact: true`(저장 버튼 aria-label "성수 ○○ 저장"과 부분 일치해 strict 위반이 났음). 친구 탭 확인은 `/friends` 이동을 기다린 뒤 `a[href="/friends/usr_minsu"]`로 확인(이동 전 홈 목록 링크와 겹치는 경쟁 조건이 있었음) |
| `tests/e2e/share-link-signup.spec.ts` | 수정 | 비회원 컨텍스트도 콘솔 수집. `addInitScript`로 `navigator.share`를 없앤다(아래 3절 참고) |
| `package.json` | 확인 | `"test:e2e": "playwright test"`, devDependency `@playwright/test 1.65.0`. vitest는 `tests/e2e/**`를 제외함(`vitest.config.mts:23`) |

테스트 이름은 tech_design 5.2 M6 정의와 글자까지 같다.

## 2. 실행 방법

```
cd web && npm run test:e2e
```

- 설치된 Google Chrome이 있어야 한다(브라우저 다운로드 없음). 포트 3130이 비어 있어야 한다.
- 실행마다 `prisma/e2e.db`를 새로 만들고 시드한다. `prisma/dev.db`는 건드리지 않는다(4회 실행 전후 md5 `edc817e7…` 그대로).
- 빌드 포함 약 2.7~6.5분. 서버는 playwright가 끝나면 스스로 내린다(실행 뒤 3130 LISTEN 없음 확인).
- `.env`가 있어도 webServer env가 우선한다(DATABASE_URL이 dev.db로 새지 않음).

## 3. 스펙별 범위(REQ/AC)

| 스펙 | 테스트 이름 | 덮는 것 |
|---|---|---|
| checkin-promotion | `E2E REQ-01·REQ-02: dev 로그인 → 위치 체크인 2회(4시간 간격 시드) → 승격 모달` | REQ-01 3탭 체크인(CTA → 현재 위치 → 후보 선택, `tap_count: 3`), 위치 1회 사용·좌표 미기록(이벤트 props에 lat/lng 없음), REQ-02 AC-2 2회째 승격 모달 문구, AC-4 "N회 방문 · 최근 MM.DD", 기록 탭 '내 맛집' 장소별 1행, 서버 집계 visitCount 1→2, 이벤트 `checkin_started(entry_point=home)`·`checkin_completed(method=location, is_promoted=true)` |
| invite-friend-area | `E2E REQ-03·REQ-04: 초대 링크 가입 → 맞팔하기 → 성수 목록에 초대자 내 맛집` | REQ-03 초대 링크 → /welcome → 가입 → S-10 "민수 님이 초대했어요" → 맞팔하기 1탭(C-01) → /pick, REQ-04 AC-2 홈 성수 목록에 "민수 N회", 친구 탭에 민수(숫자 없음), 이벤트 `signup_completed(ref=invite, utm 3종)`·`friend_connected(channel=invite_link)` 같은 user_id |
| share-link-signup | `E2E REQ-05·REQ-06: 링크 공개 → 비회원 열람 → 가입 → signup_completed ref=share` | REQ-06 AC-2 기본 친구 공개·링크 버튼 비활성, 링크 공개 → 링크 생성(utm·ref 형식), REQ-05 비회원 열람(목록·랜딩·탭바 없음) → 가입 → D-09 맞팔 요청, 이벤트 `share_link_opened(is_member=false)` → `signup_completed(ref=share)` 같은 anon_id(K-05), 나만 보기로 바꾸면 토스트 "친구에게도 보이지 않아요"와 같은 링크가 EX-10 "지금은 볼 수 없는 지도예요" |

M6 완료 조건 중 `계측: 12종 이벤트…`, `REQ-10: release-held-visit…`, req_trace·forbidden_scan은 이 스펙 범위가 아니다(backend/qa).

## 4. 직접 실행 결과 (4회)

| 회차 | 결과 | 원인·조치 |
|---|---|---|
| 1 (포트 3130, 원래 스펙) | 3 passed (3.5m) | — |
| 2 (콘솔 수집 추가) | 2 passed, 1 failed | `invite-friend-area.spec.ts:22` `Error: locator.click: Error: strict mode violation: getByRole('button', { name: '성수' }) resolved to 6 elements`(칩 1개 + "성수 ○○ 저장" 버튼 5개). 목록이 먼저 그려지면 나는 **스펙 결함** → `exact: true` |
| 3 | 1 passed, 2 failed | ① `invite-friend-area.spec.ts:29` `strict mode violation: getByRole('link', { name: /민수/ }) resolved to 5 elements`(친구 탭 이동 전 홈 목록 링크 "성수 골목국수 민수 4회 다시 감" 등과 겹침) → **스펙 경쟁 조건**, URL 대기 후 href로 확인. ② `share-link-signup.spec.ts:18` `Error: response.json: Test timeout of 90000ms exceeded.` / `Tearing down "context" exceeded the test timeout of 90000ms.` 페이지 스냅숏도 비어 렌더러가 멈춘 상태였다. 링크를 만들면 `src/lib/share.ts:12-14`가 `navigator.share`를 부르는데, macOS Chrome headless에서 OS 공유 UI가 떠 막힌 것으로 본다(1·2회차는 통과했으니 간헐적). **테스트 환경 문제**로 보고 스펙에서 `navigator.share`를 없애 복사·입력칸 대체 경로로 보냄 |
| 4 (최종) | **3 passed (2.7m), EXIT=0** | 1: 6.3s, 2: 5.9s, 3: 9.6s |

- 콘솔 오류·하이드레이션(#418): 2~4회차 모두 `[e2e-console]` 출력 0건이다. 이 경로들에서는 #418을 포함한 콘솔 error·pageerror가 잡히지 않았다. 다만 수집기가 실제 오류를 잡는지 양성 사례로 따로 검증하지는 않았다.
- 게이트 결과는 아래 5절.

## 5. 게이트

- `npm run typecheck`: 통과
- `npm run lint`: 통과(출력 없음)
- `npm test`: Test Files 32 passed (32), Tests 274 passed (274)
- 위 실행 전후 `prisma/dev.db` md5 동일

## 6. 앱 결함 후보

- 확정된 앱 결함은 없다. 3회차의 share 정지는 앱 결함으로 보지 않는다. 다만 qa가 볼 점: `shareOrCopy`(src/lib/share.ts:12-14)는 `navigator.share`가 응답하지 않으면 끝없이 기다린다(시간 제한 없음). 실제 모바일에서는 사용자가 시트를 닫으면 reject되므로 문제가 없을 가능성이 크다.
- 참고(결함 아님): 홈 목록의 저장 버튼 aria-label이 "성수 ○○ 저장"이라 지역 칩 "성수"와 접근성 이름이 부분적으로 겹친다. 스크린리더에는 문제가 없다.

## 7. qa에게 넘길 주의점

- 실행 중에 다른 에이전트가 3121~3123 포트로 `next start`를 띄워 두었다(backend2 가드 프로브, 확인 시점에 3123 프로세스가 살아 있었다). 3130과 겹치지 않지만, 동시 빌드가 있으면 실행이 6분대로 느려진다.
- `reuseExistingServer: false`라서 3130에 다른 서버가 떠 있으면 바로 실패한다. 매 실행에 `next build`가 포함된다.
- 스펙은 시드 고정값에 기대고 있다: usr_me×pl_sn_06 3일 전 1회, 초대 코드 `iv_k3m9`(민수), usr_me 표시 이름 "나". 시드가 바뀌면 함께 고친다.
- 이벤트 단언은 `createdAt >= 테스트 시작 시각`으로 거르고, 실행마다 DB를 새로 만들므로 재실행해도 서로 섞이지 않는다.
- DEPLOY_ENV=local은 config webServer env에 명시돼 있다(BE-M6-1). 이것이 빠지면 `next.config.ts`의 가드가 build 단계에서 바로 실패시키는 것이 정상 동작이다.
- 실패하면 `web/test-results/*/trace.zip`(retain-on-failure)를 `npx playwright show-trace`로 연다.

---

## 8. QA M6 수정 요청 처리 (2026-11-23, `_workspace/03_qa-inspector_M6.md` 기준)

| # | 요청 | 조치 | 확인 |
|---|---|---|---|
| 1 [Major] | `tests/fe/home-place.test.tsx:121` area_list_opened 단언 경쟁 조건 | 첫 진입 단언을 `await waitFor(...)`로 감쌌다(121-124행) | `npx vitest run tests/fe/home-place.test.tsx` **6회 연속 16 passed (16), 0실패** |
| 2 [Minor] | `src/components/share/VisibilityScreen.tsx:121` 저장 중 링크 버튼 | `disabled={current !== 'link' \|\| linking \|\| saving}`. 파일 머리 주석에도 적었다 | 새 테스트 `tests/fe/share-m5.test.tsx` `REQ-05 AC-2: 공개 범위 저장 중에는 링크 만들기 버튼이 비활성이다(…)`. PATCH를 붙잡아 둔 상태에서 라디오는 링크 공개로 보이지만 버튼은 비활성이고, 눌러도 POST가 없다. 풀면 활성. **수정을 되돌리면 이 테스트가 실패하는 것도 확인했다**(1 failed → 복원 후 12 passed) |
| 3 [Minor] | `tests/e2e/share-link-signup.spec.ts:20-25` | (a) 라디오 체크와 함께 `PATCH /api/me/visibility` 응답을 기다리고 `ok()`를 단언한 뒤 버튼이 활성인지 확인하고 누른다. POST 응답도 메서드로 거른다. (b) `링크를 복사했어요` 토스트 **또는** 입력칸(`내 맛집 지도 링크`) 중 하나가 보이는지 단언한다(`or`). 입력칸이면 값 == API url, 토스트면 클립보드 권한을 준 뒤 읽은 값 == API url. 비회원은 이 **화면이 건넨 링크**(`handed`)로 이동한다 | E2E 통과 |
| 4 리더 결정 QA-M6-L2 | 콘솔 수집기 | `helpers.ts`: `pageerror`와 하이드레이션 오류(`isHydrationError`: `Minified React error #418/#423/#425`, `#418`, `hydrat`)는 테스트 끝에 `expect(fatal).toEqual([])`로 실패시킨다. 그 밖의 console.error는 `[e2e-console]` 출력과 annotation으로 기록만 한다 | 서버 없이 임시 스펙 3개로 자체 점검(점검 후 삭제): pageerror → 실패, `#418` console.error → 실패, 일반 console.error → 통과 |
| 권장 | checkin '영수증' 선택지(REQ-01 AC-1) | S-02 단계 A에서 `getByRole('button', { name: '영수증', exact: true })`가 보이는지 단언한다. 와이어프레임·`src/components/checkin/copy.ts:5`의 문구는 '영수증 촬영'이 아니라 **'영수증'**이라 그대로 썼다 | E2E 통과 |
| 권장 | invite 처음 5곳 이하(REQ-04 AC-4) | `friend-places` 직계 `li` 수가 1 이상 5 이하인지 단언한다 | E2E 통과 |

건드리지 않은 것: `package.json`, `eslint.config.mjs`, `.env`(backend2 QA-M6-L3·L4 작업 중). `playwright.config.ts`의 webServer env `DEPLOY_ENV: 'local'`은 그대로 두었다.

### 게이트 (수정 후 1회, 순서대로 실행)

- `npm run typecheck`: 통과(exit 0)
- `npm run lint`: 통과(exit 0, 출력 없음)
- `npm test`: Test Files 32 passed (32), Tests 276 passed (276)
- `npm run test:e2e`: **3 passed (2.8m)**, exit 0. 1: 7.3s, 2: 5.7s, 3: 9.7s. `[e2e-console]` 출력 0건(pageerror·하이드레이션 실패도 없음)
- 실행 뒤 3130 LISTEN 없음, `prisma/dev.db` md5 `edc817e7…` 그대로
