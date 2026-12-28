# 03 frontend-dev 구현 계획 (M0~M5 FE 몫)

입력: `docs/planning/wireframes_v3.md`, `docs/planning/errata_v3.md`(원문보다 우선), `docs/design/tech_design.md`, `docs/design/api_contract.md`, `_workspace/02_architect_summary.md`, `docs/planning/decisions.md`.
원칙: 문구는 WF v3(정오표 반영) 그대로. 응답 구조는 `src/types/api.ts`만 쓴다. 금지 목록(점수·반응 수·친구 수·랭킹·자동 추천 문구·상시 위치) 자기 점검.

## 1. 공통 기반 (M0-FE)

| 파일 | 내용 | 근거 |
|---|---|---|
| `src/app/(app)/layout.tsx` | 하단 탭 + 고정 CTA 자리 + `session_started`(platform=app) 1회. 미로그인은 미들웨어가 `/welcome`으로 보냄. `onboardedAt` 없으면 `/onboarding`(계약 G) | WF 0-1, 0-2, TD-17 |
| `src/components/layout/BottomTabs.tsx` | `홈`(/) `기록`(/records) `친구`(/friends) `MY`(/me). 4개 고정, 숫자 배지 없음. 터치 영역 44px 이상, `aria-current="page"`, 포커스 링 | WF 0-1 |
| `src/components/CheckinCta.tsx` | `[ 📷 다녀왔어요 ]` 하단 고정. 경로→entry_point: `/`→home, `/records*`→record, `/friends`→friend, `/places/*`→place_detail. 그 밖(/me, /pick, /onboarding)은 숨김. M0에서는 시트 자리만(클릭 시 `checkin_started` + 시트 열림 상태), 시트 본체는 M1 | WF 0-2, tech_design 4절 |
| `src/components/states/Skeleton.tsx` | 스켈레톤 줄 3개, 문구 없음 | WF 0-4 |
| `src/components/states/ErrorState.tsx` | kind=network "연결이 불안정해요" / server "잠시 후 다시 시도해 주세요" + `[ 다시 시도 ]` | WF 0-4 |
| `src/components/states/EmptyState.tsx` | 화면별 빈 문구 + 버튼 슬롯 | WF 각 화면 |
| `src/lib/useApi.ts`(또는 `fetchApi`) | `ApiResponse<T>` 파싱, `X-Dasigam-Session` 헤더 자동 첨부, fetch 예외=network, 5xx=server, 5초 초과 시 오류 상태 | 계약 C-1·C-4, WF 0-4 |
| `src/components/Toast.tsx` | 전역 토스트(체크인 오프라인, 신고, 공개 범위, 맞팔) | 여러 화면 |
| `src/lib/session.ts` | sessionStorage `session_id`, 30분 무활동이면 새로 만들고 `session_started` 전송 | tech_design 7절 |
| `src/lib/track-client.ts` | `trackClient<N extends ClientEventName>(name, props)` → `POST /api/events`. 타입은 `EventPropsMap`에서. 허용 5종만 타입으로 허용. `beacon` 옵션은 `navigator.sendBeacon`(Blob JSON) | TD-12, 계약 4절 |
| `src/lib/deeplink.ts` | `buildExternalMapUrl(target, place)` naver/kakao(좌표 있으면 link/map)/google. outside는 address의 구 이름, 없으면 장소명만 | tech_design 6.1, D-08 |
| `src/app/login/page.tsx` | dev 로그인: 시드 사용자 고르기 / '새 사용자로 시작' | 계약 G |
| `src/app/(app)/me/page.tsx` | `공개 범위` 행(→/me/visibility), `로그아웃`만 | tech_design 4절 |

테스트(M0): `deeplink.test.ts`(3종 URL 형식, REQ-07 AC-3 선행), `track-client.test.ts`(허용 5종·sendBeacon 경로), `session.test.ts`(30분 경계), BottomTabs/CTA 경로 매핑.

## 2. 화면별 메모

### S-01 홈 `/` (M3) — `src/app/(app)/page.tsx`
- 칩 3개(성수·연남·을지로). 기본 = localStorage 마지막 상권(try/catch), 첫 진입 성수. 칩 탭·첫 로드 모두 `area_list_opened`(area, session_id, opened_at, item_count=items.length, Q-08) + 처음 볼 때 `list_viewed`(area).
- 카드: 장소명 / "민수 4회 · 지은 3회 다시 감"(friends 순서 그대로) / `[ 저장 ]`↔`[ 저장됨 ]`(POST/DELETE saves, source=friend_list). 카드 탭→`/places/{id}`.
- `initialLimit`개만, `items.length > initialLimit`일 때만 `[ 더 보기 ]`(네트워크 호출 없음, TD-15).
- `[목록|지도]`는 P2. M3 여력 없으면 목록만(지도는 TD-20 정적 표시). 위치 API 호출 금지(정적 검사 대상).
- 빈 화면(EX-08): "아직 이 동네에 친구 기록이 없어요. 가본 곳을 골라 담거나 친구를 초대해 보세요" + `[ 가본 곳 고르기 ]`(/pick) `[ 친구 초대하기 ]`(/friends) + 초기 기록자(seeders, 비면 숨김) "이름 · 장소 N회 · 최근 MM.DD".
- 로딩: 칩 유지, 카드 영역만 스켈레톤.

### S-02 체크인 시트 (M1) — `src/components/checkin/CheckinSheet.tsx`
- 열릴 때 `checkin_started`(entry_point). 단계 A "어디서 다녀왔다고 알려 드릴까요?" `[ 🧾 영수증 ]` `[ 📍 현재 위치 ]` `[ 닫기 ]`.
- 위치: 버튼 누른 순간 `getCurrentPosition` 1회 → `POST /api/places/nearby` → "근처에 이런 곳이 있어요" 후보 `[ 선택 ]` → 탭 즉시 `POST /api/checkins`(method=location, tapCount=3). `watchPosition` 금지. 좌표는 state에 남기지 않고 요청 직후 버림.
- 거부(EX-01): 바로 B-2 + 상단 "위치 없이도 괜찮아요. 영수증으로 기록할게요".
- 후보 없음(EX-06)·LOCATION_TOO_FAR/PROOF_INVALID: "찾는 곳이 없나요? 영수증으로 기록해 주세요" + `[ 영수증으로 기록하기 ]`.
- 영수증 B-2: "영수증을 화면에 맞춰 찍어 주세요", `getUserMedia` 화면 + `[ 촬영 ]`, "사진은 30일 뒤 삭제돼요". 미지원·거부는 `<input type="file" capture>` 대체(TD-06). 촬영 → `POST /api/receipts` → recognized면 바로 checkins(method=receipt).
- EX-05(정오표 C-04): "영수증을 읽지 못했어요. 다시 찍거나, 현재 위치로 기록하거나, 장소를 검색해 주세요" + `[ 다시 찍기 ]` `[ 현재 위치로 기록 ]` `[ 장소 검색 ]` → B-3 "어디를 다녀왔나요?" 검색(receiptId 동봉), 결과 없음 "찾는 곳이 없어요. 현재 위치로 기록해 보세요".
- EX-09 하단 연한 글씨 "어디를 다녀왔는지 골라 주세요". 완료 버튼 없음.
- 로딩 "근처 장소를 찾고 있어요" / "영수증을 읽고 있어요" + 스피너.
- EX-03: fetch 예외 → IndexedDB 큐(`clientCheckinId`, proof 또는 receipt Blob) + 토스트 "연결되면 바로 기록할게요". 다음 앱 진입 때 큐 비우고 S-03에 "연결되어 기록했어요" 접두.
- 그 밖 실패: "기록하지 못했어요" + `[ 다시 시도 ]`, 입력 유지.

### S-03 완료·승격 모달 (M1) — `CheckinResultModal.tsx`, `MemoInput.tsx`
- held → "방문 기록을 확인하고 있어요" / "확인되면 횟수에 반영돼요"(횟수·날짜 숨김). visitCount 1 → "기록했어요". promoted → "2번째 방문이에요!" / "내 맛집에 올라갔어요". ≥3 → "N번째 방문이에요". 본문 "장소명 · N회 방문 · 최근 MM.DD"(format.ts).
- `[ 한 줄 메모 남기기 (선택) ]` → 입력 40자(코드포인트) 카운터 "9/40", 초과 입력 차단. 실패 "메모를 저장하지 못했어요" + `[ 다시 시도 ]`. `[ 확인 ]`.
- 렌더 실패 대체 토스트 "기록했어요".

### S-04 장소 상세 `/places/[placeId]` (M3)
- 헤더 `<` + 장소명, "성수 · 한식"(AREA_LABELS · category). needsCheck면 "확인 필요: 정보가 바뀌었을 수 있어요".
- "친구가 다시 간 기록" 행 "(O) 민수 4회 · 최근 11.05". 비면 "친구가 다시 간 기록은 아직 없어요".
- "내 기록: N회 방문 · 최근 MM.DD"(myRecord null이면 숨김).
- `[ 저장 ]`(place_detail). 외부 지도 3버튼 같은 크기: `external_map_opened`(sendBeacon) 후 `target=_blank rel=noopener`.
- "정보가 달라요" → POST reports → 토스트 "알려 주셔서 고마워요"(반복도 같음).
- 로딩: 헤더만 + 본문 스켈레톤. CTA entry_point=place_detail, 장소 미리 채우지 않음.

### S-05 기록 탭 `/records` (M4)
- `( 전체 ) ( 컬렉션 )`. 전체: "내 맛집" / "한 번 다녀온 곳" / "방문 0회인 곳"("장소명 · 방문 0회"). 메모 있으면 행 아래 회색. 행→S-04. `list_viewed`(my_record).
- 빈: "아직 기록이 없어요. 다녀온 곳이 있다면 아래 버튼으로 남겨 보세요" + CTA 강조 + `[ 가본 곳 고르기 ]`.
- 오프라인 대기 있으면 상단 "연결되면 바로 기록할게요".
- 컬렉션 탭: `list_viewed`(collection), 빈 "컬렉션을 만들어 장소를 묶어 보세요" + `[ + 새 컬렉션 ]`. 시트 "새 컬렉션", 제안 칩 (찐맛집)(부모님 모시고) 또는 직접 입력(20자), "컬렉션은 나만 볼 수 있어요", `[ 만들기 ]`. `placeCount`는 내 컬렉션 항목 수(내 수치). 표시 여부는 WF에 없음 → 표시하지 않음.
- 컬렉션 상세 `/records/collections/[id]`: 같은 행 형식, 넣기·빼기.

### S-06 친구 `/friends` (M2), 6-b `/friends/[userId]` (M5)
- `[ 초대 링크 보내기 ]`: GET invites/me → `navigator.share`(미지원이면 클립보드 복사 + 토스트, [와이어프레임 보완 필요]).
- `[ 연락처에서 찾기 ]`: Q-01 확정 — Contact Picker(`navigator.contacts.select`) 지원 브라우저에서만 버튼 노출. 미지원·거부·취소 → EX-12 "초대 링크를 보내 친구를 연결해 보세요" + `[ 초대 링크 보내기 ]`. 후보 행 `[ 요청 ]`→`[ 요청함 ]`, relation friend/incoming_request 표시 문구는 WF에 없음 → [보완 필요] 보고.
- 받은 맞팔 요청 `[ 수락 ]` `[ 나중에 ]`(나중에 = 화면에서 접기만, Q-10). 빈 "받은 요청이 없어요".
- 내 친구 이름만, 숫자 없음. 빈 "아직 연결된 친구가 없어요. 초대 링크를 보내 친구를 연결해 보세요".
- 6-b "< 민수의 내 맛집", 행 "장소명 · N회 방문 · 최근 MM.DD", `list_viewed`(friend_map), 빈 "아직 볼 수 있는 기록이 없어요", NOT_FRIEND → /friends.

### S-07 `/m/[handle]` (M5, SSR)
- 탭바 없음. "다시감" / "지은 님의 내 맛집" / "두 번 이상 다시 간 곳이에요" / 행 / "별 다섯 개보다, 친구가 세 번 간 집." / `[ 다시감 시작하기 ]`(→/welcome).
- closed: "지금은 볼 수 없는 지도예요" + 가입 버튼. open+빈: "아직 두 번 이상 다시 간 곳이 없어요" + 가입 버튼. 회원이면 랜딩·버튼 숨김, 행→S-04, 클라이언트 `session_started`(web). 오류 "지도를 불러오지 못했어요" + `[ 다시 시도 ]`. 저장 버튼·내보내기 없음.

### S-08 `/me/visibility` (M5)
- 3택 라디오(라벨+설명), 기본 friends. 링크 버튼은 link일 때만 활성, 아니면 비활성 + "링크 공개로 바꾸면 만들 수 있어요". 고정 안내 2줄.
- 토스트: link→다른 값 "링크 공개를 껐어요. 이미 보낸 링크는 열리지 않아요", →private "친구에게도 보이지 않아요". 실패 "바꾸지 못했어요" + `[ 다시 시도 ]`, 이전 값 복원(낙관적 갱신 롤백).

### S-09 `/pick` (M4)
- 빈 화면: EX-08 문구 + `[ 가본 곳 고르기 ]`(→?step=choose) `[ 친구 초대하기 ]` + 초기 기록자 "이름 · 장소 N회 · 최근 MM.DD"(정오표 C-05, 비면 숨김).
- 고르기: 칩 3개, 체크 목록(alreadyMine은 체크·비활성), "담은 곳은 '방문 0회'로 들어가요. 두 번 다녀오면 내 맛집이 돼요"(정오표 C-05②), `[ 선택한 N곳 담기 ]`(0곳 비활성, 진행 중 "담는 중이에요"). 실패 "담지 못했어요. 나중에 다시 시도하거나 친구를 초대해 보세요" + `[ 다시 시도 ]`. 시드 없음 "이 동네는 아직 고를 수 있는 곳이 없어요" + `[ 친구 초대하기 ]`.
- 담기 후 이동처는 WF에 없음 → S-05(/records)로 보내는 안 [보완 필요].

### S-10 `/welcome`, `/onboarding`, `/invite/[code]` (M2)
- 소개 "별 다섯 개보다," / "친구가 세 번 간 집." / "두 번 이상 다시 간 곳만 내 맛집이 돼요" / `[ 시작하기 ]`(→/login).
- onboarding: POST onboarding/complete → suggestion invite: "민수 님이 초대했어요" / "서로 친구가 되면 다시 간 곳을 볼 수 있어요" / `[ 맞팔하기 ]` `[ 나중에 ]` → 토스트 "민수 님과 친구가 됐어요". share_request: "지은 님에게 맞팔 요청을 보낼까요?" / "지은 님이 수락하면 친구가 돼요" / `[ 요청 보내기 ]` `[ 나중에 ]` → 토스트 "요청을 보냈어요. 지은 님이 수락하면 친구가 돼요". null → 건너뜀. 모두 다음은 /pick. 실패 "가입하지 못했어요" + `[ 다시 시도 ]`.
- 권한 요청 없음.

## 3. 공통 컴포넌트 목록

| 컴포넌트 | 쓰는 화면 |
|---|---|
| `BottomTabs` | (app) 전체(온보딩 제외) |
| `CheckinCta` | S-01, S-04, S-05, S-06 |
| `Skeleton`, `ErrorState`, `EmptyState`, `Toast` | 전체 |
| `VisitLine`(format.ts 래퍼: "N회 방문 · 최근 MM.DD") | S-03, S-04, S-05, S-06 6-b, S-07 |
| `PlaceRow`(장소명 · VisitLine, 링크 선택) | S-05, 6-b, S-07, 컬렉션 |
| `SaveButton`(`[ 저장 ]`↔`[ 저장됨 ]`) | S-01, S-04 |
| `AreaChips` | S-01, S-09 |
| `SeederList`(초기 기록자) | S-01 빈, S-09 빈 |
| `ExternalMapButtons` | S-04 |
| `BottomSheet`, `Modal`(포커스 트랩, Esc 닫기) | S-02, S-03, 컬렉션 시트 |

## 4. 리더 기본값으로 정한 보완 5건 (2026-11-22, `_workspace/00_user_decisions.md` '리더 기본값')

1. 6-b(`/friends/[userId]`)·`/me`·`/pick`에는 CTA를 숨긴다. CTA는 S-01·S-04·S-05·S-06(`/friends` 정확히 일치)에만 둔다.
2. S-09 담기에 성공하면 `/records`로 이동한다.
3. `navigator.share` 미지원: 링크를 클립보드에 복사하고 토스트 "링크를 복사했어요". 복사도 실패하면 링크를 선택 가능한 읽기 전용 입력칸으로 보여 준다(초대 링크·내 맛집 지도 링크 공통 `shareOrCopy()`).
4. 연락처 후보 행: relation=friend → 버튼 대신 회색 라벨 "이미 친구예요". relation=incoming_request → `[ 수락하기 ]`(`POST /api/friend-requests/{id}/accept`, requestId는 `GET /api/friends`의 incomingRequests에서 from.userId로 찾는다). none → `[ 요청 ]`, requested → `[ 요청함 ]`.
5. 하단 탭은 `/onboarding`에서만 숨긴다.

새 문구는 모두 `forbidden_scan.py` 통과를 확인한다.
