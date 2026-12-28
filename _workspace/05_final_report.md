# 다시감 MVP 최종 보고서

- 작성일: 2026-12-14
- 상태: **완료 (Phase 5)** — M0~M6 구현·QA 통과, 4단계 최종 검증 2회차 통과(`confirmed: 0`, `implAudit.verdict: PASS`)

---

## 1. 확정 문서 경로

- 기획 확정본:
  - PRD: `docs/planning/PRD_v3.md`
  - 와이어프레임: `docs/planning/wireframes_v3.md`
  - 기획 감사: `docs/planning/audit_v3.md`
  - 정오표·결정: `docs/planning/errata_v3.md`, `docs/planning/decisions.md`
- 설계 확정본:
  - 기술 설계: `docs/design/tech_design.md`
  - API 계약: `docs/design/api_contract.md`
- 결정 기록: `_workspace/00_user_decisions.md`
- 최종 검증 산출물: `_workspace/04_boundaries.json`, `_workspace/04_workflow_round1.json`, `_workspace/04_workflow_round2.json`, `_workspace/freeze_03.sha`

---

## 2. 구현된 Must REQ 및 이벤트 감사 (`implAudit`)

| REQ | 상태 | 주요 구현·검증 근거 |
|---|---|---|
| REQ-01 (3탭 체크인·150m·영수증/검색 예외) | `implemented` | `CheckinSheet.tsx`, `places.ts`, `visit.ts`, `checkin.ts`, `tests/api/checkin.test.ts`, `tests/api/location-receipt.test.ts`, `tests/fe/checkin-flow.test.tsx` |
| REQ-02 (재방문 집계·2회차 승격 모달·장소별 1행) | `implemented` | `checkin.ts`(`recordVisitTx`), `CheckinResultModal.tsx`, `RecordsScreen.tsx`, `tests/api/checkin.test.ts`, `tests/api/records.test.ts` |
| REQ-03 (초대 1탭 맞팔·연락처 매칭·친구 수 미노출) | `implemented` | `onboarding.ts`, `invites.ts`, `friends.ts`, `contacts.ts`, `OnboardingScreen.tsx`, `FriendsScreen.tsx`, `tests/api/friends.test.ts`, `tests/api/contacts-limit.test.ts`, `tests/fe/friends-onboarding.test.tsx` |
| REQ-04 (상권 3개 칩·합계↓/최신↓·초기 5곳·시더 콜드 스타트) | `implemented` | `area-list.ts`, `HomeScreen.tsx`, `place-detail.ts`, `PlaceDetailScreen.tsx`, `tests/api/home.test.ts`, `tests/fe/home-place.test.tsx` |
| REQ-05 (비회원 웹 열람 `/m/[handle]`·share 유입 귀속) | `implemented` | `public-map.ts`, `app/m/[handle]/page.tsx`, `share-links.ts`, `onboarding.ts`, `tests/api/public.test.ts`, `tests/fe/share-m5.test.tsx` |
| REQ-06 (기본 친구 공개·원시 좌표 미저장·나만 보기 제외·30일 삭제) | `implemented` | `schema.prisma`, `visibility.ts`, `CheckinSheet.tsx`, `places.ts`, `scripts/purge-receipts.ts`, `tests/api/public.test.ts`, `tests/contract/event-props.test.ts` |
| REQ-10 (거부 전환·오프라인 큐·보류 판정·1탭 신고) | `implemented` | `CheckinSheet.tsx`, `checkin.ts`(`judgeHold`), `reports.ts`, `PlaceDetailScreen.tsx`, `tests/api/checkin.test.ts`, `tests/m6/held-release.test.ts` |

- **이벤트 사전(12종)**: `session_started`, `signup_completed`, `checkin_started`, `checkin_completed`, `checkin_held`, `list_viewed`, `area_list_opened`, `place_saved`, `external_map_opened`, `friend_connected`, `share_link_opened`, `places_imported` 모두 구현 및 계약 테스트(`tests/contract/event-dictionary.test.ts`) 통과.
- **정적 검사**: `req_trace.py` Must 7/7·이벤트 12/12, `forbidden_scan.py` 168개 파일 위반 0건.

---

## 3. 4단계 최종 검증 요약

- **1회차 (`_workspace/04_workflow_round1.json`)**:
  - `implAudit.verdict`: `PASS`
  - `confirmed` 1건 발견: `CollectionDetailScreen.tsx:74-77`이 `GET /api/me/records`의 `origin: 'held'` 항목을 컬렉션 추가 후보로 노출해 `POST /api/collections/{id}/items`에서 `400 PLACE_NOT_IN_RECORDS`로 거절되는 불일치.
  - 조치: `CollectionDetailScreen.tsx:76`에서 `origin !== 'held'` 필터링 추가 및 `tests/fe/records-pick.test.tsx`에 단위 테스트 추가.
- **2회차 (`_workspace/04_workflow_round2.json`)**:
  - `confirmed: 0`, `uncertain: 0`, `refutedCount: 0`, `missingGroups: 0`, `implAudit.verdict: PASS`.
  - 수정 후 검증: `./node_modules/.bin/tsc --noEmit` 통과, `npm run -s lint` 통과, `npm test` (32개 파일, 277개 테스트) 통과, `npm run build:local` 통과.

---

## 4. 미검증 항목 및 남은 이슈

- `M1-FE` 실기기 카메라·위치 권한 창
- `M1` 5xx 복구 후 `"연결되어 기록했어요"` 모달(브라우저 E2E)
- `M1` 4xx 토스트(브라우저 E2E)
- Postgres 동시성(`web/DEPLOY.md` 3.1, 로컬은 SQLite 사용)
- `M5` 하이드레이션 오류 `#418`(운영 빌드 E2E에서 미재현, `QA-M6-L1`)
- `dev` 모드 하이드레이션 `#418` 전체 흐름 확인(dev 재컴파일 환경 문제로 미완주)
- `E2E` 간헐성(QA2 1회차 2/2 통과, 재검사 1/1 통과; M6 `#4`·4단계 수정 이후 추가 E2E 미실행)

---

## 5. 주요 결정 기록

전체 결정 목록은 `_workspace/00_user_decisions.md`에 기록되어 있습니다 (`D-01`~`D-15`, `C-01`, `Q-01`~`Q-15`, `O-M2-1`~`2`, `BE-M6-1`~`2`, `QA-M6-1`, `QA-M6-L1`~`L4`).

---

## 6. 로컬 실행 방법

```bash
cd web
npm install
npx prisma db push
npm run seed
npm run dev
```

- 전체 테스트: `cd web && npm test`
- 로컬 프로덕션 빌드: `cd web && npm run build:local`
- E2E 테스트: `cd web && npm run test:e2e`
