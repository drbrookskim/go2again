# 03 backend-dev — M2 친구 연결·가입 완료 메모 (BE 몫)

- 날짜: 2026-11-22
- 포함 REQ: REQ-03 AC-1~7, REQ-05 AC-3
- 계약 변경: **없음**. API 8개의 경로·필드·오류 코드는 api_contract v3 C절과 같다.
- 설계 구현 방식 변경 1건(계약 영향 없음): `dg_ref` 쿠키는 `/invite/[code]` 페이지가 아니라 **미들웨어**가 쓴다. Next 15에서는 서버 컴포넌트가 쿠키를 쓸 수 없어서다. tech_design TD-10의 "/invite/[code]·/m/[handle] 진입 때 쿠키를 쓴다"는 동작은 그대로다.

## 1. 구현한 API

| API | 파일 | 서비스 |
|---|---|---|
| `GET /api/friends` | `src/app/api/friends/route.ts` | `src/server/services/friends.ts` `listFriends` |
| `POST /api/friend-requests` | `src/app/api/friend-requests/route.ts` | `createFriendRequest` |
| `POST /api/friend-requests/{requestId}/accept` | `src/app/api/friend-requests/[requestId]/accept/route.ts` | `acceptFriendRequest` |
| `GET /api/invites/me` | `src/app/api/invites/me/route.ts` | `src/server/services/invites.ts` `getOrCreateMyInvite` |
| `GET /api/invites/{code}`(인증 불필요) | `src/app/api/invites/[code]/route.ts` | `getInvitePreview` |
| `POST /api/invites/{code}/accept` | `src/app/api/invites/[code]/accept/route.ts` | `acceptInvite` |
| `POST /api/contacts/match` | `src/app/api/contacts/match/route.ts` | `src/server/services/contacts.ts` `matchContacts` |
| `POST /api/onboarding/complete` | `src/app/api/onboarding/complete/route.ts` | `src/server/services/onboarding.ts` `completeOnboarding` |

공용 모듈:
- `src/lib/ref-cookie.ts`(엣지 안전): `refFromUrl`, `parseRefCookie`
- `src/domain/friends.ts`: `friendPair`, `compareByName`
- `src/domain/contacts.ts`(서버·브라우저 공용): `normalizePhoneE164`, `PHONE_HASH_RE`
- `connectFriends(tx, actor, other, channel)`: 맞팔 성립을 한 곳에서 처리한다. 순서는 Friendship 1행 생성 → 두 사람 사이에 남은 pending 요청을 accepted로 정리 → `friend_connected` 1회 기록이다. 이미 친구면 아무것도 하지 않는다.

변경한 파일:
- `src/middleware.ts`: `/invite/{code}`, `/m/{handle}` 요청 때 `dg_ref` 쿠키(JSON, httpOnly, 30일)를 쓴다.
- `src/lib/api.ts` `getRequestMeta`: `refCookie`를 추가했고, 잘못 인코딩된 쿠키 값에도 오류가 나지 않게 했다.
- `src/server/phone-hash.ts`: 솔트를 `NEXT_PUBLIC_CONTACT_HASH_SALT`로 통일했다(브라우저와 같은 값). `.env`, `.env.example`, `vitest.config.mts`도 같이 고쳤다.

## 2. 규칙 반영

- **친구 수 없음**(REQ-03 AC-4, C-5): `GET /api/friends`는 `{friends:[{userId,name}], incomingRequests:[{requestId,from,channel}]}`만 돌려준다. 친구는 이름 가나다순, 요청은 최신순이다.
- **friend_connected**(AC-5): 성립하는 순간에만 기록한다.
  - 초대 링크: `user_id`=피초대자, `channel=invite_link`
  - 요청 수락: `user_id`=수락자, `channel=contacts|request`
  - 요청만 보낸 상태나 다시 호출한 경우는 기록하지 않는다.
- **초대 링크**(AC-1, C-01, Q-11): 피초대자가 1탭하면 바로 성립하고 대기 상태가 없다. 이미 가입한 회원도 같다. 이미 친구면 `alreadyFriends: true`를 돌려주고 이벤트는 없다.
- **공유 링크 가입자**(AC-7, D-09): 온보딩이 `share_request` 제안을 준다. `POST /api/friend-requests`에 `channel=request`로 보내면 pending이 되고, 링크 주인이 수락해야 성립한다.
- **요청 오류**: `CANNOT_REQUEST_SELF` 400, `ALREADY_FRIENDS` 409, `REQUEST_EXISTS` 409(내가 이미 보냈거나 상대가 나에게 보낸 pending이 있음), `NOT_FOUND` 404, channel 값 오류는 `VALIDATION_ERROR`.
- **수락 오류**: `FORBIDDEN` 403, `ALREADY_ACCEPTED` 409, `NOT_FOUND` 404.
- **'나중에'**(Q-10): 서버 상태를 바꾸지 않으므로 API가 없다.
- **아이디 검색 없음**(AC-6, D-10): API 라우트 목록 검사 테스트로 고정했다.
- **연락처**(AC-3, Q-01):
  - 해시만 받는다(SHA-256(솔트 + E.164), 소문자 hex 64자). 형식이 아닌 값은 무시하고, 501개 이상이면 `TOO_MANY_CONTACTS`.
  - 나 자신은 빼고, relation은 `friend` / `incoming_request` / `requested` / `none`이다.
  - 해시는 저장하지 않고 이벤트도 없다. 번호는 시드에만 있다(민수 010-1111-0001, 도윤 010-1111-0002, 하나 010-1111-0003).
- **온보딩**(REQ-05 AC-3, K-05):
  - `onboardedAt IS NULL`인 행만 갱신하므로 `firstTime`과 `signup_completed`는 정확히 1회다. 이벤트에는 ref, 쿠키의 utm 3종, `dg_anon` 값이 들어간다.
  - 쿠키가 없거나 형식이 틀리면 `organic`이다. ref는 `User.signupRef`에도 저장한다.
  - 제안 규칙: 대상이 없거나, 나 자신이거나, 이미 친구면 `suggestion: null`. 다시 불러도(`firstTime: false`) 쿠키로 제안을 돌려주므로 회원 초대 흐름(Q-11)이 된다.

## 3. 테스트 결과

- `npm run typecheck` 통과 / `npm run lint` 통과 / `npm test` 18파일 157개 통과(FE 포함) / `npm run build` 성공 / `forbidden_scan.py web/src web/prisma web/scripts` 86개 파일 위반 0건.
- tech_design 5.2 M2의 BE 테스트 10개가 모두 같은 이름으로 있다(`tests/api/friends.test.ts`).
- 추가 테스트:
  - 회원이 초대 링크로 맞팔하면 남은 요청이 정리된다(Q-11).
  - 초대 오류 2종, 초대 코드 고정·URL utm.
  - 요청 오류 6종 + `VALIDATION_ERROR`, 수락 중복 409.
  - 공유 경유 요청 수락 시 `channel=request`.
  - organic·잘못된 쿠키·기존 회원·이미 친구일 때 제안 없음, 401.
  - `tests/domain/ref-cookie.test.ts`: 쿠키 생성·파싱·무시 규칙, E.164 정규화.
- 실서버 스모크(`next start`): 비회원이 `/m/h_j7e2u?utm…`에 들어가면 `dg_ref`가 생긴다 → 새 사용자 dev 로그인 → `/`가 307로 `/onboarding`에 보낸다 → `onboarding/complete` 첫 호출 `firstTime:true, ref:share, share_request(지은)`, 두 번째 호출 `firstTime:false` → 지은에게 request 요청 pending → 초대 미리보기(인증 없음) → 초대 accept로 민수와 즉시 맞팔 → 친구 목록에 민수 → `/` 200. 스모크 뒤 `npm run seed`로 dev DB를 되돌렸다.

## 4. 같이 처리한 QA 요청

- **m-4**(테스트 DB 공유): 실행마다 `prisma/test-{pid-시각}.db`와 `storage/test-receipts-{RUN_ID}`를 쓰고, teardown에서 지운다. pid가 죽은 실행이 남긴 파일만 정리한다. npm test 두 개를 동시에 돌려 둘 다 통과했다. 파일은 `vitest.config.mts`, `tests/global-setup.ts`.
- **m1-1**(PlaceStat 갱신 경쟁): `recordVisitTx`가 PlaceStat을 읽고 덮어쓰지 않는다. 이제 `upsert` + `visitCount: { increment: 1 }`로 원자적으로 늘리고, `lastVisitedAt`은 조건부 `updateMany`(`lastVisitedAt < occurredAt`일 때만)로 최댓값을 유지한다. `promoted`는 upsert가 돌려준 visitCount === 2로 판정한다. 기존 M1 테스트가 모두 통과했다. SQLite에서는 진짜 동시성 재현이 어려워 Postgres 동시 테스트는 M6 배포 체크로 남긴다.

## 5. 대기 중인 것

- **D-1 / D-15**(search 경로 `unverified` 상태, 서버 수신 시각, expiresAt = 업로드 + 30일): QA가 계약 v3.1 반영을 요청했다. 하지만 architect 공지와 main 결정이 아직 없어 고치지 않았다. 결정이 오면 바로 반영한다.
