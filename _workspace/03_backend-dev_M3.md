# 03 backend-dev — M3 홈 지역 목록·장소 상세·저장·신고 완료 메모 (BE 몫)

- 날짜: 2026-11-22
- 포함 REQ: REQ-04 AC-1~8(BE), REQ-06 AC-3·AC-4·AC-6(목록·상세 필터), REQ-07 AC-1·AC-2, REQ-10 AC-5. D-15-a(미인증 제외)도 반영했다
- 계약: D절(M3) API는 v3.1 그대로이고 변경이 없다. 리더 결정 O-M2-1·O-M2-2 때문에 **api_contract v3.2**로 올렸다(C절 contacts/match 오류 코드 추가, invites/{code} 비고 수정, 변경 이력 기록. 영향은 M2)

## 1. 구현한 API

| API | 파일 | 서비스 |
|---|---|---|
| `GET /api/areas/{area}/friend-places` | `src/app/api/areas/[area]/friend-places/route.ts` | `src/server/services/area-list.ts` `getAreaFriendPlaces` |
| `GET /api/seeder-places?area=` | `src/app/api/seeder-places/route.ts` | `src/server/services/seeders.ts` `getSeederPlaces` |
| `GET /api/places/{placeId}` | `src/app/api/places/[placeId]/route.ts` | `src/server/services/place-detail.ts` `getPlaceDetail` |
| `POST /api/saves` | `src/app/api/saves/route.ts` | `src/server/services/saves.ts` `savePlace` |
| `DELETE /api/saves/{placeId}` | `src/app/api/saves/[placeId]/route.ts` | `unsavePlace` |
| `POST /api/places/{placeId}/reports` | `src/app/api/places/[placeId]/reports/route.ts` | `src/server/services/reports.ts` `reportPlace` |

도메인(순수 함수):
- `src/domain/privacy.ts`: `visibleToFriend`, `openableByLink`, `exposableAsSeeder`
- `src/domain/order.ts`: `orderFriendPlaces`(D-05), `compareFriendVisits`, `compareVisitLines`
- `src/domain/report.ts`: `needsCheck`
- `src/server/services/friends.ts`에 `visibleFriendIdsOf`를 추가했다. 맞팔이면서 공개 범위가 friends 또는 link인 친구만 돌려준다.

## 2. 규칙 반영

- **지역 목록 대상**(REQ-04 AC-2): `visibleFriendIdsOf`(맞팔 + 나만 보기 아님)의 PlaceStat 중 visitCount ≥ 2이고 `place.area`가 그 상권인 것.
  - 나 자신은 맞팔 목록에 없으므로 자동으로 빠진다.
  - PlaceStat은 인증 방문만 센다. 미인증(D-15-a)과 보류 방문은 처음부터 들어가지 않는다.
- **정렬**(AC-3, D-05): 친구 방문 합계 ↓ → 친구 최근 방문일 ↓ → placeId. 합계는 정렬에만 쓰고 응답에 넣지 않는다(C-5, TD-16).
  - 카드 안 친구 순서: visitCount ↓ → lastVisitedAt ↓ → 이름 → userId.
- **5곳**(AC-4): 응답은 정렬된 전체 목록에 `initialLimit: 5`를 붙인다. `[ 더 보기 ]`는 `items.length > initialLimit`일 때만 화면이 띄운다(TD-15). 계약에 `hasMore` 필드는 없다. 테스트 이름에 hasMore가 들어 있는 것은 tech_design 이름을 그대로 쓴 것이다.
- **초기 기록자**(AC-7, D-13): `items`가 비었을 때만 `seeders`를 채운다.
  - 대상: `isSeeder`이고, 동의(`seederConsentAt`)가 있고, 나만 보기가 아닌 사람. 나 자신은 뺀다.
  - 정렬: visitCount ↓ → lastVisitedAt ↓ → placeId, 최대 5행.
  - `/api/seeder-places`는 area를 빼면 3개 상권 전체에서 고른다. outside 같은 값은 `INVALID_AREA`.
- **장소 상세**(AC-8, REQ-06 AC-6):
  - `friendRecords`: 기록이 보이는 맞팔 친구 중 visitCount ≥ 2인 사람만. 나만 보기 친구는 흔적 없이 빠지며, 공개 범위나 사용자 id는 응답 어디에도 없다.
  - `myRecord`: visitCount가 0이면(담기만 했거나 미인증만 있으면) null.
  - `needsCheck`: Report 행 수(같은 사람 반복 = 1행, 유니크) ≥ 3.
- **저장**(REQ-07 AC-1):
  - source는 `friend_list` 또는 `place_detail`만 받는다. 그 밖은 `VALIDATION_ERROR`.
  - 저장되지 않은 상태에서 저장할 때만 `place_saved`(session_id는 `X-Dasigam-Session` 헤더, saved_at은 서버 시각)를 기록한다. 이미 저장 중이면 이벤트 없이 200.
  - 해제는 `removedAt`만 기록한다. 다시 저장하면 savedAt을 새로 찍고 removedAt을 null로 되돌린다.
  - 없는 장소는 저장·해제 모두 `PLACE_NOT_FOUND`(해제의 404는 계약에 없던 해석).
- **신고**(REQ-10 AC-5): 본문 없음. `(userId, placeId)` upsert라 같은 사람이 반복 신고해도 1건이다. 응답에 신고 수를 넣지 않는다.
- **위치 미사용**(REQ-06 AC-4): 홈·지역 목록 코드에 위치 API 호출이 없음을 정적 검사 테스트로 고정했다. 검사 범위는 BE 서비스·라우트와 FE `(app)/page.tsx`·`components/home`이다.

## 3. 리더 결정 O-M2-1·O-M2-2 반영 (M2 영역)

### O-M2-1 연락처 매칭 열거 방지
- 제한값은 `src/domain/constants.ts`에 둔다.
  - 요청당 500개(`CONTACT_MATCH_MAX`, 기존): 넘으면 400 `TOO_MANY_CONTACTS`이고 누적에 넣지 않는다.
  - 최근 60분 요청 10회(`CONTACT_MATCH_HOURLY_REQUEST_LIMIT`)
  - 하루(KST 달력일) 누적 해시 1,000개(`CONTACT_MATCH_DAILY_HASH_LIMIT`). 보낸 배열 길이 기준이다(형식이 틀린 값으로 우회하지 못하게).
  - 넘으면 429 `RATE_LIMITED`이고 매칭하지 않는다. 한도를 넘은 요청은 기록하지 않는다.
- 새 모델 `ContactMatchLog {userId, hashCount, createdAt}`를 추가했다. 해시 값은 저장하지 않는다. 마이그레이션은 `20261122133437_contact_match_log`.
- 계약 v3.2: contacts/match 오류에 429 `RATE_LIMITED`를 추가하고 제한 규칙을 적었다. `ErrorCode` 타입에도 넣었다.
- 화면 문구는 WF에 없다. 계약에 `[결정 필요]`로 표시하고, EX-12 초대 링크 안내를 기본값으로 제안했다.
- 테스트(`tests/api/contacts-limit.test.ts`):
  - 상수 값
  - 시간당 10회 초과 → 429, 다른 사용자는 영향 없음, 60분 1초 뒤 다시 허용
  - 하루 1,000개 초과 → 429, 누적 1,000 유지, KST 다음 날 다시 허용
  - 501개 → 400이고 기록 없음
  - 기록에 해시 값이 없음

### O-M2-2 귀속 규칙
- `src/lib/ref-cookie.ts`에 `shouldWriteRef(existing, next)`를 추가했다. 이미 invite 값이면 share로 덮지 않는다. share는 share나 invite로, invite는 새 invite로 덮는다.
- `src/middleware.ts`는 요청의 기존 `dg_ref`를 읽어 이 함수로 판단한 뒤 쓴다.
- 테스트는 `tests/domain/ref-cookie.test.ts`의 O-M2-2 2개다. 실서버에서도 `/invite/iv_k3m9` → `/m/h_j7e2u` 순서로 들어가면 `dg_ref`가 invite로 남는 것을 확인했다.

## 4. 테스트 결과

- `npm run typecheck` 통과 / `npm run lint` 통과 / `npm test` 22파일 187개 통과(FE 포함) / `npm run build` 성공 / `forbidden_scan.py web/src web/prisma web/scripts` 112개 파일 위반 0건 / `npm run seed` 성공.
- tech_design 5.2 M3 테스트 12개가 모두 같은 이름으로 있다. `REQ-07 AC-3` deeplink는 FE 테스트(`tests/fe/`)다. BE 테스트는 `tests/api/home.test.ts`에 있다.
- 추가 테스트:
  - 나 자신 제외, 초기 기록자가 나만 보기로 바꾸면 제외, 친구 목록이 있으면 seeders 비움
  - seeder-places 전체·상권별·`INVALID_AREA`
  - D-15-a: 미인증 3건은 목록·상세에 없음
  - saved는 해제 안 된 내 저장만 반영
  - myRecord null·값, 상세 404
  - 저장·해제·재저장 이벤트 흐름과 오류
  - 401
- 실서버 스모크(`next start`, usr_me):
  - 성수 목록 순서: sn_01(민수4/지은3) → sn_03 → sn_04 → sn_02 → sn_07 → sn_08 → sn_05, initialLimit=5
  - 을지로는 items 0, seeders는 서연 2행(준호 제외)
  - 상세는 친구 기록 2명, myRecord null
  - 저장 → 해제, 신고, INVALID_AREA, 귀속 규칙
  - 스모크 뒤 `npm run seed`로 dev DB를 되돌렸다.

## 5. 메모

- 시드의 기준 시각은 seed 실행 시각이다. 그래서 dev DB의 lastVisitedAt은 실행 시각을 기준으로 n일 전이다. 테스트는 `seedDb(NOW)`로 고정한다.
- FE 참고: 지역 목록의 `item_count`(area_list_opened)는 응답 `items.length`(5개로 자르기 전 전체)다(Q-08).
