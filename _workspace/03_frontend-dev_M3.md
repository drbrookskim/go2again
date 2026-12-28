# 03 frontend-dev — M3-FE 완료 메모

- 날짜: 2026-11-22
- 범위: REQ-04(AC-1~8), REQ-06(AC-3·4·6, 목록·상세), REQ-07(AC-1·3·4), REQ-10 AC-5. S-01 홈, S-04 장소 상세
- 기준: WF v3 S-01·S-04·0-3(정오표 C-05), api_contract v3.2 D절, tech_design 6.1, D-05·D-08·D-13·D-14, TD-15·16·20
- 계약 변경: 없음. 실제 M3 API 6개에 붙였다.
- 함께 반영: 리더 결정(없는 초대 코드 토스트, 연락처 429) — M2 메모와 M2 재검사(통과) 참고

## 1. 만든 것 (`web/`)

| 파일 | 내용 |
|---|---|
| `src/app/(app)/page.tsx` + `src/components/home/HomeScreen.tsx` | S-01. "다시감" 아래에 상권 칩 (성수)(연남)(을지로)을 둔다. 기본 상권은 localStorage에 저장한 마지막 상권이고, 첫 진입은 성수. 제목은 "{상권} · 친구가 다시 간 곳". 카드는 처음 `initialLimit`(5)개만 보이고, `items.length > 5`일 때만 `[ 더 보기 ]`를 띄운다(네트워크 호출 없이 펼침, TD-15). 빈 상권(EX-08)은 안내 문구 + `[ 가본 곳 고르기 ]`(/pick) `[ 친구 초대하기 ]`(/friends) + 초기 기록자를 보여 준다. 로딩 중에는 칩을 남기고 카드 영역만 스켈레톤, 오류는 0-4 |
| `src/components/home/{AreaChips,FriendPlaceCard,SeederList,copy}.tsx/ts` | 칩(aria-pressed, 44px). 카드는 장소명 + "민수 4회 · 지은 3회 다시 감"(응답 순서) + `[ 저장 ]`이고, 누르면 S-04. 초기 기록자는 "서연 · 장소 N회 · 최근 MM.DD"(정오표 C-05)이며 행이 없으면 숨긴다 |
| `src/app/(app)/places/[placeId]/page.tsx` + `src/components/place/PlaceDetailScreen.tsx` | S-04. `<` 뒤로 + 장소명, "성수 · 한식"(상권 밖은 분류만). 확인 필요 라벨(EX-07). "친구가 다시 간 기록" 행은 "민수 4회 · 최근 11.05"이고, 없으면 "친구가 다시 간 기록은 아직 없어요". "내 기록: N회 방문 · 최근 MM.DD"는 myRecord가 없으면 숨긴다. 그 아래 `[ 저장 ]`, 외부 지도 3버튼, "정보가 달라요"(텍스트 입력 없이 신고, 토스트 "알려 주셔서 고마워요", 반복해도 같은 토스트). 로딩 중에는 헤더와 스켈레톤, 오류는 0-4. 이 화면에서 체크인하면 내 기록 줄을 다시 읽는다 |
| `src/components/place/SaveButton.tsx` | `[ 저장 ]` ↔ `[ 저장됨 ]`, 다시 누르면 해제(DELETE). 누르는 즉시 바꿔 보이고, 실패하면 되돌리며 0-4 토스트. source는 friend_list(S-01)와 place_detail(S-04). 저장 수는 표시하지 않는다 |
| `src/components/place/ExternalMapButtons.tsx` | 네이버 지도·카카오맵·구글 지도를 같은 크기로 둔다. URL은 `deeplink.ts`로만 만든다. `target=_blank rel=noopener`. 누르면 `external_map_opened`(place_id, target_app, source=place_detail, session_id)를 sendBeacon으로 보낸다 |

## 2. 계측

- `area_list_opened`(area, session_id, opened_at, item_count=items.length): 첫 진입의 기본 상권(Q-08)과 칩을 탭할 때. opened_at은 목록을 연 시각(K-06 시작)이고, 이벤트는 응답을 받은 뒤 1회 보낸다.
- `list_viewed`(area): 홈 목록을 처음 볼 때 1회.
- `place_saved`: 서버가 기록한다(`X-Dasigam-Session` 헤더).
- `external_map_opened`: S-04 버튼(K-06 종료).
- 실제 브라우저에서 `/api/events` 본문을 확인했다(4절).

## 3. 숫자 노출

카드와 상세에 보이는 숫자는 친구별 방문 횟수와 최근 방문일, 내 방문 횟수뿐이다. 친구 수·저장 수·방문 합계·신고 수는 없다. 컴포넌트 테스트가 카드에 "N회" 말고 다른 숫자가 없음을 확인한다. 앱 안 지도 SDK와 위치 권한 요청이 없다. `[목록|지도]` 토글(P2)은 넣지 않았다(리더 허용).

## 4. 테스트·확인

- `tests/fe/home-place.test.tsx`(DB 접근 없음)
  - tech_design FE 완료 조건: `REQ-04 AC-1: 상권 칩 탭 시 area_list_opened(area, item_count)`, `REQ-07 AC-3: 외부 지도 버튼이 external_map_opened(target_app, source=place_detail) 후 이동`
  - 마지막으로 본 상권, AC-4 5곳·더 보기, AC-5 카드 표기·다른 숫자 없음, EX-08·AC-7 초기 기록자 표시·숨김
  - REQ-07 저장·해제·실패 되돌림, 0-4 오류
  - `REQ-06 AC-4` 홈 코드에 위치 API 없음(정적 검사)
  - S-04 친구 행·내 기록·상권 분류, 빈 친구 기록·내 기록 숨김·EX-07 라벨, 상세 저장 source, 신고 반복, 뒤로·로딩
- 전체: `npm test` 26파일 231개 통과(backend 포함), typecheck·lint 통과, `forbidden_scan.py web/src web/prisma web/tests/fe` 146개 파일 위반 0건.
- 실서버(scratchpad 복사본 `next start -p 3111`) + headless Chrome(390×844, `scratchpad/fe-scripts/m3_flow.mjs`), usr_me로 로그인
  - 홈 성수: 카드 5개 → `[ 더 보기 ]` 후 7개. 첫 카드 "성수 골목국수 / 민수 4회 · 지은 3회 다시 감 / 저장". 가로 스크롤 없음
  - 을지로: 빈 안내 + 초기 기록자
  - `/api/events`: session_started(app), area_list_opened(seongsu, item_count 7), list_viewed(area), area_list_opened(euljiro, item_count 0)
  - `/places/pl_sn_01`: 친구 행 2개, 외부 지도 3개 URL이 tech_design 6.1 형식과 같음(카카오는 좌표 link/map), CTA 있음, 예외 0
- 실기기에서 외부 지도 앱으로 넘어가는지는 확인하지 못했다(Q-06 네이버 지도 포함).

## 5. 리더 확인이 필요한 점

1. `[목록|지도]` 토글(P2)을 생략했다. 넣을 때는 정적 상권 지도(TD-20)만 쓴다.
2. 저장·신고가 실패하면 0-4 문구를 토스트로 보인다(WF에 문구가 없음).
3. S-04의 장소 없음(404)은 WF에 상태가 없어 0-4 서버 오류 문구 + `[ 다시 시도 ]`로 처리했다.
