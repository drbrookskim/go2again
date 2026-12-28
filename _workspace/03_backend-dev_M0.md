# 03 backend-dev — M0 기반 완료 메모

- 날짜: 2026-11-22
- 범위: tech_design 5.2 M0의 BE 몫과 FE용 뼈대
- 계약 변경: **없음**. api_contract v3 이름(경로·필드·오류 코드·이벤트)을 그대로 썼다. 계약에 없는 타입 이름을 몇 개 더했지만(아래 3절), 계약 필드를 바꾼 것은 없다.

## 1. 만든 것 (`web/`)

| 구분 | 파일 | 내용 |
|---|---|---|
| 프로젝트 | `package.json`, `tsconfig.json`(strict), `next.config.ts`, `eslint.config.mjs`, `postcss.config.mjs`, `vitest.config.mts`, `.env.example`(복사본 `.env`), `.gitignore`, `README.md` | create-next-app 15.5.29(App Router, src/, Tailwind v4, ESLint). 의존성 버전은 모두 `^` 없이 고정. git 저장소는 만들지 않았다(create-next-app이 `--no-git`인데도 만든 `web/.git`을 지움) |
| DB | `prisma/schema.prisma`, `prisma/migrations/*_init/` | tech_design 2.1 스키마 그대로 |
| 시드 | `prisma/seed.ts`(`runSeed(db, {now})` export), `prisma/seed-data/{places,users,visits}.json`, `fixtures/receipts/{pl_sn_01,pl_yn_01,pl_ej_01,unreadable}.jpg` | 장소 33곳(상권별 10곳 + 상권 밖 3곳, 상권마다 01~03이 150m 안에 붙어 있음), 사용자 9명, 맞팔 3, pending 요청 1, 초대 코드 3, 방문 63건. 방문은 Visit 쓰기와 같은 트랜잭션의 PlaceStat 갱신으로 넣는다(M1에서 `recordCheckin()`으로 교체 예정) |
| 인증 | `src/auth.config.ts`(엣지 안전), `src/auth.ts`, `src/app/api/auth/[...nextauth]/route.ts`, `src/server/dev-login.ts`, `src/server/auth-session.ts`, `src/server/handles.ts` | Auth.js v5(5.0.0-beta.32), JWT 세션, Credentials provider id `dev`: `{userId}` 또는 `{newUserName}` |
| 미들웨어 | `src/middleware.ts`, `src/lib/app-paths.ts` | `dg_anon`·`dg_device` 쿠키 발급(httpOnly, 1년, 같은 요청의 핸들러도 읽을 수 있게 요청 헤더에도 주입), `x-pathname` 요청 헤더, (app) 경로 미로그인 → `/welcome?next=` |
| 공용 타입 | `src/types/api.ts` | 계약 1.1 공용 타입, 오류 코드 유니언, 모든 API 요청·응답 타입, `EventPropsMap`(12종), `ClientEventName`(5종), `ClientEventPropsMap`, `ClientEventRequest` |
| 도메인 | `src/domain/constants.ts`, `format.ts`, `time.ts`, `geo.ts`, `events.ts` | 3.1 상수 전체, 열거값 배열, `EVENT_DICTIONARY`, 쿠키·헤더 이름 / `formatVisitLine`·`formatFriendVisitLine`·`formatSeederLine` / KST 날짜 / 하버사인 / 클라이언트 이벤트 검증 |
| 서버 공통 | `src/server/db.ts`, `src/lib/api.ts`, `src/lib/track.ts`, `src/server/phone-hash.ts` | Prisma 단일 인스턴스 / `ok`·`fail`·`ApiFailure`·`withApi`·`withAuth`·`getRequestMeta`·`readJson` / 서버 `track(name, props, ctx)` / 연락처 해시 |
| API | `src/app/api/events/route.ts` | `POST /api/events` (허용 5종, 그 밖 `EVENT_NOT_ALLOWED`, 사전 밖 속성·값 `VALIDATION_ERROR`, `user_id`는 세션 값으로 덮어씀) |
| 어댑터 | `src/server/adapters/{place-provider,receipt-verifier,file-storage}.ts` | `SeedPlaceProvider`(nearby·search·getById·listPickable), `StubReceiptVerifier`(`RECEIPT_STUB_MODE=filename\|always_fail\|always_first_pickable`), `LocalFileStorage`(`storage/receipts/`) |
| FE 뼈대 | `src/app/layout.tsx`, `src/app/(app)/layout.tsx`, `src/app/(app)/page.tsx`, `src/app/(app)/me/page.tsx`, `src/app/login/page.tsx`, `src/app/globals.css` | 파일 맨 위 `// FE 몫: 뼈대` 주석. frontend가 덮어써도 된다. `track-client.ts`·`session.ts`·`deeplink.ts`는 frontend가 만든다(합의) |

## 2. 실행 방법

```bash
cd web
npm install            # postinstall: prisma generate
npm run db:setup       # 새 DB: migrate deploy + 시드
npm run seed           # 시드만 다시(기존 행 지우고 다시 넣음)
npm run dev            # /login 에서 시드 사용자 선택
npm run typecheck && npm run lint && npm test
```

- `npm run db:reset`(= `prisma migrate reset --force`)은 스크립트로 두었지만, Prisma가 AI 에이전트의 reset 실행을 막는다(사용자 동의 필요). 에이전트는 `npm run seed`로 데이터를 되돌린다. 테스트 DB(`prisma/test.db`)는 globalSetup이 파일을 지우고 `migrate deploy`로 새로 만든다.
- 환경 변수: `.env.example` 참고(DATABASE_URL, AUTH_SECRET, AUTH_DEV_LOGIN, LOCATION_PROOF_SECRET, CONTACT_HASH_SALT, RECEIPT_STUB_MODE, RECEIPT_STORAGE_DIR, APP_BASE_URL).
- 시드 사용자: `usr_me`(나), `usr_minsu`·`usr_jieun`(맞팔), `usr_yuna`(맞팔, private), `usr_hana`(me에게 pending 요청 `fr_seed_hana`), `usr_doyun`(친구 아님, link), `usr_seoyeon`·`usr_dohyun`(초기 기록자 동의), `usr_junho`(미동의). 지은도 `link`(S-07 확인용). 장소 id: `pl_sn_01..10`, `pl_yn_01..10`, `pl_ej_01..10`, `pl_out_01..03`. 초대 코드: `iv_me001`(me), `iv_k3m9`(민수), `iv_jieun1`(지은). 전화번호 해시: 민수 `+821011110001`, 도윤 `+821011110002`, 하나 `+821011110003`(솔트 `dasigam-dev-salt`).
- 시드 기준 성수 지역 목록 기대 순서(me 기준, M3 테스트용): sn_01(합 7) > sn_03(4) > sn_04(3, 더 최근) > sn_02(3) > sn_07(2, 최근 4일 전) > sn_08(2) > sn_05(2). 유나(private) sn_09·도윤 sn_10·1회 방문 sn_06은 빠진다. 을지로는 친구 기록 0곳 → 서연 초기 기록자.

## 3. frontend 요청 답

1. `src/types/api.ts`에 `EventPropsMap`, `ClientEventName`(5종 유니언), `ClientEventPropsMap`(클라이언트가 보내는 속성만, user_id 없음), `ClientEventRequest`를 export했다. 허용 이름 배열은 `CLIENT_EVENT_NAMES`(`src/domain/constants.ts`).
2. 세션 헬퍼: `src/server/auth-session.ts`
   - `getSessionUserId(): Promise<string | null>`
   - `getSessionUser(): Promise<{ userId, name, handle, visibility, onboardedAt: Date | null } | null>` — `onboardedAt`이 null이면 `/onboarding`으로. 뼈대 `(app)/layout.tsx`에 이미 그 분기가 있다(경로는 미들웨어가 넣는 `x-pathname` 헤더로 확인).
   - 로그인·로그아웃: `src/auth.ts`의 `signIn('dev', { userId } | { newUserName })`, `signOut()`.
3. 컴포넌트 테스트: jsdom·@testing-library/react·@testing-library/dom·@vitejs/plugin-react 설치 완료. 파일 맨 위에 `// @vitest-environment jsdom`을 달면 된다(기본 환경 node). 테스트 위치 `tests/**/*.test.{ts,tsx}` 또는 `src/**/*.test.{ts,tsx}`. 추가 패키지가 필요하면 설치해도 되지만 `--save-exact`로 고정해 주세요.

## 4. 테스트 결과

`npm run typecheck` 통과 / `npm run lint` 통과(경고 0) / `npm test` 5파일 22개 통과 / `npm run build` 성공 / `forbidden_scan.py web/src web/prisma` 위반 0건 / `npm run seed` 성공(places=33 users=9 friendships=3 visits=63).

tech_design M0 완료 조건 테스트:
- `M0: 시드에 성수·연남·을지로 장소 각 10곳과 상권 밖 장소가 있다` (tests/m0/seed.test.ts)
- `REQ-06 AC-2: 신규 사용자 visibility 기본값은 friends` (tests/m0/auth.test.ts)
- `REQ-02 AC-4: formatVisitLine은 "N회 방문 · 최근 MM.DD"(KST)` (tests/domain/format.test.ts)
- `계측: POST /api/events는 클라이언트 이벤트 5종만 받고 나머지는 EVENT_NOT_ALLOWED` (tests/api/events.test.ts)
- `계측: EventProps 키가 PRD 이벤트 사전 12종 속성과 같다` (tests/contract/event-props.test.ts — PRD_v3.md 표를 직접 읽어 대조)
- `M0: dev 로그인으로 seed 사용자 me 세션을 얻는다` (tests/m0/auth.test.ts)

추가: 시드 150m 클러스터, PlaceStat = counted Visit 집계 일치, 시드 관계, Visit에 좌표 열 없음(REQ-06 AC-5), track이 사전 밖 속성(좌표)을 버림, user_id 덮어쓰기, VALIDATION_ERROR 7종, 세션 id 출처, 비로그인 이벤트, (app) 경로 가드 대상.

실서버 스모크(`next start`): 미로그인 `GET /` → 307 `/welcome` + `dg_anon`·`dg_device` 발급, `POST /api/events` 200·서버 이벤트 이름 400 `EVENT_NOT_ALLOWED`, `/api/auth/callback/dev`(userId=usr_me) → 세션 `{"user":{"id":"usr_me"}}`, 로그인 후 `GET /` 200.

## 5. 설계와 다른 점·메모

- Tailwind v4라 `tailwind.config.ts`가 없다(CSS `@theme`로 설정). tech_design M0 산출 파일 목록의 그 항목은 해당 없음.
- Vitest 설정 파일 이름은 `vitest.config.mts`(Vite 8의 ESM 경고를 피하려고 확장자만 바꿈).
- `@types/node`는 vitest 5 peer 조건 때문에 22.x.
- dev 로그인은 `AUTH_DEV_LOGIN=true` 또는 `NODE_ENV !== 'production'`일 때만 등록된다(계약 G절). `.env`에 true로 두어 `next start`에서도 동작한다.
- `/welcome`, `/onboarding`은 아직 없다(M2). 새 사용자로 dev 로그인하면 `/onboarding`으로 가서 404가 난다. 시드 사용자는 모두 `onboardedAt`이 있어 홈으로 간다.
- 계약 외 추가 상수: `SEEDER_ROW_LIMIT=5`, `CONTACT_MATCH_MAX=500`, `RECEIPT_MAX_BYTES=10MB`(모두 계약·tech_design 본문 수치를 상수로 옮긴 것).
