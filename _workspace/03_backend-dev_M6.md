# 03 backend-dev — M6 통합·계측 정합·운영 스크립트 완료 메모 (BE 몫)

- 날짜: 2026-11-23(사용량 한도로 멈췄다가 이어서 끝냄). 2·4절은 21:09에 갱신(BE-M6-1 반영, 중단 후 backend2가 재검사)
- 범위(리더 배정): ① friends.test.ts AC-6 확인 ② 보류 체크인 해제 스크립트(Q-02) ③ 이벤트 사전 계약 테스트 ④ 배포 점검 문서와 AUTH_DEV_LOGIN 운영 가드 ⑤ README
- 계약 변경: **없음**. E2E 3종(Playwright)은 QA 주도라 BE 몫이 아니다.

## 1. 한 것

| 항목 | 파일 | 내용 |
|---|---|---|
| ① AC-6 라우트 목록 | `tests/api/friends.test.ts` | 기대 목록에 `friends/[userId]/places`(M5 친구 지도, 검색 아님)를 넣었다. M5 때 이미 고쳤고 이번 전체 실행에서도 통과 |
| ② 보류 해제 | `src/server/services/held-release.ts`, `scripts/release-held-visit.ts`, `package.json` `jobs:release-held` | `releaseHeldVisit(visitId, {dryRun})`: held → counted로 바꾸고, 그 사용자·장소 PlaceStat을 counted 방문 전체로 다시 계산한다(visitCount·lastVisitedAt). 담기 `pickedAt`은 유지한다. 2회 문턱을 넘으면 `promoted: true`. `checkin_completed`를 1회 기록한다(아래 해석). held가 아니거나 없는 visit은 오류이고 상태를 바꾸지 않는다. CLI는 `--list`(보류 목록), `<visitId> [--dry-run]` |
| ③ 이벤트 사전 계약 | `tests/contract/event-dictionary.test.ts` | 시드 DB에서 12종을 실제 경로로 한 번씩 발생시킨다. 클라이언트 5종은 `POST /api/events`, 서버 7종은 온보딩·체크인 2회(counted·held)·저장·초대 수락·공개 지도·담기. 그 뒤 ⓐ 12종이 모두 1개 이상 ⓑ 사전 밖 이름 없음 ⓒ 모든 행의 props 키 순서가 PRD v3 3절 표와 `EVENT_DICTIONARY`(= `types/api.ts` `EventPropsMap`, M0 계약 테스트가 타입 고정)와 같음 ⓓ 서버 기록 이벤트의 user_id·link_owner_id를 서버가 채움을 확인한다 |
| ④ 운영 가드 | `src/server/runtime-guard.ts`, `src/instrumentation.ts`, `next.config.ts`, `src/server/dev-login.ts`, `.env(.example)` `DEPLOY_ENV` | 아래 2절(BE-M6-1 기준, fail-closed) |
| ④ 배포 문서 | `web/DEPLOY.md` | 1 운영 가드, 2 환경 변수, 3 Postgres 전환 절차와 동시성 주의(m1-1 후속 표 + 스테이징 확인 항목), 4 연락처 솔트(공개 값인 이유, 바꾸면 안 되는 이유)·속도 제한·`ContactMatchLog` 정리, 위치 로그 주의, 영수증 삭제 잡 하루 1회 스케줄과 버킷 수명 주기, 5 보류 해제·신고 라벨 운영 절차, 6 배포 직전 확인 |
| ⑤ README | `web/README.md` | npm install → db:setup → (seed) → dev, dev 로그인(화면·API), 시드 계정·장소·초대 코드·연락처 번호·기대 정렬, 스크립트 표(jobs 2종 포함), 폴더, 지켜야 할 것 |

## 2. 운영 가드 (AUTH_DEV_LOGIN) — BE-M6-1 반영

> 갱신: 2026-11-23 21:09. 이전 backend가 BE-M6-1을 코드에 반영하던 중 중단되어 backend2가 이어받아 대조·재검사했다.

- **'운영'의 기준(리더 결정 BE-M6-1, fail-closed):** `NODE_ENV=production`이면 운영으로 본다. `DEPLOY_ENV`가 정확히 `local` 또는 `qa`일 때만 예외다. 값이 없거나 비었거나 다른 값(`production`, 오타, `Local` 같은 대소문자 차이 포함)이면 운영이다. 이전 메모의 해석(`DEPLOY_ENV=production`일 때만 운영)은 폐기했다.
- 판정 함수는 `src/server/runtime-guard.ts` 하나다. `isExplicitNonProduction`, `isProductionDeploy`, `devLoginViolation`, `productionViolations`, `assertSafeRuntime`이 있다.
- 검사는 두 곳에서 한다.
  - `next.config.ts`: 운영인데 `AUTH_DEV_LOGIN=true`면 설정을 읽는 순간(build·start) 오류를 내고 exit 1로 끝난다.
  - `src/instrumentation.ts`: 운영이면 `productionViolations`를 검사한다(AUTH_DEV_LOGIN, AUTH_SECRET·LOCATION_PROOF_SECRET 32자 이상이고 개발 기본값이 아닐 것, SQLite DATABASE_URL 금지). 위반이면 오류를 남기고 `process.exit(1)`.
- `src/server/dev-login.ts` `isDevLoginEnabled`: 운영이면 env 값과 상관없이 false다. 예외 환경(local·qa)에서는 `AUTH_DEV_LOGIN=true`일 때만 켜지고, development·test에서는 항상 켜진다.
- 대조 결과: runtime-guard, next.config, instrumentation, dev-login, `.env.example`, `.env`, README 2절, DEPLOY.md 1·2·6절, `playwright.config.ts`(E2E는 `DEPLOY_ENV=local`)가 모두 새 기준과 맞는다. backend2는 DEPLOY.md만 고쳤다.
  - 1절 체크리스트에 한 줄 추가: 로컬 `.env`(`DEPLOY_ENV=local`)를 운영 이미지에 넣지 말 것. Next는 `.env`를 자동으로 읽는다. 그래서 이 파일이 따라가면 운영 환경 변수에 DEPLOY_ENV를 빠뜨려도 local로 읽혀 가드가 풀린다. `@next/env` `loadEnvConfig`로 실측해 보니 프로세스에서 DEPLOY_ENV를 unset해도 `.env`를 읽은 뒤 값이 `"local"`이었다. 프로세스 env에 값이 있으면 `.env`보다 우선한다.
  - 1절 실측 표에 `DEPLOY_ENV=production` 행을 넣고, 허용 행을 `local 또는 qa`로 넓혔다.
- 실측(2026-11-23 21:0x, 새 빌드 `.next`, 포트 3121~3125, 실측 뒤 모두 종료하고 포트가 비었음을 확인함):

| # | 조건(`next start`, NODE_ENV=production) | 결과 |
|---|---|---|
| a | AUTH_DEV_LOGIN=true, DEPLOY_ENV 빈 값(`.env`의 local을 덮음) | exit 1, `Error: [dasigam] AUTH_DEV_LOGIN=true: 운영(NODE_ENV=production, DEPLOY_ENV가 local·qa 아님)에서 dev 로그인을 켤 수 없다 (DEPLOY.md 1절)` |
| b | AUTH_DEV_LOGIN=true, DEPLOY_ENV=local | 기동, `/login` 200 |
| c | AUTH_DEV_LOGIN=true, DEPLOY_ENV=qa | 기동, `/login` 200 |
| e | AUTH_DEV_LOGIN=true, DEPLOY_ENV=production | exit 1, a와 같은 메시지 |
| d | AUTH_DEV_LOGIN=false, DEPLOY_ENV 빈 값, AUTH_SECRET=short(그 밖은 `.env`) | instrumentation이 위반 3건(AUTH_SECRET, LOCATION_PROOF_SECRET, DATABASE_URL)을 출력한 뒤 exit 1 |

- QA E2E 경로: `playwright.config.ts` webServer가 `DEPLOY_ENV=local`, `AUTH_DEV_LOGIN=true`로 `next build && next start`를 실행한다. b와 같은 조건이라 막히지 않는다. 별도 distDir `.next-e2e`와 `prisma/e2e.db`는 건드리지 않았다(실측 중 QA E2E가 3130에서 돌고 있었다).

## 3. 해석·결정 메모

- **보류 해제 때 `checkin_completed` 기록**: TD-13은 보류 중에 `checkin_held`만 남긴다. 해제는 그 체크인이 '저장된 체크인'이 되는 순간이고, K-01이 `checkin_completed`로 세기 때문에 해제 때 1회 기록한다. `visit_count`·`is_promoted`는 해제 후 값이다. 기록하지 않기로 바꾸려면 한 줄만 지우면 된다.
- **해제 후 재계산**: PlaceStat을 counted 방문 전체로 다시 센다(증가가 아님). 시간이 지나 다른 counted가 생겼어도 정확하다.
- **Postgres 동시성**: 보류 판정(4시간·기기)은 동시 요청에서 둘 다 counted가 될 수 있다. DEPLOY.md 3.1에 Serializable 재시도 또는 `(userId, placeId)` advisory lock을 조치로 적고 스테이징 확인 항목으로 남겼다. 코드는 바꾸지 않았다(SQLite에서는 재현되지 않음).

## 4. 전체 검사 결과 (2026-11-23 21:09 갱신, web/, 중단 후 backend2가 재검사)

| 검사 | 결과 |
|---|---|
| `tsc --noEmit`(= typecheck) | 통과(exit 0) |
| `eslint .`(= lint) | 통과(출력 없음, exit 0) |
| `npm test`(vitest) | 1차: `Test Files 1 failed \| 31 passed (32)`, `Tests 1 failed \| 273 passed (274)`(339초). 출력을 tail로 잘라서 실패한 테스트 이름은 남지 않았다. 같은 시각에 QA E2E 빌드가 돌아 CPU가 붐볐다. 2차(전체 재실행): **32파일 274개 모두 통과**. 코드를 바꾸지 않은 재실행에서 통과했으므로 부하로 인한 간헐 실패(시간 초과)로 본다. 다시 나오면 이름을 확인해야 한다 |
| `npm run build` | 성공(exit 0) |
| `forbidden_scan.py src prisma scripts` | 168개 파일 위반 0건 |
| dev DB | 실측은 `GET /login`뿐이었고 테스트는 실행마다 따로 만드는 DB(`prisma/test-*.db`)를 쓴다. dev DB(`prisma/dev.db`)를 바꾸지 않아 시드를 다시 넣지 않았다 |

tech_design 5.2 M6의 BE 테스트 이름:
- `REQ-10: release-held-visit 실행 시 visitCount 반영` 있음
- `계측: 12종 이벤트가 각각 1개 이상 기록되고 속성 키가 사전과 같다` 있음
- 운영 가드 테스트(`tests/m6/runtime-guard.test.ts` 4개)는 BE-M6-1 기준이다. 미지정·production·오타·대소문자는 차단하고, local·qa는 허용하며, development는 허용한다.
- E2E 3종(`tests/e2e/*.spec.ts`)은 QA-M6-1에 따라 frontend가 작성하고 QA가 실행한다.

## 5. 남은 것·제안

- 실제 로그인 공급자(Q-04)가 없으면 운영 배포 뒤 아무도 로그인할 수 없다. DEPLOY.md 1절에 막는 항목으로 적었다.
- 영수증 OCR(Q-05)·S3 저장소 교체는 운영 전 결정이 필요하다.
- `ContactMatchLog` 정리 잡은 아직 없다. 하루치만 쓰므로 운영 정리 작업에 넣을 것을 제안한다.

## 6. 추가 반영: QA-M6-L3·L4 (2026-11-23 22:27, backend2)

리더 결정 QA-M6-L3·L4(`00_user_decisions.md`, qa2 L-3·L-4)를 반영했다. 계약 변경은 없다. frontend2 담당 파일(`tests/fe/home-place.test.tsx`, `src/components/share/VisibilityScreen.tsx`, `tests/e2e/*`)과 `playwright.config.ts`는 건드리지 않았다.

| 파일 | 변경 |
|---|---|
| `web/.env`, `web/.env.example` | `DEPLOY_ENV="local"` 줄을 지우고 주석으로 바꿨다(실행 명령에서만 준다, `.env*`에 두면 production에서 거부된다) |
| `web/package.json` | `build:local`, `start:local`(`DEPLOY_ENV=local next build/start`)을 추가했다. `dev`는 development라 가드 대상이 아니어서 그대로 두었다 |
| `web/src/server/runtime-guard.ts` | `envFileDeployEnvViolations(files, env)`를 추가했다. production에서 `.env*` 내용에 `DEPLOY_ENV=`(또는 `export DEPLOY_ENV=`) 줄이 있으면 위반이다 |
| `web/next.config.ts` | `.env`, `.env.local`, `.env.production`, `.env.production.local`을 읽어 위 검사를 하고, 기존 dev 로그인 검사와 함께 위반이면 throw한다 |
| `web/tests/m6/runtime-guard.test.ts` | `M6 QA-M6-L3: production에서 .env* 파일의 DEPLOY_ENV 줄은 거부하고, 저장소 .env.example에는 그 줄이 없다`를 추가했다(5개가 됨) |
| `web/eslint.config.mjs` | ignores의 `.next/**`·`.next-e2e/**`를 `.next*/**` 하나로 바꿨다(L4) |
| `web/README.md` 2절·스크립트 표, `web/DEPLOY.md` 1절·6절 | '.env를 운영 이미지에 넣지 말라' 항목을 구조적 조치 서술로 바꿨다. 로컬 스모크는 `build:local`·`start:local`로 한다. 로컬에서 그냥 `npm run build`를 돌리면 가드에 걸린다는 점도 적었다 |

확인한 것: `playwright.config.ts` webServer env에 `DEPLOY_ENV: 'local'`이 이미 있어 `next build`·`next start` 둘 다 예외가 적용된다. `.env`에 이제 DEPLOY_ENV 줄이 없어 새 `.env*` 검사에도 걸리지 않는다.

실측(포트 3121~3123, 끝난 뒤 312x 리스너와 next 프로세스가 없음을 확인함):

| # | 조건 | 결과 |
|---|---|---|
| 1 | `.env`만 있음(DEPLOY_ENV 없음, AUTH_DEV_LOGIN=true), `NODE_ENV=production next start` | exit 1: `Error: [dasigam] AUTH_DEV_LOGIN=true: 운영(NODE_ENV=production, DEPLOY_ENV가 local·qa 아님)에서 dev 로그인을 켤 수 없다 (DEPLOY.md 1절)` |
| 2 | `npm run start:local -- -p 3122` | 기동, `/login` 200 |
| 3 | 임시 `.env.production.local`에 `DEPLOY_ENV=local`(확인 직후 삭제) 후 `next start` | exit 1: `Error: [dasigam] .env.production.local: DEPLOY_ENV를 .env 파일에 두지 않는다. 실행 명령에서 명시한다(npm run start:local 등) (DEPLOY.md 1절)` |

검사 결과(web/):

| 검사 | 결과 |
|---|---|
| `npm run typecheck` | 통과(exit 0) |
| `npx eslint .` | 통과(출력 없음, exit 0) |
| `npx vitest run tests/m6/runtime-guard.test.ts` | 5개 통과 |
| `npm run build`(로컬 `.env`, DEPLOY_ENV 없음) | **의도한 실패** exit 1, 위 1번과 같은 메시지 |
| `npm run build:local` | 성공(exit 0) |
| `npm test` 전체 | 생략했다(frontend2 수정과 겹침, 리더 지시) |
| `forbidden_scan.py src prisma scripts` | 168개 파일 위반 0건 |
