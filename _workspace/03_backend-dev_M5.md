# 03 backend-dev — M5 공개 범위·공유 링크·공개 지도·친구 지도 완료 메모 (BE 몫)

- 날짜: 2026-11-22
- 포함 REQ: REQ-05 AC-1·2·4·5(+AC-3은 M2), REQ-06 AC-2·AC-3·AC-6, REQ-14 AC-1~4, D-15-a·Q-15(수치 노출 금지)
- 계약 변경: **없음**(F절 v3 그대로). `/m/[handle]` 데이터는 계약 "페이지 데이터 계약"(TD-18)대로 서비스 함수를 직접 호출한다.

## 1. 구현한 것

| 대상 | 파일 | 서비스 |
|---|---|---|
| `GET /api/me` | `src/app/api/me/route.ts` | `src/server/services/visibility.ts` `getMe` |
| `PATCH /api/me/visibility` | `src/app/api/me/visibility/route.ts` | `setVisibility` |
| `POST /api/share-links` | `src/app/api/share-links/route.ts` | `src/server/services/share-links.ts` `createShareLink` |
| `GET /api/friends/{userId}/places` | `src/app/api/friends/[userId]/places/route.ts` | `src/server/services/friend-map.ts` `getFriendMap` |
| `/m/[handle]` 데이터(공개 API 없음) | FE 페이지가 호출 | `src/server/services/public-map.ts` `getPublicMap(handle, viewer)`, `utmFromSearchParams` |

도메인: `src/domain/order.ts`에 `orderFriendMap`을 추가했다. 공통 함수 `myPlacesOf(ownerId)`는 인증 visitCount ≥ 2, 정렬 visitCount ↓ → lastVisitedAt ↓ → placeId이고, 친구 지도와 공개 지도가 같이 쓴다.

## 2. 규칙 반영

- **공개 범위**(REQ-06 AC-2·AC-3):
  - 허용 값은 `private`·`friends`(기본, D-01)·`link` 3개뿐이다. 그 밖은 400 `INVALID_VISIBILITY`이고 값이 바뀌지 않는다.
  - 바꾸는 즉시 모든 응답에 반영된다. 목록·상세·친구 지도·공개 지도가 요청마다 visibility를 보기 때문이다.
- **공유 링크**(REQ-05 AC-2·AC-5):
  - `link`일 때만 `ShareLink`(code `sl_xxxxxx`)를 만든다. 아니면 403 `VISIBILITY_NOT_LINK`.
  - URL 형식: `{APP_BASE_URL}/m/{handle}?utm_source=share&utm_medium=link&utm_campaign={code}&ref={handle}`.
  - 파일 내보내기 라우트는 없다(라우트 목록 검사 테스트).
- **공개 지도**(REQ-05 AC-1·AC-4, EX-10):
  - `link`면 `state: open`이고 owner와 내 맛집 목록을 준다(상권 밖 포함).
  - friends·private·없는 handle·형식이 틀린 handle은 구분하지 않고 `state: closed, owner: null, items: []`다.
  - handle이 실제 사용자이면 state와 무관하게 렌더 때 `share_link_opened`를 1회 기록한다. 속성은 link_owner_id, anon_id, is_member, utm 3종을 그대로 담는다.
  - 없는 handle은 기록하지 않는다. `viewerIsMember`는 viewer.userId가 있는지로 정한다.
  - `dg_ref` 쿠키는 미들웨어가 같은 요청에서 쓴다(invite가 이미 있으면 덮지 않음, O-M2-2).
- **친구 지도**(REQ-14, REQ-06 AC-6):
  - 맞팔이 아니면(요청 상태 포함), 없는 사용자이거나 나 자신이면 403 `NOT_FRIEND`다. 존재 여부를 드러내지 않는다.
  - 나만 보기 친구는 `items: []`라서 기록 없는 친구와 같은 응답이다. 공개 범위 필드도 없다.
  - 상권 구분이 없다(outside 포함). 담기(0회)와 1회는 빠진다.
- **수치 노출 금지**(D-15-a, Q-15, C-5): 친구 지도·공개 지도는 `PlaceStat.visitCount`(인증만)와 `lastVisitedAt`만 쓴다. 미인증·보류 건수와 그 필드는 없다.

## 3. 테스트 결과

- `tests/api/public.test.ts` 13개 통과. tech_design M5의 BE 테스트 14개가 모두 같은 이름으로 있다(`REQ-14 AC-5`는 FE 몫).
- `tests/api/records.test.ts`의 `REQ-08 AC-3`에 친구 지도·공개 지도 단언을 더했다(M4 남은 부분).
- `tests/api/friends.test.ts`의 `REQ-03 AC-6` 라우트 목록에 `friends/[userId]/places`를 넣었다. 검색이 아닌 친구 지도라서다. frontend도 같은 지적을 했다.
- 전체: typecheck 통과(BE·tests/api 오류 0. 중간에 `tests/fe/records-pick.test.tsx`가 Q-15 heldCount로 실패했는데 frontend 작업 중인 파일이다) / lint 통과 / forbidden_scan(src·prisma·scripts) 154개 파일 위반 0건 / `npm run build` 성공.
  - 마지막 전체 npm test 결과: 254개 중 friends AC-6(고침)과 FE records-pick 1건만 실패했다. AC-6은 고친 뒤 단독 실행 16개가 통과했다.
- 실서버 스모크(`next start`, usr_me):
  - `/api/me`
  - share-links: friends일 때 403 → link로 바꾼 뒤 code·url 생성
  - `INVALID_VISIBILITY`
  - 친구 지도: 민수 목록, 유나 `items: []`, 도윤 `NOT_FRIEND`
  - `/m/[handle]` 페이지는 FE 미구현이라 404다. getPublicMap은 단위 테스트로 검증했다.
  - 스모크 뒤 `npm run seed`로 되돌렸다.

## 4. FE 연결 안내(전달함)

- `/m/[handle]` 서버 컴포넌트는 `getPublicMap(handle, { userId: await getSessionUserId(), anonId: dg_anon 쿠키, utm: utmFromSearchParams(searchParams) })`를 **렌더당 1회만** 부른다. 다시 부르면 이벤트가 중복된다.
- 회원 열람의 `session_started(platform=web)`는 클라이언트가 보낸다.
