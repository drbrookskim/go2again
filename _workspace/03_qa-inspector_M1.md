# QA M1 체크인·재방문 집계·예외 가드 — 수정 필요 (FE Major 1건) + D-15 재작업 대기

- 일시: 2026-11-22 22:00~22:15 KST
- 대상: `_workspace/03_backend-dev_M1.md`(M1-BE). FE M1 완료 알림을 아직 받지 않아 S-02·S-03·오프라인 큐와 API 사이 대조는 하지 않았다.
- 재현 자료:
  - 실서버 스모크 스크립트: `/private/tmp/claude-501/-Users-nelcome-Downloads-a-go-to-place/02f2d790-a92a-482b-9c2e-86521f4ad11d/scratchpad/qa-scripts/m1_smoke.sh`
  - 실서버 환경: 22:00 무렵 `web/` 스냅숏 사본에 절대 경로 DB를 쓰고 `next start -p 3103`으로 띄웠다. 영수증 저장 폴더도 사본 안으로 돌렸다.

## 1. 기계 검사

| 명령 | 결과 |
|---|---|
| `npm run typecheck` / `npm run lint` | exit 0 / exit 0 |
| `npm test` (22:02) | `13 passed`, `111 passed` |
| `npm test` (22:15, m-4 고친 뒤) | `14 passed`, `117 passed`. 끝난 뒤 `prisma/`에 test-*.db가 남지 않음 |
| `forbidden_scan.py web/src web/prisma web/scripts` | 71파일 위반 0건. BE 메모에 있던 `geolocation.ts:2` 1건은 해소됨 |
| tech_design 5.2 M1 완료 조건 테스트 이름 20개 | 20개 모두 테스트 파일에 같은 이름으로 있다(BE 17 + FE 3) |
| 격리 사본 `next build` | 성공(`/api/checkins`, `/api/places/nearby`, `/api/places/search`, `/api/receipts`, `/api/visits/[visitId]/memo`) |
| `extract_boundaries.py web` | 호출처가 없는 API: nearby·search·receipts·memo(FE M1 진행 중) |

## 2. 실서버 스모크 (`http://localhost:3103`, dev 로그인)

| # | 시나리오 | 결과 |
|---|---|---|
| N1 | 미로그인 nearby | 401 UNAUTHENTICATED |
| N2 | pl_ej_05 좌표로 nearby | 후보 `[pl_ej_05]`, 거리 필드 없음. proof 디코드 결과 `{"u":"usr_me","p":["pl_ej_05"],"t":…}`로 좌표 없음 |
| N3 | 잘못된 좌표 | 400 INVALID_COORDS |
| N4 | 바다 위 좌표(EX-06) | `candidates: []`, `locationProof: null` |
| B1 | pl_ej_05에서 북쪽으로 149m / 152m | `[pl_ej_05]` / `[]`(REQ-01 AC-5) |
| C1 | location 체크인 첫 방문 | counted, visitCount 1, promoted false(REQ-02 AC-6) |
| C2 | 같은 proof로 다시 체크인 | held same_user_within_4h. visitCount·lastVisitedAt은 기존 값(REQ-02 AC-3) |
| C3 | C2와 같은 clientCheckinId 재전송 | 같은 visitId, `replayed: true`. Event가 늘지 않음(REQ-10 AC-3) |
| C4 / C5 / C6 / C7 | proof 후보 밖 장소 / proof 변조 / placeId 없음 / 본문에 lat | LOCATION_TOO_FAR / LOCATION_PROOF_INVALID / PLACE_REQUIRED / VALIDATION_ERROR |
| R1·R2 | 영수증 인식(capturedAt −6h) → receipt 체크인. 시드 1회가 있는 장소 | counted, visitCount 2, promoted true(REQ-02 AC-1·AC-2, REQ-10 AC-2) |
| R3 | 같은 영수증 재사용 | 409 RECEIPT_ALREADY_USED |
| R4 | 새 영수증(지금) | counted, visitCount 3, promoted false |
| R5 / R6 / R7 | 다른 장소 영수증 / text/plain 업로드 / 이미지 없음 | RECEIPT_PLACE_MISMATCH / 415 UNSUPPORTED_IMAGE / 400 IMAGE_REQUIRED |
| S1 | 영수증 없이 검색 | 403 SEARCH_NOT_ALLOWED(REQ-01 AC-3) |
| S2 | 인식 실패 영수증 → 검색 → search 체크인 | counted, visitCount 1 |
| S3 | 두 번째 인식 실패 영수증 → 같은 장소 search 체크인 | counted, **visitCount 2, promoted true**(아래 D-1) |
| M1~M4 | 메모 `"국물\n진함  "` / 41자 / 이모지 40개 / 남의 Visit | `"국물 진함"` 200 / MEMO_TOO_LONG / 200(코드포인트 기준) / 404 NOT_FOUND |
| D1 | 같은 dg_device로 민수·지은·하나가 오늘 pl_yn_07에 체크인 | counted, counted, held device_multi_account(REQ-10 AC-4 나) |
| W1 | Save(10일 전) 장소 체크인 / 해제된 Save 장소 체크인. 본문에 `visitCount: 99`, `wasOffline: true` | saved_within_30d true / false. visit_count 1(클라이언트 값 무시). was_offline true(REQ-07 AC-2) |
| P1 | 영수증 expiresAt을 과거로 바꾸고 `npm run jobs:purge-receipts` 실행 | `deleted=1`. filePath null, deletedAt 기록, 파일 삭제됨(REQ-06 AC-5) |
| L1 | 사용자 좌표 `37.5631234/126.9941234`로 nearby 실행 뒤 검색 | DB 전체 덤프 0건, 서버 로그 0건, 영수증 저장소 0건(REQ-06 AC-5) |

이벤트 행(발췌):
- counted마다 `checkin_completed`가 1건씩 남고 속성 9개가 사전과 같다.
- held는 `checkin_held`만 남는다(TD-13).
- `sessionId`는 `X-Dasigam-Session` 헤더 값 `s_qa_m1`이다.

## 3. 연결 지점 대조 (BE 쪽만)

| 검증 대상 | 생산자 | 결과 |
|---|---|---|
| 응답 형식·필드 | `checkin.ts:142-164` `buildResult` ↔ `types/api.ts` `CheckinResult` | 계약 B절 예시와 필드 10개가 같다 |
| 상태 전이 | Visit.status counted/held | 두 상태 모두 실서버에서 도달함(C1·C2·D1). S-03 분기 대조는 FE 완료 뒤 |
| 오류 코드 | 계약 B절 | 계약 오류 코드 11종 중 10종을 실서버에서 재현. `PLACE_NOT_FOUND`는 테스트로만 확인(미검증) |
| 계측 | `checkin_completed`·`checkin_held` | 이름·속성 사전 일치, replay 때 다시 기록하지 않음 |
| FE ↔ API | `CheckinSheet`·`offline-queue` ↔ 5개 API | **대기**(FE M1 완료 뒤) |

## 4. 인수 기준

M1 BE 테스트 17개는 모두 통과했다. 위 2절 실서버 재현으로 REQ-01 AC-3·4·5·6, REQ-02 AC-1·2·3·6, REQ-06 AC-1·4·5, REQ-07 AC-2, REQ-10 AC-2·3·4, REQ-12 AC-1·2를 **통과**로 판정한다.

미검증으로 남긴 것:
- REQ-01 AC-2(3탭), REQ-10 AC-1(위치 거부 → 촬영 화면): FE 몫
- 4시간 1초 경계: 실서버에서 시간을 조작할 수 없어 테스트로만 확인했다

## 5. 수정 요청

| # | 담당 | 파일:행 | 문제 | 수정 방법 | 심각도 |
|---|---|---|---|---|---|
| m1-1 | backend | `web/src/server/services/checkin.ts:91-115` | PlaceStat을 `findUnique` → JS에서 +1 → 절댓값으로 `update`/`create`한다. SQLite에서는 트랜잭션이 직렬로 돌아 문제가 없다. Postgres(READ COMMITTED)로 바꾸면 동시 체크인 두 건이 같은 값을 읽어 한 건이 사라지거나, 둘 다 `create`해 P2002 → 500이 날 수 있다. 4시간·기기 판정도 같은 경쟁에 놓인다. 정적 분석이라 **미검증** | `upsert` + `visitCount: { increment: 1 }`로 원자적으로 올리고 승격 여부는 결과 값으로 판단한다. 또는 Postgres 전환 시 `$transaction(..., { isolationLevel: 'Serializable' })`와 재시도를 둔다. 배포 전 M6 체크 항목으로 둬도 된다 | Minor |

## 6. [결정 필요] D-1: 검색 경로와 클라이언트 촬영 시각으로 재방문을 증거 없이 만들 수 있다

- 재현(S2·S3):
  1. 아무 사진이나 인식 실패 영수증으로 2번 올린다. 1번째는 capturedAt=50시간 전, 2번째는 capturedAt 없이 올린다.
  2. 각각 같은 장소를 검색해 search 체크인한다.
  3. 결과는 counted 2회로 **'내 맛집' 승격**(`promoted: true`)이다.
- 원인은 두 가지가 겹친 것이다.
  - 첫째, 검색 경로(D-03)는 인식 실패 영수증만 있으면 아무 장소나 고를 수 있다.
  - 둘째, 방문 시각을 클라이언트가 보낸 capturedAt으로 정하고 7일 범위로만 보정한다(tech_design 3.2). 그래서 4시간 규칙을 쉽게 비켜 간다.
- 인식 성공 영수증 경로도 같다. capturedAt을 거슬러 올리면 영수증 두 장(실제 OCR에서는 진짜 영수증)으로 하루 사이에 승격할 수 있다.
- 구현은 계약과 tech_design대로다. 그래서 BE 결함이 아니라 **설계 결정** 문제다. 다만 서비스의 신뢰 신호인 '진짜 재방문'(제품 원칙 2절)을 직접 흐리므로 리더 판단이 필요하다.
- 선택지 예:
  - (a) search 방법 체크인과 인식 실패 영수증 체크인은 보류하거나, 승격 계산에서 뺀다.
  - (b) receipt·search의 occurredAt을 클라이언트 capturedAt 대신 서버 업로드 시각으로 정한다. 오프라인 큐는 업로드 자체가 늦어지므로 방문 시각 정확도가 떨어진다.
  - (c) MVP 규모에서는 감수하고 Phase 3 제재 범위로 둔다.


---

## 7. M1-FE·연결 지점 (2026-11-22 22:20~22:40, `_workspace/03_frontend-dev_M1.md` 기준)

### 7.1 기계 검사

| 명령 | 결과 |
|---|---|
| `npx vitest run --config vitest.fe.config.mts` | `6 passed`, `55 passed` (`시트 닫기(QA m-5)`, `화면 이동(QA m-5)` 포함) |
| 격리 사본 `next build` | 성공 |
| `npm test` 전체(22:15) | 14파일 117개 통과 |

### 7.2 실제 브라우저 흐름 (headless Chrome + CDP, `next start -p 3104`)

스크립트: `/private/tmp/claude-501/-Users-nelcome-Downloads-a-go-to-place/02f2d790-a92a-482b-9c2e-86521f4ad11d/scratchpad/qa-scripts/m1fe.mjs`, `m1fe2.mjs`, `m1fe_5xx.mjs`.
방법: `Browser.setPermission`으로 위치 권한을 허용·거부로 바꾸고, `Emulation.setGeolocationOverride`로 위치를 지정했다. 영수증은 `DOM.setFileInputFiles`로 넣었고, `Network.emulateNetworkConditions`로 오프라인을 만들었다. 5xx는 `Fetch.fulfillRequest`(500)로 흉내 냈다.

| 흐름 | 결과 |
|---|---|
| F1 위치: CTA → `현재 위치` → 후보 `선택` | 후보 3곳. 결과 "기록했어요 / 성수 골목국수 · 1회 방문 · 최근 11.22". 요청 `tapCount: 3`, 본문에 좌표 없이 `locationProof`만. Event `tap_count: 3` — **통과(REQ-01 AC-2, REQ-06 AC-5)** |
| F2 m-5: Esc로 닫기 → 다시 열기 → 시트 열린 채 탭으로 `/me` 이동 | Esc로 닫힘, 다시 누르면 `checkin_started`가 또 나감, 이동하면 시트가 닫힘 — **m-5 해소** |
| F3 위치 권한 거부 | 촬영 화면으로 넘어가고 "위치 없이도 괜찮아요. 영수증으로 기록할게요" — **통과(REQ-10 AC-1, EX-01)** |
| F5 인식 실패 영수증 → EX-05 → `장소 검색` → "만두" → `선택` | EX-05 문구와 버튼 3개(정오표 C-04)가 보인다. 검색 요청에 receiptId가 붙는다. `method: search, tapCount: 5`. 결과는 D-15-c 안내 문구(7.4 참고) |
| F6 오프라인 영수증 → 토스트 → 온라인 복구 후 다시 진입 | 토스트 "연결되면 바로 기록할게요". IndexedDB 큐에 Blob 항목이 담기고 키에 좌표가 없다. 다시 들어오면 "연결되어 기록했어요 / 기록했어요 / 을지로 노가리골목 · 1회 방문"이 뜨고 큐가 비며, `was_offline: true`로 기록된다 — **통과(REQ-10 AC-3, EX-03)** |
| F7 오프라인 위치 체크인 → 복구 때 `/api/checkins`가 500 | **큐에서 지워지고 Visit도 없다. 모달·안내도 없다(방문 유실)** → M1-FE-1 |

### 7.3 수정 요청

| # | 담당 | 파일:행 | 문제 | 수정 방법 | 심각도 |
|---|---|---|---|---|---|
| M1-FE-1 | frontend | `web/src/lib/offline-queue.ts:145`, `:155`, `:173` | `sendOne`이 `kind === 'network'`가 아니면 모두 `'dropped'`로 처리한다. 그래서 복구 순간 서버가 일시적으로 500·502·503을 내면 임시저장한 방문이 조용히 사라진다. 재현: F7(`m1fe_5xx.mjs`) — 오프라인 `선택` 뒤 큐 1건, 500 응답 뒤 다시 들어오니 큐 `[]`, Visit 0건. REQ-10 AC-3·EX-03 "연결되면 기록"을 어긴다 | `kind === 'client'`(4xx)일 때만 뺀다. `server`(5xx·형식 오류)는 `'network'`처럼 큐에 남기고 멈춘다(재시도 횟수 상한과 큐 항목 시도 횟수 기록 권장). "5xx면 큐에 남는다" 테스트를 추가한다. 다시 보내도 clientCheckinId 덕분에 중복 집계가 없다(BE C3 확인) | **Major** |
| M1-FE-2 | frontend(+리더 문구) | `web/src/lib/offline-queue.ts:180`, FE 메모 5절 | 4xx로 거절된 오프라인 건(7일 지난 proof, 이미 쓴 영수증 등)을 알리지 않고 지운다. 사용자는 기록됐다고 믿는다 | 리더가 WF 문구를 정한다(예: "기록하지 못한 방문이 있어요"). 그 전까지는 거절 건을 결과 대기열에 실패로 남겨 다음 진입 때 토스트를 띄운다 | Minor |
| M1-FE-3 | frontend | `web/src/components/checkin/ReceiptCamera.tsx:18-39`, `web/src/lib/camera.ts:7` | `getUserMedia`에 시간 제한이 없다. 권한 창이 떠 있거나 장치가 응답하지 않는 동안 `[ 촬영 ]`이 비활성인 채로 남는다. headless에서는 몇 초 동안 비활성이었다가 파일 입력으로 바뀌었다. 첫 사용 때 카메라 권한 `[허용]` 탭이 더해져 3탭을 넘는 점은 TD-06의 알려진 한계다 | 3~5초 시간 제한 뒤 파일 입력으로 바꾸거나, 시작 단계에서도 파일 입력을 함께 보인다 | Minor |

### 7.4 D-15(사용자 결정, 계약 v3.1) 반영 상태 — 재검사 필요

- 리더가 D-15를 결정했다. 내용은 세 가지다. 미인증(search) 체크인은 집계에서 뺀다. occurredAt은 서버 수신 시각으로 정한다. `VisitStatus`에 `unverified`를 더한다. `api_contract.md`는 v3.1로 고쳐졌지만, `_workspace/blocked.md`에 따르면 architect가 사용량 한도로 멈췄고 BE·FE에 아직 공지되지 않았다.
- 현재 코드 상태
  - **BE**: 바뀌지 않았다. F5 search 체크인이 `status: counted`, `visit_count: 1`로 집계됐다(QA DB). 같은 경로 2번이면 여전히 승격된다(S3).
  - **FE**: 먼저 반영했다. 요청 `method === 'search'`를 보고 D-15-c 문구 "기록했어요. 영수증이나 위치로 인증하면 내 맛집 횟수에 들어가요"를 띄운다(`CheckinProvider.tsx:53`, `CheckinResultModal.tsx:21`).
  - 그래서 지금은 **화면은 '집계 안 됨'이라고 말하는데 서버는 집계하는** 불일치 상태다.
- 연결 지점 요청(계약 v3.1 공지 뒤)
  - FE: 판단 기준을 요청 method에서 응답 `status === 'unverified'`로 바꾼다. 오프라인 반영 결과(`presentOutcomes`, `CheckinProvider.tsx:59-63`)는 지금 unverified 표시를 넘기지 않는다. 응답 status로 판단하면 함께 해소된다.
  - BE: `VisitStatus.unverified`, occurredAt 서버 시각, 집계 제외, `capturedAt` 참고값 저장을 반영한다.
- D-15 재작업이 끝나면 M1 BE·FE를 다시 검사한다(S2·S3·F5·F6 재실행). 이 재검사는 같은 모듈 수정→재검사 횟수 1회째로 센다.

### 7.5 판정

- M1-BE(v3 기준): 통과
- M1-FE: **수정 필요**(Major M1-FE-1)
- M1 전체: **수정 필요**. M1-FE-1 수정과 D-15 반영 뒤 재검사한다.

### 7.6 리더 결정 반영 (2026-11-22)

- M1-FE-2: 4xx로 거절된 오프라인 건이 있으면 다음 화면 진입 때 토스트 "오프라인 기록 N건을 저장하지 못했어요"를 한 번 띄우고 큐에서 뺀다. frontend에 전달 완료. 재검사 때 확인한다.
- M1-FE-1: 5xx·네트워크 오류는 지우지 않고 큐에 남겨 재시도한다. Major 그대로다.
- D-15: architect가 사용량 한도 해제(01:47 예약 재개) 뒤 마무리하면 공지가 나간다. 그 뒤 M1 BE·FE 재검사를 1회째로 센다.

---

## 8. 재검사 1회째 (2026-11-22 22:35~22:50, D-15 + M1-FE-1·2·3 + m1-1) — **통과**

환경: 마이그레이션 `20261122132550_d15_visit_client_captured_at`까지 적용한 새 격리 사본(`next start -p 3106`). 이전 M2 사본에서 체크인이 500(P2022 `Visit.clientCapturedAt`)으로 나온 일이 있었다. 원인은 공유 node_modules의 Prisma 클라이언트만 재생성되고 사본 DB에는 마이그레이션이 없던 QA 환경 문제다. 제품 결함이 아니다.

| 항목 | 재현 | 결과 |
|---|---|---|
| D-1/D-15 승격 우회 | `m1_smoke.sh` S2·S3: 인식 실패 영수증 2장 + 검색 2회 | 두 건 모두 `status: unverified`, `visitCount: 0`, `promoted: false`. ej_09에 PlaceStat이 없다 — **해소** |
| occurredAt = 서버 수신 시각 | R1(capturedAt −6h) → R2 → R4(직후) | Visit.occurredAt이 모두 서버 시각. R4가 `held same_user_within_4h`로 바뀌었다(D-15 의도대로). Receipt.capturedAt은 참고값으로만 남고 `expiresAt = createdAt + 30일` |
| 기존 동작 회귀 | C1~C7, R3·R5~R7, D1, 메모 | 이전과 같다. 서버 로그 `internal error` 0건 |
| m1-1 | 코드: `checkin.ts` upsert + increment, 조건부 updateMany | 테스트 통과. Postgres 동시성은 M6 배포 체크로 미룬다(미검증) |
| M1-FE-1 | `m1fe_5xx_login.mjs`: 오프라인 선택 → 복구 순간 500 → 다시 진입 → 정상 복구 뒤 다시 진입 | 500 뒤 큐에 남음 → 정상 응답 때 반영(Visit 1건, `wasOffline: 1`, 중복 없음) → 큐 `[]` — **해소**. 복구 때 "연결되어 기록했어요" 모달은 이번 경로에서 화면으로는 확인하지 못했다(미검증. 같은 표시 경로는 7.2 F6에서 통과) |
| M1-FE-2 | 4xx 거절 토스트 | 단위 테스트 `EX-03: 연결 뒤 서버가 거절한 오프라인 건은…`로만 확인(브라우저 미검증) |
| M1-FE-3 | `camera.ts` 4초 시간 제한 | 단위 테스트 `tests/fe/camera.test.ts`. headless에서 촬영 단계가 파일 입력으로 바뀌는 것을 확인 |
| FE D-15 | 브라우저 F5: 인식 실패 → 검색 → `선택` | 모달 "기록했어요. 영수증이나 위치로 인증하면 내 맛집 횟수에 들어가요 / 연남 만두집"(횟수·날짜 없음). 판단은 응답 `status === 'unverified'`(`CheckinResultModal.tsx:17`). DB `search|unverified` — **연결 지점 일치** |

**판정: M1 통과**(재검사 1회 만에 끝남). 남은 미검증 항목은 M6 E2E에서 다시 본다.

---

## 9. Q-14(a) 변경 확인 (2026-11-23 00:00~00:10, 리더 지시) — **통과**

- 환경: 마이그레이션 `20261122140758_q14_visit_evidence_at`까지 적용한 격리 사본(`next start -p 3111`).
- 스크립트: `/private/tmp/claude-501/-Users-nelcome-Downloads-a-go-to-place/02f2d790-a92a-482b-9c2e-86521f4ad11d/scratchpad/qa-scripts/q14_smoke.sh`
- 시간 경과 재현 방법: 실제로 기다릴 수 없어서, 첫 방문의 `occurredAt`(필요하면 `evidenceAt`까지)을 SQL로 과거로 옮긴 뒤 두 번째 체크인을 보냈다.

| # | 재현 | 결과 |
|---|---|---|
| Q1 | 같은 proof로 pl_ej_04 체크인 → 첫 방문의 occurredAt만 −5h → 같은 proof 재전송 | 1회째 counted(1). 2회째 **held same_user_within_4h, visitCount 1, promoted false**. occurredAt 차이 5h여도 evidenceAt(서명 시각)이 같아 보류된다 — **승격 우회 차단 확인** |
| Q2 | 이전 방문들의 occurredAt·evidenceAt을 −5h로 옮긴 뒤 새 proof로 체크인 | counted, visitCount 2, **promoted true**. 정상 재방문은 막히지 않는다(REQ-02 AC-2, REQ-10 AC-2) |
| Q3 | 영수증 2장을 함께 올림 → 1장째 사용 → 그 방문을 −6h로 옮김 → 2장째 사용 | 2장째 held same_user_within_4h. 증거 시각(업로드 시각)이 같기 때문이다 |
| Q4 | search 체크인 | unverified, `evidenceAt IS NULL` |
| 회귀 | `m1_smoke.sh` 전체 | N1~N4, C3~C7, R1·R2(승격)·R3·R5~R7, S1~S3, M1~M4, D1이 이전과 같다. R4는 D-15 이후와 같게 held. C1·C2가 held인 것은 같은 DB에서 Q 시나리오로 pl_ej_05에 먼저 체크인했기 때문이다(테스트 오염, 회귀 아님). 서버 `internal error` 0건 |

**판정: M1 통과 유지.**
