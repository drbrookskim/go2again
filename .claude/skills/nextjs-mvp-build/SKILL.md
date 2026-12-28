---
name: nextjs-mvp-build
description: "다시감 MVP 웹앱(Next.js App Router + TypeScript + Prisma + Tailwind)을 설계·구현하는 기술 규약. 기술 설계 문서·API 계약 작성, DB 스키마, API 라우트, 화면 구현, 체크인·재방문 집계·친구 연결·공유 링크·계측 이벤트 구현 규칙을 담는다. '기술 설계', 'API 계약', 'DB 스키마', '다시감 구현', '체크인 API 만들어줘', '홈 화면 구현', '모듈 개발', '버그 고쳐줘(다시감 web/)' 같은 요청에 사용한다. 기획 문서 작성은 prd-writing, 검증은 integration-qa를 쓴다."
---

# 다시감 MVP 구현 규약

먼저 `dasigam-product-principles`를 읽는다. 코드에도 금지 목록이 그대로 적용된다. 예를 들어 DB에 `rating` 열이 생기면, 나중에 누군가 화면에 별점을 다시 띄우게 된다.

## 1. 기본 스택 (architect가 설계 문서에서 확정)

| 영역 | 기본값 | 이유 |
|---|---|---|
| 프레임워크 | Next.js App Router, TypeScript strict | 비회원 웹 공유 링크(REQ-05)를 SSR로 바로 열 수 있다 |
| DB | Prisma + SQLite(로컬) → Postgres(배포) | 설치 없이 바로 실행하고, 배포 때 provider만 바꾼다 |
| 스타일 | Tailwind CSS, 모바일 우선(360~430px) | 2030 사용자는 대부분 모바일 브라우저로 접근한다 |
| 인증 | Auth.js. 로컬 개발용 dev 로그인 제공 | 소셜 로그인 키가 없어도 개발·QA를 할 수 있다 |
| 테스트 | Vitest(도메인 로직 필수), Playwright(핵심 흐름 스모크, 선택) | 재방문 집계·비정상 판정은 규칙이 명확해 단위 테스트로 고정한다 |
| 장소 데이터 | `PlaceProvider` 어댑터 + 시드(성수·연남·을지로) | 외부 API 키 없이 시작하고, 나중에 카카오 로컬 API로 바꾼다 |
| 지도·길찾기 | 외부 딥링크만 사용 | 보완재 원칙. 앱 안에 지도 SDK를 넣지 않는다(지도 토글은 정적 표시 또는 Phase 2) |

기본값을 바꾸려면 설계 문서의 「결정 기록」에 이유를 적는다.

## 2. 디렉터리 구조 (`web/`)

```
web/
├── prisma/schema.prisma, seed.ts
├── src/app/                     # 라우트 (화면 ID S-xx를 page 주석에 적는다)
│   ├── (app)/                   # 로그인 필요: 홈, 기록, 친구, MY
│   ├── m/[handle]/              # 비회원 공개 '내 맛집 지도' (REQ-05)
│   ├── invite/[code]/           # 초대 링크 랜딩 (REQ-03)
│   └── api/                     # Route Handlers
├── src/domain/                  # 순수 로직: visit.ts(집계·승격·비정상 판정), privacy.ts ...
├── src/server/                  # DB 접근, 서비스 계층
├── src/lib/track.ts             # 계측 이벤트 단일 진입점
├── src/lib/deeplink.ts          # 외부 지도 딥링크
└── tests/                       # domain 단위 테스트, e2e
```

화면·API·DB는 모두 `docs/design/api_contract.md`의 이름을 그대로 쓴다. 이름을 바꾸려면 계약을 먼저 고친다.

## 3. 설계 문서 (architect)

`docs/design/tech_design.md`와 `docs/design/api_contract.md`를 쓴다. 템플릿은 `references/design-template.md`에 있다. 반드시 포함할 것:

- 데이터 모델: User, Place, Visit(체크인 1건), PlaceStat(사용자×장소 집계: visit_count, last_visited_at, status), Friendship, Save, Collection, Event, Invite, ShareLink
- API 계약 표: 메서드·경로·요청·응답 JSON 예시·오류 코드·연결 REQ·발생 이벤트
- 화면 ↔ 라우트 표: S-xx → URL → 호출 API
- **모듈 목록과 순서**: 구현 단계가 이 목록으로 작업을 등록한다. 모듈마다 포함 REQ, 산출 파일, 완료 조건(테스트 이름)을 적는다
- 결정 기록: 기본값을 바꾼 것, `[결정 필요]` 항목

모듈 기본 순서(바꿀 수 있음): M0 기반(프로젝트·DB·인증·시드·track) → M1 체크인·재방문 집계·예외 가드 → M2 친구 연결 → M3 홈 지역 리스트·장소 상세·저장·딥링크 → M4 기록 탭·컬렉션·메모 → M5 공유 링크·비회원 랜딩·공개 범위 → M6 가져오기(Should)

## 4. 도메인 규칙 구현 원칙

- **재방문 집계는 서버에서만 한다.** 클라이언트가 보낸 횟수를 믿지 않는다. Visit을 쓰고 같은 트랜잭션에서 PlaceStat을 갱신한다.
- **같은 장소 재체크인은 차단하지 않는다.** visit_count +1, 2가 되는 순간 응답에 `promoted: true`를 담아 승격 모달을 띄운다.
- **비정상 체크인은 지우지 않고 보류한다.** `status: "held"`로 저장하고 집계에서 뺀다. 판정 기준(같은 사용자·같은 장소의 최소 간격 등)은 `src/domain/visit.ts`의 상수 하나로 모은다.
- **위치는 체크인 순간 1회만 쓴다.** 클라이언트는 `getCurrentPosition`을 1회 호출하고, 서버는 장소와의 거리만 검증한다. 원시 좌표는 저장하지 않고 검증 결과(`method: "location", verified: true`)만 남긴다. `watchPosition`은 금지다.
- **위치 없이도 체크인할 수 있어야 한다.** 영수증 사진 경로를 항상 제공한다. MVP의 OCR은 `ReceiptVerifier` 어댑터 스텁으로 두고, 사진과 사용자가 고른 장소를 저장한다.
- **공개 범위 기본값은 "친구 공개"다(외부 비공개, 사용자 결정 D-01).** 선택지는 나만 보기·친구 공개·링크 공개이고, 링크 공개로 바꾼 사용자만 `/m/[handle]`이 열린다. 열 수 없으면 404가 아니라 PRD EX-10 문구("지금은 볼 수 없는 지도예요") 화면을 보여준다.
- **친구는 맞팔이다.** 요청 → 수락으로 Friendship 2행(또는 대칭 1행)을 만든다. 초대 링크로 가입하면 초대자에게 맞팔 요청을 자동 생성한다.
- **목록 정렬 기준은 재방문이다.** 친구 재방문 목록은 (해당 상권, 친구들의 visit_count ≥ 2) 장소를 친구 visit_count 합계 순으로 정렬하고 기본 5곳만 보여준다.

## 5. 계측

- 모든 이벤트는 `track(name, props)` 하나로 보낸다. 이벤트 이름과 속성은 PRD 이벤트 사전과 글자까지 같아야 한다.
- 서버에서 확정되는 이벤트(`checkin_completed`, `friend_connected`, `signup_completed`)는 서버에서 기록한다. 클라이언트 이벤트는 `POST /api/events`로 보낸다.
- 공유 링크에는 `utm_source=share&utm_medium=link&ref={handle}`을 붙이고, 비회원 열람 시 `share_link_opened(is_member=false)`를 기록한다.

## 6. 코드 규약

- REQ 연결 표시: 해당 기능의 핵심 파일 맨 위 주석과 테스트 이름에 REQ-ID를 적는다(예: `// REQ-02 재방문 집계`, `test('REQ-02 AC-2: 2회째 승격', ...)`). `req_trace.py`가 이 표시로 커버리지를 잰다.
- 화면 파일에는 와이어프레임 화면 ID를 적는다(`// S-03`).
- 문구는 와이어프레임 v{N}의 문구를 그대로 쓴다. 바꿔야 하면 리더에게 알린다.
- API 응답은 `{ data, error }` 형태로 통일하고, 클라이언트 타입은 계약에서 만든 공용 타입(`src/types/api.ts`)을 쓴다. 서버와 클라이언트가 같은 타입 파일을 가져다 쓰면 구조 불일치가 줄어든다.
- 딥링크 형식은 `references/deeplinks.md`를 따른다.
- 모듈을 끝내면 `npm run typecheck && npm run lint && npm test`를 통과시킨 뒤 QA에게 알린다.

## 7. 다시 호출할 때

- 설계 변경: `api_contract.md`를 먼저 고치고 변경 이력을 남긴 뒤 영향을 받는 담당자에게 알린다.
- 버그 수정: QA 보고서의 파일:행과 재현 절차를 읽고, 고친 뒤 재현 절차로 확인한 결과를 보고한다.
