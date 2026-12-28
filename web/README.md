# 다시감 web (MVP)

"별 다섯 개보다, 친구가 세 번 간 집." 재방문 기록으로 친구의 단골을 보는 모바일 웹이다.

- 스택: Next.js 15(App Router) + TypeScript strict + Prisma 6(SQLite, 운영은 Postgres) + Tailwind v4 + Auth.js v5(dev 로그인) + Vitest
- 설계: `../docs/design/tech_design.md`, API 계약: `../docs/design/api_contract.md`(이름·필드의 정본), 배포 점검: `DEPLOY.md`
- Node 20 이상(개발은 Node 24에서 확인)

## 1. 처음 실행

```bash
cd web
cp .env.example .env      # 처음 한 번. 로컬 값이 들어 있다
npm install               # postinstall이 prisma generate를 실행한다
npm run db:setup          # 새 DB(prisma/dev.db)에 마이그레이션 적용 + 시드
npm run dev               # http://localhost:3000
```

브라우저에서 `http://localhost:3000`을 열면 로그인 전이라 `/welcome`으로 간다. `시작하기` 또는 `/login`에서 dev 로그인을 한다.

## 2. dev 로그인

- `/login` 화면에서 시드 사용자 버튼을 누르면 그 사용자로 로그인한다. 이름을 넣고 `새 사용자로 시작`을 누르면 새 사용자가 생기고 `/onboarding`(가입 후 맞팔 제안)으로 간다.
- dev 로그인은 개발 서버(`npm run dev`)에서는 항상 켜진다. `NODE_ENV=production`(next build·start)에서는 **`DEPLOY_ENV`가 `local` 또는 `qa`이고 `AUTH_DEV_LOGIN=true`일 때만** 켜진다. `DEPLOY_ENV`는 `.env`에 두지 않고 실행 명령에서만 준다(QA-M6-L3). 로컬 운영 빌드 스모크는 `npm run build:local && npm run start:local`(둘 다 `DEPLOY_ENV=local`을 붙인다)로 한다. E2E는 `playwright.config.ts` webServer env가 `DEPLOY_ENV=local`을 준다.
- `NODE_ENV=production`인데 `DEPLOY_ENV`가 없거나 local·qa가 아니면 운영으로 보고, `AUTH_DEV_LOGIN=true`면 서버가 기동을 거부한다(기본 차단, DEPLOY.md 1절). 그래서 `.env`에 `AUTH_DEV_LOGIN=true`가 있는 로컬에서 `npm run build`·`npm start`를 그냥 실행하면 실패한다. `:local` 스크립트를 쓴다. `.env*` 파일에 `DEPLOY_ENV` 줄이 있으면 production 빌드·기동이 거부된다.
- API로 로그인하려면(QA·스크립트): `GET /api/auth/csrf`로 토큰을 받고 `POST /api/auth/callback/dev`에 `csrfToken`, `userId=usr_me`(또는 `newUserName=이름`)를 form으로 보낸다.

## 3. 시드 데이터

`npm run seed`는 개발 DB의 모든 행을 지우고 다시 넣는다(장소·사용자·친구·방문). 장소 이름은 모두 가상이다.

| id | 이름 | 관계·용도 |
|---|---|---|
| `usr_me` | 나 | 기본 로그인 사용자. 연남 `pl_yn_06` 2회(내 맛집), 성수 `pl_sn_06`·상권 밖 `pl_out_03` 1회 |
| `usr_minsu` / `usr_jieun` | 민수 / 지은 | me와 맞팔. 성수 내 맛집 7곳(정렬 동률 포함), 연남 2곳. 지은은 링크 공개 |
| `usr_yuna` | 유나 | me와 맞팔, 나만 보기(목록·상세·친구 지도에서 빠짐) |
| `usr_hana` | 하나 | me에게 맞팔 요청(pending, `fr_seed_hana`) |
| `usr_doyun` | 도윤 | 친구 아님, 링크 공개 |
| `usr_seoyeon` / `usr_dohyun` | 서연 / 도현 | 초기 기록자(공개 동의) |
| `usr_junho` | 준호 | 초기 기록자 후보(미동의, 노출되지 않음) |

- 장소: `pl_sn_01..10`(성수), `pl_yn_01..10`(연남), `pl_ej_01..10`(을지로), `pl_out_01..03`(상권 밖). 상권마다 01~03은 서로 150m 안이다.
- 초대 코드: `iv_me001`(나), `iv_k3m9`(민수), `iv_jieun1`(지은). 공유 링크 예: `/m/h_j7e2u`(지은)
- 연락처 번호(해시만 저장): 민수 `010-1111-0001`, 도윤 `010-1111-0002`, 하나 `010-1111-0003`
- 영수증 스텁: 업로드 파일 이름이 `{placeId}.jpg`이면 그 장소로 인식한다(`fixtures/receipts/`). 정상 경로를 늘 보려면 `.env`에서 `RECEIPT_STUB_MODE=always_first_pickable`
- 성수 친구 목록 기대 순서(me): sn_01 > sn_03 > sn_04 > sn_02 > sn_07 > sn_08 > sn_05. 을지로는 친구 기록 0곳 → 초기 기록자 서연

## 4. 스크립트

| 명령 | 하는 일 |
|---|---|
| `npm run dev` / `build` / `start` | 개발 서버 / 운영 빌드 / 빌드 실행(운영용. `DEPLOY_ENV`를 주지 않으므로 운영 가드가 그대로 적용된다) |
| `npm run build:local` / `start:local` | `DEPLOY_ENV=local`을 붙인 로컬 운영 빌드·실행 스모크(dev 로그인 허용) |
| `npm run typecheck` | `prisma generate` + `tsc --noEmit` |
| `npm run lint` | ESLint |
| `npm test` | Vitest 전체(BE+FE). 실행마다 고유한 테스트 DB(`prisma/test-{pid}-{시각}.db`)를 만들고 끝나면 지운다. 여러 사람이 동시에 돌려도 된다 |
| `npx vitest run --config vitest.fe.config.mts` | FE 컴포넌트 테스트만(DB 없음) |
| `npm run db:setup` | `prisma migrate deploy` + 시드(새 DB) |
| `npm run seed` | 시드 다시 넣기(모든 행 삭제 후 삽입) |
| `npm run db:migrate` | 스키마 변경 후 마이그레이션 만들기(`prisma migrate dev`) |
| `npm run db:reset` | `prisma migrate reset --force`. 사람이 직접 실행한다(AI 에이전트 실행은 Prisma가 동의 없이 막는다) |
| `npm run jobs:purge-receipts` | 만료(업로드 + 30일) 영수증 파일 삭제. 운영은 하루 1회 스케줄(DEPLOY.md 4절) |
| `npm run jobs:release-held -- --list` | 보류 체크인 목록 |
| `npm run jobs:release-held -- <visitId> [--dry-run]` | 보류 체크인 수동 해제(운영자). 횟수 재계산·승격, `checkin_completed` 기록 |

## 5. 폴더

```
prisma/            schema.prisma, migrations/, seed.ts, seed-data/*.json
src/app/           화면(S-xx)과 api/ Route Handler
src/domain/        순수 규칙(constants, visit, privacy, order, format, events …)
src/server/        DB·서비스·어댑터(PlaceProvider, ReceiptVerifier, FileStorage)·가드
src/lib/           track(서버 계측), api 응답 도우미, ref-cookie, 클라이언트 유틸
tests/             api/ domain/ contract/ m0/ m6/ (BE), fe/ (FE)
scripts/           purge-receipts.ts, release-held-visit.ts
fixtures/receipts/ 영수증 스텁 이미지
```

## 6. 지켜야 할 것

- 원시 위치 좌표는 `POST /api/places/nearby` 본문으로만 받고 어디에도 저장·로그하지 않는다(REQ-06 AC-5). 체크인은 서명된 `locationProof`만 보낸다.
- 점수·별점·좋아요·팔로워 수·랭킹 필드를 만들지 않는다. 다른 사람에게 보이는 수치는 장소별 인증 `visitCount`와 `lastVisitedAt`뿐이다.
- 이벤트 이름·속성은 PRD 이벤트 사전 12종과 글자까지 같아야 한다(`tests/contract/`가 검사).
