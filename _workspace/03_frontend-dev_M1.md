# 03 frontend-dev — M1-FE 완료 메모

- 날짜: 2026-11-22
- 범위: REQ-01, REQ-02(AC-1·2·3·6), REQ-06(AC-1·4·5), REQ-10(AC-1~4), REQ-12. S-02 체크인 시트, S-03 결과·승격 모달, 메모, 오프라인 큐, 계측
- 기준: WF v3 S-02·S-03(정오표 C-04 반영), api_contract B절, tech_design 3.3·3.4, TD-04·06·07
- 계약 변경: 없음. 목(mock) 없이 backend의 실제 M1 API 5개에 붙였다(실서버 스모크 4절).
- QA M0 m-5(시트 열림 상태가 남음) 수정 포함

## 1. 만든 것 (`web/`)

| 파일 | 내용 |
|---|---|
| `src/components/checkin/CheckinSheet.tsx` | S-02 상태 기계: 방법 선택 → (위치) 위치 확인 중 → 후보 / (영수증) 촬영 → 읽는 중 → 저장. EX-01·03·05·06·09, B-3 장소 검색, 저장 실패 `[ 다시 시도 ]`(같은 clientCheckinId), 탭 수 집계(CTA=1) |
| `src/components/checkin/ReceiptCamera.tsx` | 화면 안 카메라(getUserMedia, 후면) + `[ 촬영 ]`. 카메라를 못 쓰면 같은 자리에 `<input type=file capture>` (TD-06). "사진은 30일 뒤 삭제돼요" |
| `src/components/checkin/CheckinResultModal.tsx` | S-03: 1회째 "기록했어요" / 2회째 "2번째 방문이에요!" + "내 맛집에 올라갔어요" / 3회 이상 "N번째 방문이에요" / 보류 "방문 기록을 확인하고 있어요" + "확인되면 횟수에 반영돼요"(횟수·날짜 숨김) / 오프라인 반영 건 앞에 "연결되어 기록했어요". 본문 "장소명 · N회 방문 · 최근 MM.DD". 렌더 실패 시 토스트 "기록했어요" |
| `src/components/checkin/MemoInput.tsx` | "한 줄 메모 (선택)", 40코드포인트에서 입력 멈춤, "N/40", 줄바꿈 제거, 실패 "메모를 저장하지 못했어요" + `[ 다시 시도 ]` |
| `src/components/checkin/CheckinProvider.tsx` | 시트 열림·결과 대기열·`recordedVersion`(목록 화면 새로 고침용). 앱 진입 때 큐 전송 후 반영 결과를 S-03으로 표시, 켜 둔 채 `online`이면 전송만(WF: S-03은 다음 진입 때) |
| `src/components/checkin/copy.ts` | S-02·S-03 문구 모음(WF 원문 그대로) |
| `src/components/ui/Dialog.tsx` | 모달·시트 공통(role=dialog, aria-modal, 첫 포커스, 단계 바뀌면 포커스 이동, Tab 순환, Esc·바깥 탭 닫기, 닫힐 때 연 요소로 포커스 복귀) |
| `src/lib/geolocation.ts` | `getPositionOnce()` — `현재 위치`를 누를 때만 getCurrentPosition 1회. 거부=denied, 미지원·실패·10초 초과=unavailable |
| `src/lib/offline-queue.ts` | IndexedDB(idb-keyval, 못 쓰면 메모리) 큐. 위치·검색·영수증 인식 체크인은 요청 그대로(좌표 필드는 걸러 냄), 업로드 전 영수증은 Blob. 순서대로 보내고 네트워크 실패면 멈춤, 서버가 거절한 건은 뺌. 결과는 `takeOfflineOutcomes()`로 다음 진입 때 꺼냄 |
| `src/lib/camera.ts` | 카메라 열기·닫기·프레임 JPEG 변환 |
| `src/components/layout/AppShell.tsx` | 화면을 옮기면 시트를 닫는다(QA m-5) |
| `vitest.fe.config.mts` | tests/fe만 DB 설정 없이 돌리는 설정(`npx vitest run --config vitest.fe.config.mts`) |

## 2. 동작 요점

- **3탭**: 위치 = CTA → `[ 📍 현재 위치 ]` → 후보 `[ 선택 ]`. 영수증 = CTA → `[ 🧾 영수증 ]` → `[ 촬영 ]`(인식되면 추가 탭 없이 저장). 완료 버튼 없음. `tapCount`는 저장 순간의 탭 수.
- **위치(REQ-06 AC-1·4·5)**: `현재 위치`를 누른 순간 1회만 요청. 좌표는 `POST /api/places/nearby` 본문에만 넣고 state·큐·체크인 요청 어디에도 두지 않는다. 체크인에는 locationProof만.
- **EX-01**: 권한 거부와 위치 확인 실패 모두 촬영 화면으로 바로 넘어가고 상단에 "위치 없이도 괜찮아요. 영수증으로 기록할게요".
- **EX-05(정오표 C-04)**: "영수증을 읽지 못했어요. 다시 찍거나, 현재 위치로 기록하거나, 장소를 검색해 주세요" + `[ 다시 찍기 ]` `[ 현재 위치로 기록 ]` `[ 장소 검색 ]` → B-3 "어디를 다녀왔나요?"(receiptId 동봉, 300ms 지연 검색), 결과 없음 "찾는 곳이 없어요. 현재 위치로 기록해 보세요" → `method=search`.
- **EX-06**: 후보 없음, `LOCATION_TOO_FAR`·`LOCATION_PROOF_INVALID` → "찾는 곳이 없나요? 영수증으로 기록해 주세요" + `[ 영수증으로 기록하기 ]`.
- **EX-09**: 후보·검색 단계 하단에 연한 글씨 "어디를 다녀왔는지 골라 주세요".
- **EX-03**: 체크인·영수증 업로드가 네트워크로 실패하면 큐에 담고 토스트 "연결되면 바로 기록할게요" 후 시트를 닫는다. 다음 앱 진입 때 보내고 S-03을 "연결되어 기록했어요"와 함께 띄운다. 오프라인 영수증을 연결 뒤 읽지 못하면 시트를 EX-05 단계로 연다(checkin_started는 다시 보내지 않음).
- **계측**: `checkin_started(entry_point)`는 시트가 열릴 때 1회. `checkin_completed`·`checkin_held`는 서버가 기록한다. 화면은 계측 이벤트를 따로 보내지 않는다.

## 3. 테스트 (`web/tests/fe/checkin-flow.test.tsx`, DB 접근 없음)

tech_design 5.2 FE 완료 조건:
- `REQ-01 AC-2: 위치 경로 3탭에 저장(컴포넌트 테스트, tap_count 3)`
- `REQ-10 AC-1: 위치 거부 시 촬영 화면과 EX-01 문구`
- `REQ-10 AC-3: 오프라인 저장 후 온라인 복구 시 큐 비움`

추가 테스트: AC-1의 2택과 checkin_started, `REQ-06 AC-4` 위치 1회 요청, `REQ-06 AC-5` 체크인 요청과 오프라인 큐에 좌표가 없음, EX-06 두 경로, 영수증 3탭과 2회째 승격 문구, EX-05 문구와 장소 검색(method=search), 저장 실패 시 같은 clientCheckinId로 재전송, 오프라인 큐가 끊겨 있을 때 그대로 남음, 다음 진입 때 "연결되어 기록했어요", 오프라인 영수증 인식 실패 시 EX-05로 이어짐, S-03 문구(2·3회·보류), 메모 40자·실패·재시도, 코드포인트 기준 자르기, 메모 없이 확인. QA m-5: 닫기·Esc·바깥 탭으로 닫은 뒤 CTA를 다시 누르면 checkin_started가 한 번 더 나감, 완료 뒤 다시 열림, 화면 이동 시 닫힘(`app-chrome.test.tsx`).

## 4. 확인 결과

- `npm run typecheck` 통과, `npm run lint` 통과, `npm test` 14파일 117개 통과(backend 포함, test.db 분리 뒤).
- `forbidden_scan.py web/src web/prisma web/tests/fe`: 91개 파일, 위반 0건(backend가 알려 준 geolocation.ts 주석 수정 반영).
- 실서버 스모크(scratchpad 복사본 `next build && next start -p 3111`, usr_me):
  - nearby(성수 좌표): 후보 pl_sn_01~03과 proof
  - 후보 밖 장소 체크인: `LOCATION_TOO_FAR`(EX-06으로 처리)
  - pl_sn_02 체크인: counted, visitCount 1, promoted false. 같은 clientCheckinId로 다시 보내면 `replayed: true`
  - 메모 PATCH 200
  - 영수증(일반 파일 이름): unreadable → 그 receiptId로 search 200
- 브라우저 실기기 카메라와 위치 권한 창은 확인하지 못했다. QA headless Chrome에서는 카메라가 없어 파일 입력으로 대체될 것이다.

## 5. 리더 확인이 필요한 점(보수적으로 구현함)

1. 리더 배정 메시지의 보류 문구 "확인 중이에요"와 WF S-03 EX-04 문구가 다르다. WF 문구 "방문 기록을 확인하고 있어요" / "확인되면 횟수에 반영돼요"를 그대로 썼다.
2. 위치 확인 실패(권한은 허용했지만 위치를 못 얻음·시간 초과·미지원) 상태가 WF에 없다. EX-01과 같이 촬영 화면과 같은 안내로 보냈다.
3. 근처 장소 조회 자체가 실패한 경우(네트워크·서버)는 WF 0-4 "연결이 불안정해요"·"잠시 후 다시 시도해 주세요" + `[ 다시 시도 ]`로 처리했다. 위치 체크인은 proof가 있어야 큐에 담을 수 있어서 이 단계는 큐에 담지 않는다.
4. 보류(held) 결과에는 메모 버튼을 두지 않았다(WF 보류 상태에 제목·본문만 있음). 메모를 저장하면 모달을 닫는다(저장 후 화면이 WF에 없음).
5. 연결 뒤 서버가 거절한 오프라인 건(예: 7일 지난 proof)은 큐에서 빼고 알리지 않는다. 안내 문구가 필요하면 WF 보완이 필요하다.
6. 하단 CTA를 누르면 S-04에서도 장소를 미리 채우지 않는다(WF S-04 비고).
