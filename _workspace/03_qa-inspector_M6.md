# QA M6 통합 스모크·계측 정합·운영 스크립트 — 수정 필요 (Major 1, Minor 2)

- 일시: 2026-11-23 21:40~22:25 KST, qa2(중단된 qa 인계)
- 입력: `_workspace/03_backend-dev_M6.md`(21:09), `_workspace/03_frontend-dev_M6.md`, `docs/design/tech_design.md` 5.2 M6, `docs/planning/PRD_v3.md`, `_workspace/00_user_decisions.md`(BE-M6-1, BE-M6-2, QA-M6-1)
- 코드는 고치지 않았다. `prisma/dev.db` md5는 시작과 끝 모두 `edc817e7b216f7ed338b426f8e4bffb1`이다.
- 작업 파일(스크래치): `/private/tmp/claude-501/-Users-nelcome-Downloads-a-go-to-place/5f06db0b-52f1-45bc-ad9e-94db848229a6/scratchpad/`(로그 `e2e_run{1,2}.log`, `vitest_run{1,2}.log`, `build.log`, 탐침 스펙 `qa/probe/`, 분리 DB `qa/qa.db`)

## 요약

| 항목 | 결과 |
|---|---|
| E2E 3종(`npm run test:e2e`) 2회 연속 | **2/2회 3 passed**(2.9m, 3.0m), 콘솔 수집 0건 |
| 콘솔 수집기 양성 대조 | console.error, 잡히지 않은 예외, `reportError`(#418 경로) 3종을 모두 잡음. #418은 `HYDRATION`으로 분류됨 |
| 하이드레이션 #418 | 운영 빌드 E2E 2회에서 재현되지 않음. dev 모드 전체 흐름은 **미검증**(환경 문제, 아래 3절) |
| navigator.share 정지 | 재현됨. 렌더러 자체가 멈춘다(`page.evaluate(1+1)`도 응답하지 않음). 테스트 환경 문제다. `share.ts` 시간 제한 없음은 결함이 아니다 |
| 공개 범위 경쟁 조건 | **재현됨**(Minor, frontend). PATCH가 끝나기 전에 `링크 만들기`가 켜져 403 `VISIBILITY_NOT_LINK`가 난다 |
| 보류 해제 스크립트 | --list / --dry-run / 해제 / 재해제·없는 id·인자 없음 모두 기대대로. checkin_completed 정확히 1회 |
| 운영 가드 (a) | 독립 재현: exit 1, 메시지 일치. production·`Local`(대소문자)도 exit 1 |
| 이벤트 사전 계약 테스트 | 전체 실행 2회 모두 통과 |
| `npm test` 2회 | 1차 274/274 통과. **2차 1 failed**: `tests/fe/home-place.test.tsx > S-01 홈 > REQ-04 AC-1: 상권 칩 탭 시 area_list_opened(area, item_count)`. 그 파일만 단독으로 3회 돌렸을 때도 1회 실패했다. 테스트 결함이다(Major, frontend) |
| typecheck / lint / build | 통과 / 통과 / 통과 |
| forbidden_scan(src prisma scripts) | 168개 파일, 위반 0건 |
| req_trace(PRD v3 → web/src·tests·scripts·prisma) | Must 7/7, 이벤트 12/12 |

## 1. 기계 검사 (명령과 결과)

```
cd web
npm run typecheck                 → exit 0
npm run -s lint                   → exit 0, 출력 없음
npm test (1차)                    → Test Files 32 passed (32), Tests 274 passed (274), 4:58
npm test (2차)                    → Test Files 1 failed | 31 passed (32), Tests 1 failed | 273 passed (274), 5:06, EXIT=1
npm run build                     → exit 0, "Compiled successfully in 17.3s", 1:53
python3 ../.claude/skills/spec-traceability-audit/scripts/forbidden_scan.py src prisma scripts → 검사 파일 168개, 위반 0건
python3 .claude/skills/spec-traceability-audit/scripts/req_trace.py --prd docs/planning/PRD_v3.md --targets web/src web/tests web/scripts web/prisma
  → REQ 14개 / Must 7개 중 대상에 등장 7개, 이벤트 12개 중 대상에 등장 12개 (REQ-11·13 Could 미등장은 Phase 2로 정상)
```

두 번의 `npm test`는 다른 무거운 작업과 겹치지 않게 돌렸다(그 시간에 E2E·next 서버 없음). 따라서 backend2가 본 1/274는 부하 때문만은 아니다.

`npm test` 2차 실패 원문:

```
 FAIL  tests/fe/home-place.test.tsx > S-01 홈 > REQ-04 AC-1: 상권 칩 탭 시 area_list_opened(area, item_count)
AssertionError: expected undefined to match object { Object (area, item_count, ...) }
- Expected: { "area": "seongsu", "item_count": 7, "session_id": "s_test" }
+ Received: undefined
 ❯ tests/fe/home-place.test.tsx:121:48
    119|     await screen.findByText('성수 가게1');
    120|     // 첫 진입 기본 상권(성수)도 기록(Q-08)
    121|     expect(eventsNamed('area_list_opened')[0]).toMatchObject({ area: '…
```

단독 재현: `npx vitest run tests/fe/home-place.test.tsx`를 3회 실행 → 16 passed, 16 passed, `1 failed | 15 passed`(같은 테스트).
원인: `HomeScreen.tsx:54-68`은 `area_list_opened`를 목록 렌더 뒤의 passive `useEffect`에서 보낸다. 테스트는 `findByText`로 텍스트가 보이는 순간 effect가 돌기를 기다리지 않고 바로 단언한다. effect deps는 `[q]`라서 앱에서는 결국 실행된다. 그래서 앱 결함이 아니라 테스트 대기 결함으로 본다. 같은 테스트의 두 번째 단언(122행 이후)은 `waitFor`를 쓰므로 안전하다.

## 2. E2E 3종 직접 실행

명령: `cd web && npm run test:e2e`. 실행 전에 `lsof -nP -iTCP:3130 -sTCP:LISTEN`으로 3130이 비어 있음을 확인했다. 다른 테스트·빌드와 겹치지 않게 순서대로 돌렸다.

| 회차 | 결과 | 시간 | `[e2e-console]` 줄 |
|---|---|---|---|
| 1 | ✓ checkin-promotion 6.5s / ✓ invite-friend-area 5.5s / ✓ share-link-signup 8.7s — 3 passed, EXIT=0 | 2:59 | 0 |
| 2 | ✓ 7.7s / ✓ 6.4s / ✓ 9.3s — 3 passed, EXIT=0 | 3:03 | 0 |

실행 뒤 3130 LISTEN 없음. 테스트 이름 3개는 tech_design 5.2 M6과 글자까지 같다.

### 2.1 스펙이 AC를 실제로 검증하는가

| 스펙 | 검증하는 것(확인) | 약한 곳 |
|---|---|---|
| checkin-promotion | REQ-01 AC-2(tap_count=3), AC-6(method=location 1회), REQ-02 AC-1(서버 visitCount 1→2), AC-2(모달 문구), AC-4(기록 탭 장소별 1행, 형식), REQ-06 AC-5(이벤트 props에 좌표 없음. Visit 스키마에는 좌표 열이 없음) | AC-1의 '영수증 촬영' 선택지가 함께 보이는지는 단언하지 않는다. 승격 체크인 1회만 UI로 하고 1회차는 시드다(설계 이름 "4시간 간격 시드"와 맞음). 권장(비차단) |
| invite-friend-area | REQ-03 AC-1(1탭 즉시 맞팔), AC-4(친구 탭 숫자 없음), AC-5(friend_connected invite_link 1회, 같은 user_id), REQ-04 AC-2(성수 목록에 "민수 N회") | AC-4(처음 5곳 이하)는 단언하지 않는다. 권장(비차단) |
| share-link-signup | REQ-06 AC-2(기본 친구 공개, 버튼 비활성), REQ-05 AC-1(비회원 열람·형식·탭바 없음), AC-2(utm 3종이 share_link_opened에 그대로), AC-3(ref=share, 같은 anon_id), AC-4/EX-10(나만 보기 후 닫힘), D-09(요청 보내기 → /pick) | (1) `링크 만들기`를 누른 뒤 화면 결과(복사 토스트 또는 링크 입력칸)를 단언하지 않는다. 비회원은 **API 응답의 url**로 이동하므로, 화면이 사용자에게 건네는 링크가 틀려도 통과한다. (2) `check()` 직후 PATCH 응답을 기다리지 않고 클릭한다. 아래 4절의 경쟁 조건에 노출되어 있다. (3) D-09 FriendRequest pending 행은 DB로 확인하지 않는다(M5 QA에서 따로 통과) |

### 2.2 navigator.share 제거 판단

- 재현: 스펙을 복사해 `navigator.share`를 남긴 탐침(`qa/probe/b-share-native.spec.ts`)을 운영 빌드(`.next-e2e`, 포트 3132, 분리 DB)에서 돌렸다. 결과는 `navigator.share=function`, `share-links status=200`, `outcome=nothing-visible-in-20s`, `renderer=renderer-stuck`(5초 안에 `page.evaluate(() => 1+1)`도 돌아오지 않음)였다. 이어서 `Tearing down "context" exceeded the test timeout`, `<will force kill>`가 났다. frontend 3회차 증상과 같다.
- 판정:
  - 렌더러의 JS 실행 자체가 멈추므로 macOS Chrome headless가 OS 공유 UI를 띄우는 환경 문제다. 스펙에서 지운 판단은 타당하다.
  - `src/lib/share.ts:12-14`의 시간 제한 없음은 **결함이 아니다.** JS가 돌지 않는 상태에서는 타이머도 돌지 않는다. 실제 기기에서는 시트를 닫으면 resolve 또는 AbortError로 끝나며, 사용자가 시트에 머무는 동안 시간 제한으로 복사로 넘어가면 오히려 잘못이다. `linking`은 `shareOrCopy` 전에 false가 되므로(VisibilityScreen.tsx:52) 버튼이 잠기지도 않는다.
  - 검증 약화 여부: 'shared'·'cancelled'·'copied'·'manual' 4갈래는 `tests/fe/share.test.ts` 단위 테스트 4개가 덮는다. E2E에서 빠진 것은 '대체 경로의 화면 결과'다(2.1 (1)). 그래서 수정 요청 #3으로 대체 경로 단언 추가를 요청한다.

## 3. 콘솔 수집기와 하이드레이션 #418 (M5 6.1 후속)

- 양성 대조(`qa/probe/a-collector.spec.ts`, helpers의 `test` 그대로 사용): `/welcome`에서 `console.error`, `setTimeout` 안의 throw, `reportError(new Error('… Minified React error #418'))`를 일으켰다. sink 3건이 모였고 출력은 아래와 같았다.
  ```
  [e2e-console] console http://localhost:3131/welcome :: QA_PROBE console.error
  [e2e-console HYDRATION] pageerror http://localhost:3131/welcome :: QA_PROBE reportError Minified React error #418
  [e2e-console] pageerror http://localhost:3131/welcome :: QA_PROBE uncaught
  ```
  React 19/Next 15의 recoverable error(#418)는 `reportError`, 없으면 `console.error`로 나가므로 어느 경로든 잡힌다. 4절 탐침에서는 403 리소스 실패(`Failed to load resource … 403`)도 잡혔다. 따라서 공식 E2E 2회의 0건은 "오류·실패한 리소스 로드가 없었다"는 뜻으로 믿을 수 있다.
- 한계: 수집기는 실패시키지 않고 출력만 한다. 사람이 로그를 봐야 한다(리더 판단 L-2).
- dev 모드 전체 흐름: `next dev -p 3131`(NEXT_DIST_DIR=.next-qa-dev, 분리 DB)로 같은 3종을 3번 돌렸고 3번 모두 실패했다. 페이지·API를 curl로 미리 컴파일해 둔 3회차도 마찬가지였다. dev.log에서 흐름 도중 `Compiling …` → `✓ Compiled in 1ms` 재컴파일과 모듈 수 감소(on-demand 해제)가 반복되고, 화면이 처음 상태로 돌아갔다(체크인 시트가 닫히고 홈만 남음, `/api/me` "연결이 불안정해요"). dev 서버 환경 문제로 보고 **dev 모드 #418 확인은 미검증**으로 둔다. 다만 dev 3회 동안 도달한 화면(/welcome, /login, 홈, /invite, /onboarding, /pick, /me/visibility, /m/…)에서 수집기 출력은 0건이었다(dev는 하이드레이션 불일치를 전체 메시지로 console.error에 남긴다).
- 결론: M5 6.1의 #418은 운영 빌드 E2E 2회와 dev 부분 흐름에서 재현되지 않았다(리더 판단 L-1).
- 정리: dev 서버를 내렸고 `.next-qa-dev`(내가 만든 산출물)를 지웠다. 이 폴더가 있는 동안 lint가 그 안을 검사해 경고가 쏟아졌다. lint ignores에는 `.next-e2e`만 있어서 그렇다. 지운 뒤 lint는 깨끗하다.

## 4. 공개 범위 경쟁 조건 (재현)

탐침 `qa/probe/c-race.spec.ts`: `/me/visibility`에서 `page.route`로 PATCH `/api/me/visibility`를 1.5초 늦췄다(모바일 회선 지연을 흉내 냄). 그 상태에서 `링크 공개`를 고르고 곧바로 `내 맛집 지도 링크 만들기`를 눌렀다.

```
enabled-before-PATCH=true
share-links status=403 body={"data":null,"error":{"code":"VISIBILITY_NOT_LINK","message":"visibility is not link"}}
toasts=["링크 공개로 바꾸면 만들 수 있어요",""]
```

원인: `VisibilityScreen.tsx:31`이 낙관적으로 `visibility: next`를 먼저 반영한다. 버튼은 `disabled={current !== 'link' || linking}`(121행)이라 `saving` 중에도 켜진다. 화면에는 '링크 공개'가 선택돼 있는데 "링크 공개로 바꾸면 만들 수 있어요" 토스트가 뜬다. 다시 누르면 성공하므로 흐름이 막히지는 않는다(Minor).

## 5. BE 몫 독립 재현

분리 DB `file:<scratch>/qa/qa.db`(migrate deploy + seed)를 썼다. `prisma/dev.db`는 건드리지 않았다.

### 5.1 보류 해제 스크립트

시드에는 held가 0건이다(`--list` → `held=0`). 그래서 usr_me×pl_sn_06(시드 counted 1회, PlaceStat visitCount 1)에 held 1건(`same_user_within_4h`)을 직접 넣었다(`qa/mkheld.ts`).

```
DATABASE_URL=file:<scratch>/qa/qa.db
npm run -s jobs:release-held -- --list
  cmwt9ypr70001ys7ruea17bp8  usr_me  pl_sn_06  same_user_within_4h  2026-11-23T12:01:39.968Z  location
  [release-held] held=1                                                   exit=0
npm run -s jobs:release-held -- <id> --dry-run
  [release-held] (dry-run) {"visitCount":2,"lastVisitedAt":"2026-11-23T12:01:39.968Z","promoted":true,...}   exit=0
  → DB 불변: PlaceStat visitCount 1, visit held, checkin_completed 0건
npm run -s jobs:release-held -- <id>
  [release-held] {"visitCount":2,...,"promoted":true}                     exit=0
  → PlaceStat visitCount 2, lastVisitedAt=해제한 방문 시각, visit counted·heldReason null
  → checkin_completed 1건 {"user_id":"usr_me","place_id":"pl_sn_06","area":"seongsu","method":"location","visit_count":2,"is_promoted":true,"tap_count":3,"saved_within_30d":false,"was_offline":false}
npm run -s jobs:release-held -- <id>          → failed: visit … is counted, not held   exit=1 (이벤트 1건 그대로)
npm run -s jobs:release-held -- vs_nope       → failed: visit vs_nope not found        exit=1
npm run -s jobs:release-held                  → usage: …                               exit=2
--list                                        → held=0
```

BE-M6-2(해제 때 checkin_completed 1회)와 맞다. 속성 키 순서는 사전과 같다(9개).

### 5.2 운영 가드 (BE-M6-1)

기존 `.next-e2e` 빌드로 `next start -p 3133`, `NODE_ENV=production AUTH_DEV_LOGIN=true`, 분리 DB.

| 조건 | 결과 |
|---|---|
| (a) `DEPLOY_ENV=`(빈 값, `.env`의 `"local"`을 덮음) | exit 1, `Error: [dasigam] AUTH_DEV_LOGIN=true: 운영(NODE_ENV=production, DEPLOY_ENV가 local·qa 아님)에서 dev 로그인을 켤 수 없다 (DEPLOY.md 1절)` |
| `DEPLOY_ENV=production` | exit 1, 같은 메시지 |
| `DEPLOY_ENV=Local`(대소문자) | exit 1, 같은 메시지 |

3133은 실행 뒤 LISTEN 없음. b·c·d(기동 허용, instrumentation 위반 3건)는 다시 돌리지 않았다(BE 실측 인용, 미재현).

### 5.3 이벤트 사전 계약 테스트

`tests/contract/event-dictionary.test.ts` 2개 테스트가 `npm test` 2회 모두 통과했다. 코드를 읽어 보니 PRD v3 표를 직접 파싱해 12종 이름과 키 순서를 대조하고, `EVENT_DICTIONARY`와도 대조한다. 서버 7종 중 5종(signup·place_saved·friend_connected·share_link_opened·places_imported)은 라우트가 아니라 서비스 함수를 직접 부른다. 라우트 쪽 배선은 M1~M5 API 테스트와 이번 E2E(signup_completed·friend_connected·share_link_opened·checkin_completed가 실제 HTTP 경로로 기록됨)가 덮는다.

## 6. 인수 기준 (M6 완료 조건)

| 조건 | 결과 | 근거 |
|---|---|---|
| `E2E REQ-01·REQ-02: …승격 모달` | 통과 | 2.0 회차 1·2 |
| `E2E REQ-03·REQ-04: …초대자 내 맛집` | 통과 | 2.0 회차 1·2 |
| `E2E REQ-05·REQ-06: …signup_completed ref=share` | 통과(약한 단언 있음, #3) | 2.0, 2.1 |
| `계측: 12종 이벤트가 각각 1개 이상 기록되고 속성 키가 사전과 같다` | 통과 | 5.3 |
| `REQ-10: release-held-visit 실행 시 visitCount 반영` | 통과 | `npm test` 2회 + 5.1 CLI 재현 |
| `req_trace.py` Must 누락 0·이벤트 누락 0 | 통과 | 1절 |
| `forbidden_scan.py` 위반 0 | 통과 | 1절 |
| 게이트 typecheck·lint·test·build | **test 간헐 실패** | 1절, #1 |
| 운영 가드 BE-M6-1 (a) | 통과 | 5.2 |
| 하이드레이션 #418(M5 6.1) | 운영 빌드 미재현 / dev 미검증 | 3절 |

## 7. 수정 요청

| # | 담당 | 파일:행 | 문제 | 수정 방법 | 재현 | 심각도 |
|---|---|---|---|---|---|---|
| 1 | frontend | `web/tests/fe/home-place.test.tsx:121` | `area_list_opened` 첫 이벤트를 passive effect가 돌기 전에 동기로 단언한다. 전체 2회 중 1회, 단독 3회 중 1회 실패해 `npm test` 게이트가 간헐적으로 빨간색이 된다(backend2가 본 1/274의 정체) | `await waitFor(() => expect(eventsNamed('area_list_opened')[0]).toMatchObject({...}))`로 감싼다. 같은 파일에서 `findBy…` 직후 effect 결과(trackSpy)를 동기로 단언하는 다른 곳도 같은 방식으로 점검한다 | `cd web && for i in 1 2 3 4 5; do npx vitest run tests/fe/home-place.test.tsx \| grep -E "Tests  \|×"; done` | Major(게이트 신뢰성) |
| 2 | frontend | `web/src/components/share/VisibilityScreen.tsx:31`, `:121` | 낙관적 갱신으로 PATCH 응답 전에 `내 맛집 지도 링크 만들기`가 켜진다. 누르면 403 VISIBILITY_NOT_LINK가 나고, '링크 공개'가 선택된 화면에 "링크 공개로 바꾸면 만들 수 있어요" 토스트가 뜬다 | 버튼 `disabled`에 `saving`을 더한다(`current !== 'link' \|\| linking \|\| saving`). 또는 서버가 확인한 값 기준으로 활성화한다 | 4절 탐침: PATCH `/api/me/visibility`를 1.5초 지연 → 링크 공개 → 즉시 링크 만들기 | Minor |
| 3 | frontend | `web/tests/e2e/share-link-signup.spec.ts:20-25` | (a) `check()` 뒤 PATCH 응답을 기다리지 않고 클릭해 #2 경쟁 조건으로 간헐 실패할 수 있다. (b) navigator.share를 지운 뒤 대체 경로의 화면 결과(복사 토스트 "링크를 복사했어요" 또는 `공유 링크` 입력칸)를 단언하지 않는다. 비회원이 API 응답 url로 이동하므로, 화면이 건네는 링크가 틀려도 통과한다 | (a) `Promise.all([page.waitForResponse(/\/api\/me\/visibility/), check()])`. (b) 클릭 뒤 토스트 또는 입력칸 중 하나가 보이는지 단언하고, 입력칸이면 그 value가 `data.url`과 같은지 확인한다(headless에서 어느 쪽이 나오는지 한 번 보고 고정) | 코드 대조 + 4절 | Minor |

권장(비차단): checkin-promotion에서 REQ-01 AC-1 '영수증 촬영' 선택지가 함께 보이는지 단언하기. invite-friend-area에서 REQ-04 AC-4(처음 5곳 이하, `더 보기`) 단언하기.

원래 요청 경로는 담당자에게 직접 보내는 것이다. 이번에는 리더 지시에 따라 이 보고서로 넘긴다. 같은 내용을 frontend에 전달해 주기 바란다.

## 8. 리더 판단 항목

- L-1: M5 6.1의 #418은 운영 빌드 E2E 2회(수집기 양성 확인됨)와 dev 부분 흐름에서 재현되지 않았다. dev 전체 흐름은 dev 서버 재컴파일 때문에 돌리지 못했다. '미재현으로 종료'할지, dev 확인을 다시 시도할지(예: `next build` 후 `NODE_ENV=development`가 아닌 React 개발 빌드를 쓰는 방식, 또는 사람이 브라우저로 확인) 정해 달라.
- L-2: E2E 콘솔 수집기는 실패시키지 않는다(설계 의도). 회귀 자산으로 남기려면 `pageerror`·HYDRATION만이라도 테스트를 실패시키는 편이 낫다. 기대한 4xx 리소스 로그도 console error로 잡히므로 `console`은 지금처럼 기록만 하는 안을 제안한다.
- L-3: `.env`에 `DEPLOY_ENV="local"`이 들어 있다. backend 실측에 따르면 이 파일이 운영 이미지에 따라가면 가드가 풀린다(DEPLOY.md 1절에 경고만 있음). fail-closed를 코드로 지키려면 `DEPLOY_ENV`를 `.env`가 아니라 `.env.local`(또는 playwright env와 dev 스크립트)에만 두는 방안이 있다. 운영 절차로 둘지 구조로 막을지 정해 달라. 이 .env 동작은 내가 다시 재현하지 않았다.
- L-4: ESLint ignores에 `.next-e2e`만 있다. 다른 distDir(예: 디버그용 dev 빌드)이 생기면 lint가 깨진다. `.next*/**`로 넓힐지 판단해 달라(내 산출물은 지웠다).
- 참고: 프로세스 목록에 다른 세션이 남긴 대기 셸 2개(pid 82704, 82779, `until ! pgrep -f "playwright test"…` 루프, 출력 대상 `tasks/b6yvfv0pc.output`)가 있다. 내 것이 아니라 건드리지 않았다. 부하는 거의 없다.

## 9. 미검증

- dev 모드 전체 흐름에서의 하이드레이션 메시지(3절, 환경)
- 운영 가드 b·c·d·e 중 (a)·e·대소문자 외 항목(기동 허용 경로, instrumentation 위반 3건)은 backend 실측 인용
- `.env`가 운영 이미지에 따라갈 때 가드가 풀리는 동작(L-3, backend 실측 인용)
- Postgres 동시성(DEPLOY.md 3.1, SQLite에서는 재현 불가)

## 10. 정리

- 띄운 서버: dev 3131, start 3132, 가드 탐침 3133(곧바로 종료). 모두 종료했고 31xx LISTEN 없음을 확인했다.
- web/에 남긴 것: `.next`(npm run build 산출물), `.next-e2e`·`prisma/e2e.db`(E2E가 매번 다시 만드는 산출물). `.next-qa-dev`는 지웠다.

## 11. 판정

**수정 필요.** E2E 3종(2/2), BE 몫(보류 해제, 계약 테스트, 운영 가드), build, typecheck, lint, 금지 스캔, 추적은 통과다. 다만 `npm test` 게이트가 #1 때문에 간헐적으로 실패하므로 M6 통과로 닫을 수 없다. #1을 고치면 재검사는 `npm test` 2회와 해당 파일 5회 반복으로 한다. #2·#3은 Minor라 같이 고치기를 권하지만 통과를 막지는 않는다.

---

## 12. 재검사 (2026-11-23 22:30~23:05 KST, qa2) — 수정 필요 (Major 1)

- 입력: `_workspace/03_frontend-dev_M6.md` 8절, `_workspace/03_backend-dev_M6.md` 6절(22:27), 결정 QA-M6-L1~L4(`00_user_decisions.md:38-41`)
- 반복 횟수: 처음 지시는 npm test 3회, e2e 2회였다. 도중에 리더 지시(사용자 요청)가 와서 **각 1회**로 줄였다. npm test는 그때 이미 2회째가 끝나 3회째가 돌고 있었고, 그 3회째까지 마친 뒤 멈췄다. e2e는 1회만 돌렸다. **E2E 간헐성은 미검증**이다.
- 로그: `/private/tmp/claude-501/-Users-nelcome-Downloads-a-go-to-place/5f06db0b-52f1-45bc-ad9e-94db848229a6/scratchpad/recheck/`(`vitest{1,2,3}.log`, `e2e1.log`, `summary.log`, `summary2.log`, `build_plain.log`, `build_local.log`). L-2 탐침은 `.../scratchpad/qa/probe2/l2.spec.ts`, 로그는 `.../scratchpad/qa/probe_l2.log`
- `prisma/dev.db` md5는 시작과 끝 모두 `edc817e7b216f7ed338b426f8e4bffb1`. 실행 뒤 31xx LISTEN 없음, next·playwright·vitest 프로세스 없음

### 12.1 이전 수정 요청 해소 여부

| # | 결과 | 근거 |
|---|---|---|
| 1 home-place.test.tsx:121 | **해소**(그 자리만) | 121-124행이 `waitFor`로 바뀌었다. npm test 3회 모두 home-place 실패 0건. 단, 같은 원인의 단언이 다른 파일에 남아 있다(12.3 #4) |
| 2 VisibilityScreen.tsx:121 | **해소** | `disabled={current !== 'link' \|\| linking \|\| saving}`. 새 테스트 `share-m5.test.tsx:117`은 PATCH를 붙잡아 둔 채로 버튼 비활성과 POST 0건을 확인한다. frontend2는 수정을 되돌리면 이 테스트가 실패하는 것까지 확인했다 |
| 3 share-link-signup.spec.ts | **해소** | (a) PATCH 응답을 `Promise.all`로 기다리고 `ok()`를 단언한다. POST도 메서드로 거른다. (b) 토스트 `or` 입력칸이 보이는지 단언한다. 입력칸이면 `inputValue() == data.url`, 토스트면 클립보드 권한을 준 뒤 읽은 값 `== data.url`이다. 비회원은 화면이 건넨 `handed`로 이동한다. 화면이 틀린 링크를 건네면 실패하므로 거짓 통과 경로가 없다 |
| 권장 2건 | 반영 | checkin `영수증` 버튼 단언(23행, 화면 문구가 '영수증'이라 맞음), invite `:scope > li` 1~5개(27-29행) |

### 12.2 리더 결정 반영 확인

- **L-1**: 문서로만 처리했다. M6에서는 '미재현'으로 닫는다. dev 모드는 미검증으로 남긴다(9절).
- **L-2 (helpers.ts:35, 57-67)**: 서버 없이 `page.setContent`로 탐침 6개를 돌렸고 모두 기대대로였다.

  | 탐침 | 기대 | 결과 |
  |---|---|---|
  | P1 잡히지 않은 예외(pageerror) | 실패 | ✘ `[e2e-console FATAL] pageerror … QA_PROBE uncaught` |
  | P2 console.error `Minified React error #418` | 실패 | ✘ HYDRATION FATAL |
  | P3 console.error "A tree hydrated but…"(dev 문구) | 실패 | ✘ HYDRATION FATAL |
  | P4 `reportError(#418)` | 실패 | ✘ HYDRATION FATAL(pageerror) |
  | P5 console.error 403 리소스 | 통과(기록만) | ✓ |
  | P6 두 번째 컨텍스트에 `watchConsole(ctx, consoleIssues)`, 그 안의 pageerror | 실패 | ✘ (비회원 컨텍스트도 판정 대상) |

  실패 메시지는 `pageerror·하이드레이션 오류가 있으면 실패(QA-M6-L2)`이고 fixture 정리 단계(67행)에서 테스트를 실패시킨다. 실제 E2E 1회에서는 FATAL·`[e2e-console]` 출력이 0건이었다.
- **L-3 (runtime-guard.ts:39-44, next.config.ts:10-19)**
  - `.env`·`.env.example`에는 DEPLOY_ENV가 주석으로만 남아 있다. 정규식 `^\s*(export\s+)?DEPLOY_ENV\s*=`이 주석 줄에는 걸리지 않는다.
  - E2E 경로: webServer env `DEPLOY_ENV: 'local'`로 build·start 모두 통과했다(e2e 1회 3 passed).
  - 로컬 경로: `npm run build:local` exit 0("Compiled successfully in 21.3s").
  - plain `npm run build`는 의도대로 exit 1이다. 메시지는 `Error: [dasigam] AUTH_DEV_LOGIN=true: 운영(NODE_ENV=production, DEPLOY_ENV가 local·qa 아님)에서 dev 로그인을 켤 수 없다 (DEPLOY.md 1절)`.
  - 검사는 `NODE_ENV=production`일 때만 하므로 `npm run dev`·vitest에는 영향이 없다(npm test 통과).
  - `.env.production.local` 거부는 backend 실측 인용이다(재현하지 않음).
- **L-4 (eslint.config.mjs:17)**: `.next*/**`. lint exit 0, 출력 0줄. `.next`·`.next-e2e`가 모두 있는 상태에서 확인했다.

### 12.3 게이트

| 검사 | 결과 |
|---|---|
| npm test 1회차 | Test Files 32 passed (32), Tests 276 passed (276) |
| npm test 2회차 | 32/32, 276/276 |
| npm test 3회차 | **Test Files 1 failed \| 31 passed (32), Tests 2 failed \| 274 passed (276)**, 5:23 |
| test:e2e 1회 | 3 passed (3.3m), 8.1s / 7.1s / 10.0s, EXIT=0, 콘솔 출력 0건. 간헐성 미검증 |
| typecheck | exit 0 |
| lint | exit 0, 출력 없음 |
| build:local | exit 0 |
| plain build | exit 1(의도된 가드) |
| forbidden_scan src prisma scripts | 168개 파일, 위반 0건 |
| forbidden_scan tests(참고) | 4건. 모두 "없어야 한다·거부한다"를 단언하는 테스트라 오탐이다(events.test.ts:66, home.test.ts:102·261·310) |

3회차 실패 원문:

```
 FAIL  tests/fe/records-pick.test.tsx > S-05 기록 탭 > REQ-02 AC-4·AC-5: 장소별 1행, 내 맛집/한 번 다녀온 곳/방문 0회인 곳 묶음과 "N회 방문 · 최근 MM.DD"
AssertionError: expected "vi.fn()" to be called with arguments: [ 'list_viewed', …(1) ]
Number of calls: 0
 ❯ tests/fe/records-pick.test.tsx:123:22
 FAIL  tests/fe/records-pick.test.tsx > S-05 기록 탭 > REQ-09 AC-1: 컬렉션 상세에서 넣기·빼기, 항목도 "N회 방문" 형식
AssertionError: expected "vi.fn()" to be called with arguments: [ 'list_viewed', …(1) ]
Number of calls: 0
 ❯ tests/fe/records-pick.test.tsx:173:22
```

원인은 #1과 같다. `RecordsScreen.tsx:55-58`, `CollectionDetailScreen.tsx:33-36`은 `list_viewed`를 `useEffect`에서 보낸다. 테스트는 `findBy…` 직후 effect를 기다리지 않고 동기로 단언한다. 같은 패턴을 훑어보니 아래 4곳이다. click 핸들러에서 바로 보내는 이벤트(checkin_started, external_map_opened)는 동기라 괜찮다.

- `tests/fe/records-pick.test.tsx:123` (my_record) — 3회차에서 실패
- `tests/fe/records-pick.test.tsx:148` (collection) — 이번에는 통과, 같은 위험
- `tests/fe/records-pick.test.tsx:173` (collection) — 3회차에서 실패
- `tests/fe/share-m5.test.tsx:172` (friend_map, `FriendMapScreen.tsx:24-26`의 effect) — 이번에는 통과, 같은 위험

### 12.4 수정 요청

| # | 담당 | 파일:행 | 문제 | 수정 방법 | 재현 | 심각도 |
|---|---|---|---|---|---|---|
| 4 | frontend | `web/tests/fe/records-pick.test.tsx:123`, `:148`, `:173`, `web/tests/fe/share-m5.test.tsx:172` | effect에서 보내는 `list_viewed`를 동기로 단언한다(#1과 같은 원인). 전체 3회 중 1회에서 2건이 실패해 `npm test` 게이트가 여전히 간헐적으로 빨간색이다 | 네 곳 모두 `await waitFor(() => expect(trackSpy).toHaveBeenCalledWith('list_viewed', {...}))`로 감싼다. `tests/fe/`에서 `findBy…` 다음 줄에 effect로 나가는 이벤트를 동기로 단언하는 곳이 더 없는지 같이 훑는다 | `cd web && npm test`를 반복 실행한다. 3회 중 1회 재현됐다. 파일 단독은 `for i in 1 2 3 4 5 6; do npx vitest run tests/fe/records-pick.test.tsx tests/fe/share-m5.test.tsx \| grep -E "Tests  \|×"; done` | Major(게이트 신뢰성) |

### 12.5 판정

**수정 필요(Major 1: #4).** #1~#3, 권장 2건, L-2·L-3·L-4는 해소되었고 실측도 맞는다. E2E 1회, typecheck, lint, build:local, forbidden_scan은 통과다. `npm test` 3회 중 1회가 #1과 같은 원인으로 다른 파일에서 실패하므로 게이트를 통과로 닫을 수 없다. #4를 고친 뒤 재검사는 npm test 1회와 해당 두 파일 단독 반복 실행으로 하겠다(반복 횟수는 리더가 정해 주기 바란다).

### 12.6 미검증(재검사분)

- E2E 간헐성(1회만 실행, 리더 지시)
- `.env.production.local`에 DEPLOY_ENV가 있을 때 거부되는 동작(backend 실측 인용)
- dev 모드 하이드레이션(L-1에 따라 최종 보고서로 넘김)

---

## 13. #4 재검사 및 M6 최종 판정 (2026-12-14)

- 대상: `web/tests/fe/records-pick.test.tsx:123, 148, 173`, `web/tests/fe/share-m5.test.tsx:172` (모두 `await waitFor(...)` 적용 확인)
- 실행 결과:
  - `npx vitest run tests/fe/records-pick.test.tsx tests/fe/share-m5.test.tsx` 5회 연속 실행 → 5/5 통과
  - `npm test` 전체(32개 파일, 276개 테스트) → 통과 (exit 0)
  - `npm run build:local` → 통과 (exit 0)
  - `tsc --noEmit` / `npm run -s lint` → 통과 (exit 0)
  - `forbidden_scan.py src prisma scripts` → 168개 파일 위반 0건
  - `req_trace.py` → Must 7/7, 이벤트 12/12
- **최종 판정: M6 통과 (`done`)**
