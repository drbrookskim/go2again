# 03 frontend-dev — M2-FE 완료 메모 (+ M1 수정·D-15 반영)

- 날짜: 2026-11-22
- 범위: REQ-03 전체, REQ-05 AC-3. S-06 친구(6-b 제외), S-10 소개·가입 후 맞팔 제안, `/invite/[code]`
- 기준: WF v3 S-06·S-10, api_contract v3.1 C절, decisions C-01·D-09·D-10·Q-01·Q-10·Q-11, 리더 기본값 3·4·5
- 계약 변경: 없음. 실제 M2 API 8개에 붙였다(목 없음).

## 1. 만든 것 (`web/`)

| 파일 | 내용 |
|---|---|
| `src/app/(app)/friends/page.tsx` + `src/components/friends/FriendsScreen.tsx` | S-06. `[ 초대 링크 보내기 ]`(GET invites/me → `shareOrCopy`: 공유 시트 → 복사 + 토스트 "링크를 복사했어요" → 읽기 전용 링크 입력칸). `[ 연락처에서 찾기 ]`는 Contact Picker 지원 브라우저에서만 보인다(Q-01). 미지원·거부 시 EX-12 "초대 링크를 보내 친구를 연결해 보세요". 후보 행: none `[ 요청 ]`→`[ 요청함 ]`, requested `[ 요청함 ]`, friend 회색 "이미 친구예요", incoming_request `[ 수락하기 ]`(받은 요청 수락과 같은 API, 리더 기본값 4). 받은 맞팔 요청 `[ 수락 ]` `[ 나중에 ]`(나중에는 화면에서 접기만, Q-10). 내 친구는 이름만 보이고 숫자는 없다(AC-4). 이름을 누르면 `/friends/{userId}`(6-b, M5). 빈 문구·로딩·오류(0-4) 포함 |
| `src/app/welcome/page.tsx` | S-10 소개 "별 다섯 개보다," / "친구가 세 번 간 집." / "두 번 이상 다시 간 곳만 내 맛집이 돼요" / `[ 시작하기 ]`(→ /login, `?next=`는 같은 사이트 경로만). 권한 요청 없음 |
| `src/app/(app)/onboarding/page.tsx` + `src/components/friends/OnboardingScreen.tsx` | 진입 시 `POST /api/onboarding/complete`를 1회 부른다. invite 제안이면 "민수 님이 초대했어요" `[ 맞팔하기 ]`(1탭 즉시 맞팔, C-01) → 토스트 "민수 님과 친구가 됐어요". share_request 제안이면 "지은 님에게 맞팔 요청을 보낼까요?" `[ 요청 보내기 ]`(channel=request. 409 REQUEST_EXISTS·ALREADY_FRIENDS는 보낸 것으로 처리) → 토스트 "요청을 보냈어요. 지은 님이 수락하면 친구가 돼요". `[ 나중에 ]`. 모두 다음은 /pick이고, 제안이 없으면 바로 /pick. 가입 실패 시 "가입하지 못했어요" + `[ 다시 시도 ]`. 하단 탭 없음 |
| `src/app/invite/[code]/page.tsx` | 서버에서 `getInvitePreview`로 확인한 뒤 회원은 `/onboarding?invite=` , 비회원은 `/welcome`으로 보낸다(dg_ref는 미들웨어가 기록) |
| `src/lib/contacts.ts` | Contact Picker 감지, `pickContactPhones()`(E.164 정규화·중복 제거·500개 상한), `hashPhone`(WebCrypto SHA-256(솔트+E.164), 서버 해시와 같은 값) |
| `src/components/friends/copy.ts`, `src/components/ui/Avatar.tsx` | 문구 모음, `(O)` 아바타 |

## 2. M1 후속 수정(QA M1-FE-1·2·3, 리더 결정 5, D-15)

- **M1-FE-1 (Major)** `src/lib/offline-queue.ts`
  - 4xx만 빼고, 5xx는 `attempts`를 올려 큐에 남긴 채 멈춘다.
  - `MAX_SERVER_ATTEMPTS`(5)번 이어지면 뺀다.
  - 영수증 업로드는 됐는데 체크인이 실패하면, 그 건을 체크인 항목으로 바꿔 남긴다(재업로드 없음).
- **M1-FE-2 (리더 결정)**: 빼낸 건이 있으면 다음 진입 때 토스트 "오프라인 기록 N건을 저장하지 못했어요"를 띄운다.
- **M1-FE-3** `src/lib/camera.ts`: 카메라가 4초 안에 응답하지 않으면 파일 입력으로 바꾸고, 늦게 열린 스트림은 닫는다.
- **D-15 (계약 v3.1)**
  - S-03은 응답 `status === 'unverified'`일 때 "기록했어요. 영수증이나 위치로 인증하면 내 맛집 횟수에 들어가요"만 보이고 횟수·날짜를 숨긴다. 오프라인 반영 결과에도 같은 기준을 쓴다.
  - 요청 method로 판단하던 임시 분기는 지웠다.
  - 오프라인 큐는 담은 시각을 `capturedAt` 참고값으로 보낸다(D-15-b).

## 3. 테스트(DB 접근 없음)

- `tests/fe/friends-onboarding.test.tsx`
  - `REQ-03 AC-4`: 숫자 없음, 아이디 검색 없음
  - `REQ-03 AC-2·AC-5`: 수락, 나중에
  - `Q-01·EX-12`: 미지원
  - `REQ-03 AC-3`: 해시만 보냄, 관계별 행
  - `EX-12`: 거부
  - `REQ-03 AC-1·리더 기본값 3`: 복사 토스트
  - 빈 화면, WF 0-4 오류
  - `REQ-03 AC-1(C-01)`: 맞팔하기
  - `REQ-03 AC-7(D-09)`: 요청 보내기, 409 처리
  - 제안 없음·나중에, 가입 실패
- `tests/fe/contacts-hash.test.ts`: `REQ-03 AC-3: 브라우저 해시 = 서버 해시(시드 민수 010-1111-0001)`, Contact Picker 미지원, 정규화·중복 제거·거부
- `tests/fe/checkin-flow.test.tsx` 추가분: 5xx 유지 후 재전송, 5xx 상한, 영수증 변환, 4xx 거절 토스트, D-15 unverified 화면·오프라인·capturedAt
- `tests/fe/camera.test.ts`: 카메라 시간 제한
- tech_design M2 FE 완료 조건 `REQ-03 EX-12: 연락처 미지원·거부 시 후보 영역 숨김과 초대 링크 안내`는 위 Q-01·EX-12 테스트 두 개다.

## 4. 확인 결과

- `npm run typecheck` 통과, `npm run lint` 통과, `npm test` 20파일 167개 통과(backend 포함), `forbidden_scan.py web/src web/prisma web/tests/fe` 119개 파일 위반 0건.
- 실서버 스모크(scratchpad 복사본 `next start -p 3111`):
  - `/welcome` 200, 문구 3줄
  - 비회원 `/invite/iv_k3m9` → 307 /welcome, dg_ref 쿠키 기록됨
  - 새 dev 사용자로 `/`에 가면 307 /onboarding. 회원이 `/invite/iv_k3m9`를 열면 307 `/onboarding?invite=iv_k3m9`
  - `onboarding/complete`는 invite 제안(민수)을 준다. `invites/iv_k3m9/accept`는 처음에 alreadyFriends false, 다시 부르면 true
  - `/api/friends`에 민수가 있다. `/friends` 200
- 실기기 Contact Picker(안드로이드 Chrome)와 OS 공유 시트는 확인하지 못했다.

## 5. 리더 확인이 필요한 점(보수적으로 구현함)

1. **없는 초대 코드**: WF에 상태가 없다. 비회원은 /welcome, 회원은 홈으로 보내고 안내는 하지 않는다.
2. **맞팔하기·요청 보내기 API 실패**: WF에 문구가 없어 0-4 문구("연결이 불안정해요"/"잠시 후 다시 시도해 주세요")와 `[ 다시 시도 ]`를 썼다.
3. **연락처 매칭 결과 0명**: EX-12 문구 "초대 링크를 보내 친구를 연결해 보세요"를 다시 썼다.
4. **초대 링크 조회·요청·수락 실패**: 0-4 문구를 토스트로 띄운다.
5. **수락 뒤 토스트 없음**: S-06에서 요청을 수락해도 토스트가 없다(WF에 없음). 친구 목록이 바로 갱신된다.
