# 다시감 배포 점검표

MVP를 운영에 올리기 전에 이 문서를 위에서부터 확인한다. 로컬 실행은 `README.md`를 본다.

## 1. 운영 배포 가드 (기본 차단, 기동 실패 조건)

**`NODE_ENV=production`이면 운영으로 본다.** `DEPLOY_ENV`가 명시적으로 `local` 또는 `qa`일 때만 예외다(로컬·QA의 `next start` 스모크). `DEPLOY_ENV`를 비우거나 빠뜨리거나 다른 값(오타 포함)이면 운영으로 보고 막는다. 기본값이 '차단'이라, 배포 설정에서 변수 하나를 빠뜨려도 dev 로그인이 열리지 않는다(fail-closed).

검사는 두 곳에서 한다. 위반이면 프로세스가 종료 코드 1로 끝난다.
- `next.config.ts`: 설정을 읽는 순간(`next build`·`next start`) 운영인데 `AUTH_DEV_LOGIN=true`면 바로 실패한다. production이면 `.env*` 파일 안의 `DEPLOY_ENV` 줄도 거부한다(QA-M6-L3).
- `src/instrumentation.ts` → `src/server/runtime-guard.ts`: 서버 준비 단계에서 아래 표 전체를 검사하고, 위반이면 오류를 남기고 `process.exit(1)`.

| 검사(운영일 때) | 기준 | 이유 |
|---|---|---|
| `AUTH_DEV_LOGIN` | `true`가 아니어야 한다 | dev 로그인은 userId만으로 누구로든 로그인된다(QA M0 m-1). 운영에서는 값과 무관하게 dev 로그인 provider가 등록되지 않고, `true`면 기동 자체를 막는다 |
| `AUTH_SECRET`, `LOCATION_PROOF_SECRET` | 32자 이상, 개발 기본값이 아님 | 세션 위조, 위치 proof 위조 방지 |
| `DATABASE_URL` | `file:`(SQLite)이 아님 | 운영은 Postgres(3절) |

| 경우 | 결과(2026-11-23 실측) |
|---|---|
| `next start`(NODE_ENV=production), `DEPLOY_ENV` 없음·빈 값, `AUTH_DEV_LOGIN=true` | `next.config` 단계에서 오류, exit 1 |
| `next start`, `DEPLOY_ENV=production`, `AUTH_DEV_LOGIN=true` | `next.config` 단계에서 오류, exit 1 |
| `next start`, `DEPLOY_ENV=local` 또는 `qa`, `AUTH_DEV_LOGIN=true` | 허용. `/login` 200, dev 로그인 세션 발급 |
| `.env`에 `DEPLOY_ENV=local` 줄이 있는 상태로 `next start`(NODE_ENV=production) | `next.config` 단계에서 오류, exit 1 |
| `next dev`(development), `DEPLOY_ENV` 없음 | 허용. `/login` 200, dev 로그인 세션 발급 |
| `next start`, `DEPLOY_ENV` 없음, `AUTH_DEV_LOGIN=false`, 짧은 비밀값·SQLite | instrumentation이 위반 3건을 출력한 뒤 exit 1 |

- [ ] 운영 환경 변수에 `AUTH_DEV_LOGIN`이 없음(또는 `false`). `DEPLOY_ENV`는 `production`으로 둔다(필수는 아니지만 local·qa가 아님을 분명히 하려고)
- [ ] 로컬·QA 스모크는 실행 명령에서 `DEPLOY_ENV=local`(또는 `qa`)을 준다: `npm run build:local && npm run start:local`, E2E는 `playwright.config.ts` webServer env
- **`.env`가 운영 이미지에 따라가도 가드가 풀리지 않는다(구조적 조치, QA-M6-L3).** `DEPLOY_ENV`는 `.env`·`.env.example`에 없고 실행 명령에서만 준다. `next.config.ts`는 production 빌드·기동 때 `.env`, `.env.local`, `.env.production`, `.env.production.local`에 `DEPLOY_ENV` 줄이 있으면 거부한다. 그래서 `.env`(`AUTH_DEV_LOGIN=true` 포함)가 따라가도 예외가 열리지 않고 기동이 실패한다. 회귀는 `tests/m6/runtime-guard.test.ts`가 막는다. 그래도 운영 비밀값은 플랫폼 환경 변수로 주고 `.env`는 이미지에 넣지 않는 것을 권장한다
- [ ] `AUTH_SECRET` = `npx auth secret`으로 만든 값, `LOCATION_PROOF_SECRET` = 별도 무작위 32자 이상
- [ ] 실제 로그인 공급자(카카오 등, Q-04)를 `src/auth.ts`에 추가. 지금은 dev 로그인뿐이라 공급자 없이 배포하면 아무도 로그인할 수 없다
- [ ] `APP_BASE_URL` = 운영 도메인(초대·공유 링크 절대 URL)
- [ ] 쿠키는 운영에서 `secure`로 나간다(`NODE_ENV=production`). HTTPS 필수

## 2. 환경 변수 목록

| 변수 | 운영 값 | 비고 |
|---|---|---|
| `DEPLOY_ENV` | `production`(local·qa 금지) | 1절 가드. local·qa만 운영 검사를 건너뛴다 |
| `DATABASE_URL` | `postgresql://…` | 3절 |
| `AUTH_SECRET`, `AUTH_TRUST_HOST` | 비밀값, 프록시 뒤면 `true` | Auth.js |
| `LOCATION_PROOF_SECRET` | 비밀값 | 위치 proof HMAC(TD-04). 바꾸면 이미 발급된 proof(7일)는 무효 → 오프라인 큐 체크인이 `LOCATION_PROOF_INVALID` |
| `NEXT_PUBLIC_CONTACT_HASH_SALT` | 고정 문자열 | 4절. **바꾸면 기존 `User.phoneHash`와 매칭되지 않는다** |
| `RECEIPT_STUB_MODE` | 운영 OCR 연동 전에는 정책 결정 필요(Q-05) | 스텁은 파일 이름으로 인식한다. 운영에서는 `ReceiptVerifier`를 실제 OCR로 교체 |
| `RECEIPT_STORAGE_DIR` | 로컬 파일이면 영속 볼륨 경로 | 운영은 S3 호환 `FileStorage`로 교체 권장 |
| `APP_BASE_URL` | `https://…` | |

## 3. Postgres 전환 절차

현재 마이그레이션(`prisma/migrations/*`)은 SQLite용 SQL이라 Postgres에 그대로 적용할 수 없다. 스키마(`schema.prisma`)는 열거값을 `String`으로 저장해(TD-01) provider만 바꾸면 양쪽에서 같다.

1. `prisma/schema.prisma`의 `datasource db { provider = "postgresql" }`로 바꾼다.
2. 운영용 기준 마이그레이션을 새로 만든다(빈 Postgres 개발 DB 대상).
   ```bash
   mv prisma/migrations prisma/migrations-sqlite   # SQLite 이력 보관
   DATABASE_URL=postgresql://…/dasigam_dev npx prisma migrate dev --name init_postgres
   ```
   `migrate dev`가 만든 SQL을 검토하고 커밋한다. 로컬 SQLite 개발을 계속하려면 provider를 환경별로 나누지 말고, 개발도 Postgres(docker)로 옮기는 것을 권장한다.
3. 운영 DB에는 `npx prisma migrate deploy`만 쓴다(`reset`·`db push --force-reset` 금지).
4. 시드는 운영에 넣지 않는다. 초기 기록자(시딩 사용자)는 명시적 공개 동의(`seederConsentAt`)를 받은 실제 계정만 운영 도구로 표시한다(D-13).
5. 스모크: 체크인 → 승격, 초대 → 맞팔, 링크 공개 → `/m/[handle]` 비회원 열람 → 가입(ref=share).

### 3.1 동시성 주의 (QA m1-1 후속)

SQLite는 쓰기를 직렬화해 아래 문제가 드러나지 않았다. Postgres(기본 READ COMMITTED)에서는 확인이 필요하다.

| 지점 | 현재 구현 | Postgres에서의 위험 | 조치 |
|---|---|---|---|
| `PlaceStat` 증가(`recordVisitTx`) | `upsert` + `visitCount: { increment: 1 }`, `lastVisitedAt`은 조건부 `updateMany`(m1-1 반영) | 낮음. 증가는 원자적. 같은 (user, place) 첫 체크인이 동시에 오면 upsert가 P2002를 낼 수 있음 → 500 | upsert P2002를 1회 재시도하거나 `INSERT … ON CONFLICT`(Prisma 네이티브 upsert 조건 충족 확인) |
| 4시간·같은 기기 보류 판정 | 같은 트랜잭션에서 직전 방문 조회 후 Visit 쓰기 | **두 체크인이 동시에 오면 둘 다 직전 방문을 못 보고 counted**가 될 수 있음(판정 우회) | 체크인 트랜잭션을 `Serializable`로 두고 직렬화 실패 시 재시도, 또는 `(userId, placeId)` advisory lock(`pg_advisory_xact_lock`) |
| `clientCheckinId` 멱등 | `(userId, clientCheckinId)` 유니크 + P2002 시 replay | 안전 | — |
| 연락처 매칭 제한(`ContactMatchLog`) | 같은 트랜잭션에서 합계 조회 후 기록 | 동시 요청이 한도를 약간 넘길 수 있음 | 허용 범위. 엄격히 하려면 사용자별 advisory lock |
| 온보딩 1회(`onboardedAt IS NULL` 조건 갱신) | `updateMany` 조건부 | 안전 | — |

- [ ] Postgres 스테이징에서 같은 사용자·장소 체크인 2건 동시 전송 → counted 1 + held 1인지 확인(아니면 위 조치 적용)
- [ ] 같은 사용자의 첫 체크인 동시 2건 → 500이 없는지 확인

## 4. 개인정보·남용 방지

### 연락처 해시 솔트와 속도 제한 (REQ-03 AC-3, O-M2-1)
- 해시는 `SHA-256(NEXT_PUBLIC_CONTACT_HASH_SALT + E.164)`. 브라우저가 같은 해시를 만들어야 하므로 **솔트는 공개 값**이다. 원문 번호를 서버로 보내지 않는 것이 목적이고, 번호 공간이 작아 해시만으로는 열거를 막지 못한다.
- 그래서 서버가 사용자별 제한을 건다(`src/domain/constants.ts`): 요청당 500개(`TOO_MANY_CONTACTS`), 최근 60분 10회, KST 하루 누적 1,000개(`RATE_LIMITED` 429). `ContactMatchLog`에는 개수만 남고 해시는 남지 않는다.
- [ ] 솔트를 운영 첫 배포 때 정하고 이후 바꾸지 않는다(바꾸면 기존 해시 재계산 필요 — 원문 번호가 없으므로 재수집 필요)
- [ ] `ContactMatchLog` 정리: 2일 지난 행은 지워도 된다(제한 계산에 하루치만 씀). 운영 정리 작업에 포함
- [ ] 계정을 여러 개 만들어 제한을 우회하는 남용은 로그인 공급자 수준(전화 인증 등)에서 막는다(Phase 3)

### 위치·영수증 (REQ-06 AC-5, D-04)
- 좌표는 `POST /api/places/nearby` 본문으로만 받고 응답·DB·로그·이벤트에 남기지 않는다. 운영 접근 로그·APM이 **요청 본문을 기록하지 않도록** 설정한다(쿼리스트링에는 좌표가 오지 않는다, TD-05).
- 영수증 사진은 업로드 시각 + 30일에 지운다.
  - [ ] `npm run jobs:purge-receipts`를 **하루 1회** 스케줄(cron, 예: 매일 04:00 KST). 업로드 때 지연 삭제도 돌지만 업로드가 없는 날을 위해 스케줄이 필요하다
  - [ ] S3 호환 저장소로 바꾸면 버킷 수명 주기 규칙(30일)도 함께 건다(이중 보장)
  - [ ] 잡 실패 알림(종료 코드 ≠ 0)

## 5. 운영 절차

- **보류 체크인 해제(Q-02)**: 사용자 문의로 보류 건이 진짜 방문으로 확인되면
  ```bash
  npm run jobs:release-held -- --list
  npm run jobs:release-held -- <visitId> --dry-run   # 결과 미리보기
  npm run jobs:release-held -- <visitId>
  ```
  해제하면 `Visit.status=counted`, 그 사용자·장소의 `PlaceStat`을 counted 방문으로 다시 계산하고(2회가 되면 승격), `checkin_completed`를 1회 기록한다. 되돌리는 명령은 없으니 dry-run으로 먼저 확인한다.
- **신고 라벨**: 서로 다른 신고자 3명 이상이면 장소 상세에 "확인 필요". 운영자가 장소 정보를 고친 뒤 `Report` 행을 지우면 라벨이 사라진다.
- **계측**: 이벤트는 `Event` 테이블(이름·props JSON). KPI 6종 쿼리는 이벤트 사전(PRD 3절)과 `api_contract.md` 4절을 기준으로 만든다.

## 6. 배포 직전 확인

- [ ] `npm run typecheck && npm run lint && npm test` 통과
- [ ] `npm run build` 성공(CI·운영 환경 변수로. 로컬 `.env`에 `AUTH_DEV_LOGIN=true`가 있으면 가드에 걸리므로 로컬 확인은 `npm run build:local`)
- [ ] `python3 ../.claude/skills/spec-traceability-audit/scripts/forbidden_scan.py src prisma scripts` 위반 0건
- [ ] 스테이징(NODE_ENV=production, DEPLOY_ENV=production) 기동 → 1절 가드가 통과하는지 확인. 일부러 `AUTH_DEV_LOGIN=true`를 넣어 기동이 실패하는지도 한 번 확인
