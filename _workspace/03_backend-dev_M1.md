# 03 backend-dev — M1 체크인·재방문 집계·예외 가드 완료 메모 (BE 몫)

- 날짜: 2026-11-22
- 포함 REQ: REQ-01, REQ-02(AC-1·2·3·6), REQ-06(AC-1·4·5), REQ-10(AC-1~4), REQ-12. REQ-10 AC-1(위치 거부 → 촬영)과 AC-2 3탭은 FE 몫이다
- 계약 변경: **없음**. 경로·필드·오류 코드는 api_contract v3 B절과 같다. 계약이 정하지 않은 부분은 아래 4절에 어떻게 해석했는지 적었다

## 1. 구현한 API

| API | 파일 | 서비스 |
|---|---|---|
| `POST /api/places/nearby` | `src/app/api/places/nearby/route.ts` | `src/server/services/places.ts` `findNearby` |
| `POST /api/receipts` | `src/app/api/receipts/route.ts` | `src/server/services/receipts.ts` `uploadReceipt` |
| `GET /api/places/search` | `src/app/api/places/search/route.ts` | `places.ts` `searchPlaces`, `assertSearchAllowed` |
| `POST /api/checkins` | `src/app/api/checkins/route.ts` | `src/server/services/checkin.ts` `recordCheckin`, `recordVisitTx` |
| `PATCH /api/visits/{visitId}/memo` | `src/app/api/visits/[visitId]/memo/route.ts` | `checkin.ts` `updateVisitMemo` |
| 영수증 30일 삭제 잡 | `scripts/purge-receipts.ts` (`npm run jobs:purge-receipts`) | `receipts.ts` `purgeExpiredReceipts`(업로드 때도 지연 삭제) |

도메인과 공용 모듈:
- `src/domain/visit.ts`: `validateCheckinInput`, `clampCapturedAt`, `resolveOccurredAt`, `judgeHold`, `applyCountedVisit`, `isMyPlace`, `isSavedWithin30d`, `normalizeMemo`
- `src/server/location-proof.ts`: HMAC 서명 proof `{u, p, t}`. 좌표는 담지 않는다
- `src/lib/api-error.ts`: `ApiFailure`. next·next-auth를 가져오지 않으므로 시드·스크립트에서도 쓸 수 있다. `src/lib/api.ts`는 여기서 다시 내보낸다

시드(`prisma/seed.ts`)는 이제 PlaceStat을 직접 쓰지 않는다. 체크인 서비스와 같은 `recordVisitTx`로 방문을 넣는다(QA m-3). 시드 방문이 남긴 이벤트는 마지막에 지운다.

## 2. 테스트 결과

- `npm run typecheck` 통과 / `npm run lint` 통과 / `npm test` 13파일 92개 통과(frontend 테스트 포함) / `npm run build` 성공 / `npm run seed` 성공 / `npm run jobs:purge-receipts` 실행 성공.
- `forbidden_scan.py web/src web/prisma web/scripts`: 위반 1건. frontend 파일 `src/lib/geolocation.ts:2`의 주석 'watchPosition'이다. frontend에 고쳐 달라고 요청했다. backend 파일에는 위반이 없다.
- tech_design 5.2 M1의 BE 테스트 17개가 모두 같은 이름으로 있다(`tests/api/checkin.test.ts`, `tests/api/location-receipt.test.ts`, 도메인 경계는 `tests/domain/visit.test.ts`).
  - REQ-01 AC-4 / AC-5(149.99m 포함·151m 제외) / AC-6(receipt·location·search 각 1회) / AC-3(SEARCH_NOT_ALLOWED: receiptId 없음, 없는 id, 인식 성공 영수증, 남의 영수증)
  - REQ-02 AC-1 / AC-2 / AC-3 / AC-6
  - REQ-10 AC-4 ×3(4시간 정각 보류·4시간 1초 counted, 기기 3번째 계정부터 보류·소급 없음, held면 checkin_held만) / AC-3 replay / AC-2
  - REQ-06 AC-5 ×2(좌표 미잔존, 만료 영수증 삭제) / REQ-07 AC-2 / REQ-12 AC-2
- 추가 테스트:
  - 승격 체크인을 다시 보내도 처음과 같은 결과(`promoted: true`)가 돌아온다.
  - 오프라인 반영이 2일 늦어도 방문 시각은 proof 서명 시각이다.
  - proof 오류: 서명 변조, 남의 proof, 7일 초과, proof 없음은 `LOCATION_PROOF_INVALID`, 후보 밖 장소는 `LOCATION_TOO_FAR`.
  - 영수증 오류: `RECEIPT_REQUIRED`(남의 영수증 포함), `RECEIPT_NOT_RECOGNIZED`, `RECEIPT_PLACE_MISMATCH`, `RECEIPT_ALREADY_USED`.
  - 업로드 오류 413·415·`IMAGE_REQUIRED`, `expiresAt = capturedAt + 30일`.
  - `INVALID_COORDS`, EX-06(후보 0이면 proof null), EX-11(outside), REQ-06 AC-1(영수증만으로 완료), REQ-12 AC-1.
  - checkin_completed 속성이 사전 9개 그대로이고, 클라이언트가 보낸 visitCount는 무시한다. 다음 KST 날짜와 다른 장소는 기기 계정 수를 따로 센다.
- 실서버 스모크(`next start`, dev 로그인 usr_me):
  - nearby가 후보 3곳과 proof를 돌려준다.
  - location 체크인 → counted 1회, 같은 clientCheckinId 재전송 → `replayed: true`, 같은 visitId.
  - 영수증 업로드(인식) → receipt 체크인 counted. 메모 PATCH 200. 미로그인 401.
  - 서버 로그와 dev.db 덤프에서 보낸 좌표 자릿수가 0건이다. 스모크 뒤 `npm run seed`로 dev DB를 되돌렸다.

## 3. 좌표가 남지 않음을 고정한 방법 (REQ-06 AC-5)

`REQ-06 AC-5: Visit·Event·로그에 위도·경도 값이 남지 않는다` 테스트가 눈에 띄는 자릿수의 좌표로 nearby와 체크인을 한 번 돌린다. 그다음 아래 다섯 곳에 그 좌표 자릿수가 없는지 검사한다.
1. nearby·checkin 응답 JSON
2. proof 내용(base64url 디코드). 오프라인 큐에 저장되는 값이다
3. DB 전체 테이블 덤프
4. 서버 콘솔 log·info·warn·error·debug 호출 전체
5. 좌표를 실어 보낸 체크인 요청: `VALIDATION_ERROR`로 거절되고 DB에도 남지 않는다

타입으로도 막았다. `CheckinRequest`에 `lat`를 넣으면 컴파일 오류(`@ts-expect-error`)가 나고, Prisma `Visit` 필드에도 좌표 이름이 없다. 그 밖에:
- 서버 오류 로그는 오류 이름만 남긴다(`src/lib/api.ts` `toResponse`).
- `track()`은 사전에 없는 속성을 버린다.
- 클라이언트 오프라인 큐(IndexedDB) 내용 검사는 FE 테스트 몫이다. 서버는 큐에 들어갈 요청 형식에 좌표 필드가 없음을 보장한다.

## 4. 계약 해석(계약이 정하지 않은 부분)

| 상황 | 처리 |
|---|---|
| `method: location`인데 `locationProof` 없음 | 400 `LOCATION_PROOF_INVALID`. 화면에서는 EX-06으로 처리된다 |
| `method: receipt`인데 receiptId가 없거나, 없는 id이거나, 남의 영수증 | 400 `RECEIPT_REQUIRED`. 남의 영수증이 있다는 사실을 드러내지 않는다 |
| 체크인 본문에 좌표 키(lat, lng, lon, latitude, longitude, coords, coordinates, position) | 400 `VALIDATION_ERROR`(C-6) |
| `clientCheckinId` 형식 | `[A-Za-z0-9_-]{8,64}`(UUID 가능). 어긋나면 `VALIDATION_ERROR`. placeId 검사(PLACE_REQUIRED)를 먼저 한다 |
| replay 응답 | 그 체크인이 반영된 시점까지의 counted 방문으로 visitCount·lastVisitedAt·promoted를 다시 계산해 처음 응답과 같게 만든다 |
| (가) 4시간 규칙의 '직전' | 같은 사용자·장소의 Visit(상태 무관) 중 occurredAt 차이가 4시간 이내인 것이 하나라도 있으면 보류. 오프라인 반영으로 도착 순서가 바뀌어도 같은 기준이다 |
| (나) 계정 순서 | 같은 deviceId·placeId·KST 날짜의 Visit를 occurredAt 순으로 보고, 처음 등장한 계정 순으로 순위를 매긴다. 이 계정이 3위 이상이면 보류 |
| `dg_device` 쿠키 없음 | `nodevice_{userId}`로 본다. 다른 계정과 묶이지 않는다 |
| 검색 결과 | 이름 부분 일치, 이름 가나다순, 최대 20곳. q가 비었거나 50자를 넘으면 `VALIDATION_ERROR`. q 검사를 영수증 검사(403)보다 먼저 한다 |
| 영수증 형식 | MIME이 jpeg/png/heic/heif면 받는다. MIME이 비었거나 octet-stream이면 확장자로 판단한다 |
| 인식 성공인데 장소 행이 없음 | `unreadable`로 저장하고 그렇게 응답한다 |

## 5. QA M0 Minor 처리

- m-1: `.env.example`과 `.env`의 `AUTH_DEV_LOGIN` 위에 "운영 배포 시 반드시 false로 두거나 이 줄을 지운다" 경고 주석을 달았다. M6 README 배포 체크에도 넣을 예정이다.
- m-2: Prisma 7로 올릴 때 `prisma.config.ts`로 옮긴다. 지금 옮기면 `.env` 자동 로드가 꺼져 dotenv를 따로 넣어야 해서 보류했다.
- m-3: 시드가 `recordVisitTx`를 쓰도록 바꿨다(1절).

## 6. 그 밖

- `src/server/adapters/place-provider.ts`의 경계 버그를 테스트로 찾아 고쳤다. DB 사전 필터 사각형이 하버사인 1도 길이보다 좁아서 149.9m 장소가 후보에서 빠졌다. 사각형에 20% 여유를 주었다.
- `tests/helpers/route.ts`의 `callRoute`는 이제 params 타입이 다른 핸들러도 받는다(`params: Promise<never>`).
- 영수증 스텁: 카메라로 찍은 파일은 이름이 일반적이라 `unreadable`이 나온다. 정상 경로를 QA할 때는 `RECEIPT_STUB_MODE=always_first_pickable`이나 `fixtures/receipts/{placeId}.jpg`를 쓴다.
- held 방문 해제(운영자 스크립트)는 M6에서 만든다.

## 7. D-15 재작업 (api_contract v3.1, 정오표 D-15-a·b, 2026-11-22)

**바뀐 동작**
- **미인증 체크인(D-15-a)**: `method=search`로 한 체크인은 항상 `status: "unverified"`로 기록한다.
  - 보류 판정을 하지 않고, PlaceStat 집계·승격에 들어가지 않는다. `promoted`는 항상 false다.
  - 응답의 `visitCount`·`lastVisitedAt`은 이번 건을 넣지 않은 인증 집계값이다. PlaceStat이 없으면 0·null이고, 새 PlaceStat 행도 만들지 않는다.
  - `checkin_completed`는 `method=search`, `is_promoted=false`, `visit_count`=인증 집계값으로 기록한다.
- **4시간 규칙과 같은 기기 계정 수**: 판정 대상은 인증 방문(counted·held)뿐이다. 미인증 방문은 '직전 방문'에도 기기 계정 순서에도 들어가지 않는다.
- **방문 시각(D-15-b)**: 모든 방법에서 `occurredAt`은 서버 수신 시각이다(오프라인 재전송 포함). 4시간 규칙도 서버 시각으로 판정한다.
  - location proof는 이제 '근처였음'만 증명하고 시각에는 쓰지 않는다. 유효 기간 7일은 그대로다.
  - 요청의 `capturedAt`(선택)은 `Visit.clientCapturedAt`에 참고값으로만 저장한다. 형식이 틀리면 무시한다.
- **영수증**: `capturedAt`은 참고값으로만 저장한다. `expiresAt`은 서버 업로드 시각(Receipt.createdAt) + 30일이다.

**바뀐 파일**
- 스키마: `Visit.clientCapturedAt DateTime?` 추가. 마이그레이션은 `20261122132550_d15_visit_client_captured_at`이고 nullable 열 추가라 기존 데이터에 영향이 없다.
- 타입: `VisitStatus`에 `unverified` 추가, `ZeroOrigin` 추가, `CheckinRequest.capturedAt` 추가. `RecordItem.unverifiedCount`도 미리 넣었다(M4에서 사용).

**테스트**: `tests/api/unverified.test.ts` 6개.
1. QA D-1 우회(인식 실패 영수증 2장 + 검색 2회, 촬영 시각 조작)가 unverified·PlaceStat 0·promoted false로 막힌다.
2. 미인증은 인증 집계값을 바꾸지 않고, 그 뒤 인증 체크인이 정상 승격된다.
3. 미인증에는 보류 판정이 없다.
4. 4시간 규칙은 서버 시각으로 판정하고 클라이언트 capturedAt은 무시한다.
5. 형식이 틀린 capturedAt은 무시한다.
6. 미인증 체크인을 다시 보내면 replayed.

기존 M1 테스트도 D-15에 맞게 고쳤다. 오프라인 재전송의 방문 시각은 이제 수신 시각이고, search 결과는 unverified, 영수증 만료는 업로드 + 30일이다.

**결과**: typecheck·lint 통과, vitest 20파일 164개 통과, forbidden_scan 0건.

## 8. Q-14(a) evidenceAt 반영 (tech_design v3.2 Q-14, 2026-11-22, 계약 변경 없음)

**바뀐 동작**
- `Visit.evidenceAt`(nullable)를 추가했다. 마이그레이션은 `20261122140758_q14_visit_evidence_at`이고, 인덱스 `(userId, placeId, evidenceAt)`를 같이 만들었다.
- 증거 시각은 방법마다 다르다.
  - location: proof 서명 시각
  - receipt: 영수증 업로드 시각(`Receipt.createdAt`)
  - search(미인증): 없음(null)
  - 시드: occurredAt
- (가) 판정: 같은 사용자·장소의 기존 인증 방문(counted·held) 중 하나라도 다음에 해당하면 `held same_user_within_4h`다.
  - `occurredAt` 차이 ≤ 4시간, 또는
  - 양쪽 `evidenceAt` 차이 ≤ 4시간
  - 그래서 같은 proof를 4시간 넘겨 다시 보내거나, 같은 자리에서 받아 둔 proof·같은 시각대에 올린 영수증을 늦게 써도 보류된다.
- 판정 함수: `src/domain/visit.ts` `judgeHold`. 입력이 `sameUserVisits: {occurredAt, evidenceAt}[]`와 `evidenceAt`으로 바뀌었다. 조회는 `src/server/services/checkin.ts` `recordVisitTx`가 occurredAt 창 OR evidenceAt 창으로 한다.

**테스트**(`tests/api/unverified.test.ts`)
- `REQ-10 AC-4 Q-14(a): 같은 proof를 4시간 뒤 다시 보내도 증거 시각이 같아 held`: 같은 proof를 5시간 뒤에 보내도, 같은 자리에서 받은 다른 proof를 9시간 뒤에 보내도 held다. 보류 방문에서 4시간 넘게 떨어진 새 proof는 counted가 되고 승격된다.
- `REQ-10 AC-4 Q-14(a): 영수증 증거 시각은 업로드 시각, 같은 시각대 영수증 2장을 늦게 써도 held`
- `REQ-10 D-15-b: 오프라인 재전송 체크인도 occurredAt = 서버 수신 시각`에서 evidenceAt = proof 서명 시각도 확인한다.

**tech_design v3.2 완료 조건 이름 맞춤**
M1·M2·M3·M4의 BE 테스트 이름을 tech_design v3.2 5.2와 같게 고치고 빠진 것을 더했다. QA m3-1(초기 기록자 단언 추가)도 여기서 처리했다.
- REQ-02 D-15-a ×3
- REQ-10 D-15-b ×2
- REQ-10 AC-4 unverified 제외
- REQ-06 AC-5 영수증 expiresAt
- O-M2-1, O-M2-2
- REQ-04 D-15-a(QA m3-1)
- REQ-02 D-15-a(M4), REQ-08 AC-2 미인증 건너뜀

남은 FE·M5·M6 이름만 빠져 있다.

**결과**: npm test 26파일 231개 통과(그 뒤 Q-15 추가), lint 통과, forbidden_scan 0건.
