# 03 frontend-dev — M5-FE 완료 메모

- 날짜: 2026-11-23
- 범위: REQ-05(AC-1·2·4·5), REQ-06(AC-2·3·6), REQ-14. S-07 `/m/[handle]`, S-08 공개 범위, 6-b 친구 지도, 내 맛집 지도 링크 공유
- 기준: WF v3 S-06 6-b·S-07·S-08, api_contract v3.3 F절·페이지 데이터 계약, D-01, EX-10, 리더 기본값 1·3
- 계약 변경: 없음. 실제 M5 API와 `getPublicMap`에 붙였다.
- 함께 반영: QA M4 m4fe-1. 컬렉션 넣기 후보도 기록 탭과 같은 표기 함수 `src/components/records/rows.ts`를 쓴다.

## 1. 만든 것 (`web/`)

| 파일 | 내용 |
|---|---|
| `src/app/m/[handle]/page.tsx` (+ `loading.tsx`, `error.tsx`) | S-07 SSR. `getPublicMap(handle, {userId, anonId: dg_anon, utm})`를 렌더당 1번만 부른다(`generateMetadata` 없음). share_link_opened는 이 함수가 기록한다. 화면: "다시감" / "지은 님의 내 맛집" / "두 번 이상 다시 간 곳이에요" / 행 "장소명 · N회 방문 · 최근 MM.DD" / "별 다섯 개보다, 친구가 세 번 간 집." / `[ 다시감 시작하기 ]`(→ /welcome). closed면 "지금은 볼 수 없는 지도예요" + 가입 버튼(EX-10). 0곳이면 "아직 두 번 이상 다시 간 곳이 없어요" + 가입 버튼. 회원이 열면 랜딩과 가입 버튼을 숨기고, 행을 누르면 S-04로 가며, `session_started(platform=web)`를 보낸다(SessionStart). 로딩은 스켈레톤, 오류는 "지도를 불러오지 못했어요" + `[ 다시 시도 ]`. 탭바·저장·내보내기·권한 요청 없음 |
| `src/app/(app)/me/visibility/page.tsx` + `src/components/share/VisibilityScreen.tsx` | S-08. `< 공개 범위`, "내 맛집 목록을 누구에게 보여 줄까요?", 라디오 3개(라벨 + 설명). 기본은 친구 공개. 바꾸는 즉시 PATCH하고, 실패하면 "바꾸지 못했어요" + `[ 다시 시도 ]`이며 선택은 이전 값으로 되돌린다. 토스트: 링크 공개를 끄면 "링크 공개를 껐어요. 이미 보낸 링크는 열리지 않아요", 나만 보기로 바꾸면 "친구에게도 보이지 않아요". `[ 내 맛집 지도 링크 만들기 ]`는 링크 공개일 때만 활성이고, 아닐 때는 "링크 공개로 바꾸면 만들 수 있어요". 누르면 POST share-links → shareOrCopy(공유 시트 → 복사 토스트 → 읽기 전용 링크 입력칸). 위치 안내 2줄 |
| `src/app/(app)/friends/[userId]/page.tsx` + `src/components/share/FriendMapScreen.tsx` | 6-b. `< 민수의 내 맛집`, 서버 정렬 그대로(방문 횟수 ↓ → 최근 방문일 ↓). 행을 누르면 S-04. 비면 "아직 볼 수 있는 기록이 없어요"(나만 보기와 같은 문구). NOT_FRIEND면 /friends로 돌아간다. `list_viewed(friend_map)`. 공통 CTA 없음 |
| `src/components/share/{BackHeader,copy}.tsx/ts` | 뒤로 헤더, 문구 모음 |

미인증·보류 수치와 친구 수는 어느 화면에도 없다. 응답에도 없다.

## 2. 테스트·확인

- `tests/fe/share-m5.test.tsx`(DB 접근 없음, 서버 의존은 모킹)
  - S-08: `REQ-06 AC-2·AC-3`(3택·기본·버튼 비활성·안내), `REQ-05 AC-2`(링크 공개 → 링크 만들기 → 복사), `EX-10` 토스트 2종, 저장 실패 되돌림
  - 6-b: `REQ-14 AC-5`(list_viewed friend_map·행·링크), `REQ-14 AC-3·REQ-06 AC-6`(빈 문구·NOT_FRIEND)
  - S-07: `REQ-05 AC-1·AC-2`(비회원·utm 전달·렌더당 1회·session_started 없음), 회원(랜딩 숨김·행 링크·session_started web), `REQ-05 AC-4·EX-10`, 빈 화면
- headless Chrome(390×844)과 실서버(scratchpad 복사본). 스크립트: `scratchpad/fe-scripts/m5_flow.mjs`, `m5_public.mjs`
  - usr_me: /me → 공개 범위. 기본 친구 공개이고 링크 버튼은 비활성
  - 링크 공개로 바꾸면 버튼이 활성된다. 링크를 만들면, headless라 공유 시트와 클립보드가 없어 링크 입력칸이 나온다: `/m/h_x82kq?utm_source=share&utm_medium=link&utm_campaign=sl_…&ref=h_x82kq`
  - `/friends/usr_minsu`: "민수의 내 맛집", 6행 정렬, CTA 없음, list_viewed(friend_map)
  - 쿠키를 지운 비회원이 공유 링크를 열면 목록·랜딩·가입 버튼이 보이고, 탭바와 행 링크는 없다
  - 없는 handle: "지금은 볼 수 없는 지도예요" + 가입 버튼
  - 회원(지은)이 열면 랜딩이 숨고 행 링크 1개가 생긴다
  - 가로 스크롤 없음, 예외 0

## 3. 리더 확인이 필요한 점

1. **회원 열람의 session_started**: 같은 탭에서 이미 앱 세션이 있으면(30분 안) `/m`을 열어도 새 `session_started(platform=web)`를 보내지 않는다. 세션당 1회 규칙(tech_design 7절)을 따른 것이다. 새 탭이나 새 세션에서 열면 web으로 보낸다. WF S-07은 "열릴 때"라고 적고 있어 해석 확인이 필요하다.
2. **닫힌 지도에서 회원**: closed 상태에서도 가입 버튼은 비회원에게만 보인다. 회원에게는 "지금은 볼 수 없는 지도예요"만 보인다(WF에 회원 closed 상태가 없음).
3. **링크 만들기 실패**: 0-4 토스트로 처리한다. VISIBILITY_NOT_LINK면 "링크 공개로 바꾸면 만들 수 있어요"를 띄운다.
4. **스모크와 dev.db**: scratchpad 복사본은 `node_modules`를 원본과 공유한다. 그래서 Prisma(sqlite, schema 상대 경로)가 원본 `web/prisma/dev.db`를 썼을 수 있다. 지금 원본 DB는 사용자 9명·이벤트 0건으로 시드 상태로 보인다. dev 데이터에 기대어 확인하기 전에는 `npm run seed`를 권한다.

## 4. 전체 검증

- `npm run typecheck` 통과(오류 0), `npm run lint` 통과, `npm test` 32파일 273개 모두 통과(backend 포함, friends.test.ts 라우트 목록은 backend가 고침), `forbidden_scan.py web/src web/prisma web/tests/fe` 180개 파일 위반 0건.
- 리더가 말한 records-pick Q-15 heldCount 실패는 계약 v3.3 타입(`heldCount` 필수)에 맞춰 테스트 데이터를 고쳐 해소했다(M4 QA 통과 시점에 이미 반영).
