# QA M5 공개 범위·공유 링크·공개 지도·친구 지도 — 통과

- 일시: 2026-11-23 00:30~00:45 KST
- 대상: `_workspace/03_backend-dev_M5.md`(M5-BE)
- 실서버 스모크 스크립트: `/private/tmp/claude-501/-Users-nelcome-Downloads-a-go-to-place/02f2d790-a92a-482b-9c2e-86521f4ad11d/scratchpad/qa-scripts/m5_smoke.sh`
- 실서버 환경: 격리 사본 `next start -p 3113`. `/m/[handle]` 페이지가 아직 없어(FE 미구현) `getPublicMap`은 사본에서 tsx 프로브로 직접 불렀다.

## 1. 기계 검사

BE 메모 기준: `public.test.ts` 13개 통과(tech_design M5 BE 테스트 14개 같은 이름), lint·build 통과, forbidden 0건. 격리 사본 `next build` 성공을 재확인했다. 전체 `npm test` 재실행은 FE M5가 끝난 뒤 한 번에 한다.

## 2. 실서버 스모크 (usr_me / usr_minsu)

| # | 시나리오 | 결과 |
|---|---|---|
| V1 | `GET /api/me` | `{userId, name, handle:"h_x82kq", visibility:"friends"}`(기본값 D-01) |
| V2 | friends 상태에서 share-links | 403 VISIBILITY_NOT_LINK |
| V3 | visibility "public" / "link" | 400 INVALID_VISIBILITY / 200 link — **REQ-06 AC-3 통과** |
| V4 | link 상태에서 share-links | `code: sl_…`, URL `/m/h_x82kq?utm_source=share&utm_medium=link&utm_campaign={code}&ref=h_x82kq` — **REQ-05 AC-2 통과** |
| F1 | 친구 지도: 민수 / 유나(private) / 도윤(친구 아님) / 하나(요청 대기) / 나 / 없는 id | 민수 6곳(visitCount ↓, 동률은 최근 ↓: sn_07 11-18 > yn_01 11-08 > sn_03 10-31 > sn_05 10-15) / `items: []`(기록 없는 친구와 같은 응답) / 403 NOT_FRIEND ×4 — **REQ-14 AC-2·AC-4, REQ-06 AC-6 통과** |
| F2 | 지은 지도 | 상권 밖 `pl_out_01(망원)` 포함, 1회 방문 장소(yn_03) 제외 — **REQ-14 AC-1 통과** |
| F3 | 민수가 내 지도 봄 → 내가 private로 전환 → 다시 봄 / 연남 지역 목록 / yn_06 상세 → friends로 되돌림 | `items:[yn_06 2회]` → `items: []`, 지역 목록에서 나 0건, 상세 `friendRecords: []` → 되돌리면 상세에 "나 2회"가 다시 보인다 — **REQ-06 AC-3 즉시 반영 통과** |
| X | `/api/me/export`, `/api/export`, `/api/me/records.csv` | 모두 404 — **REQ-05 AC-5 통과** |
| PM1 | `getPublicMap('h_j7e2u'(지은, link), 비회원, utm share/link/sl_qa)` | `state: open`, owner 지은, items(상권 밖 포함), `viewerIsMember: false`. `share_link_opened{link_owner_id:usr_jieun, anon_id:anon_qa1, is_member:false, utm_source:share, utm_medium:link, utm_campaign:sl_qa}` — **REQ-05 AC-1·AC-2 통과** |
| PM2 | `h_x82kq`(나, 테스트 뒤 friends) 비회원 | `closed, owner null, items []`. 이벤트는 기록됨(link_owner_id usr_me, utm null) — **REQ-05 AC-4, EX-10(링크 공개를 끄면 바로 닫힘)** |
| PM3 | `h_y6n2a`(유나, private) 회원 열람 | `closed`, `viewerIsMember: true`, 이벤트 `is_member: true` |
| PM4 | 없는 handle | `closed`, 이벤트 없음 |

응답 전체에서 `heldCount`·`unverifiedCount` 필드는 0건이다(M4 6절과 같이 확인).

## 3. 수정 요청

없음.

## 4. 남은 확인 (FE 완료 뒤)

- `/m/[handle]` SSR이 `getPublicMap`을 렌더당 1회만 부르는지(새로 고침 1회 = 이벤트 1건)
- 비회원 랜딩 영역과 가입 CTA → `/welcome` → 가입 → `signup_completed ref=share`, anon_id 일치(K-05 전체 흐름)
- 회원 열람 시 `session_started(platform=web)`
- S-08 공개 범위 화면과 토스트 문구, 6-b `list_viewed(friend_map)`

## 5. 판정

- **M5-BE: 통과**


---

## 6. M5-FE·연결 지점 (2026-11-23 20:35~20:45, `_workspace/03_frontend-dev_M5.md` 기준)

- 환경: 격리 사본 `next start -p 3114`, headless Chrome 390×844.
- 스크립트: `/private/tmp/claude-501/-Users-nelcome-Downloads-a-go-to-place/02f2d790-a92a-482b-9c2e-86521f4ad11d/scratchpad/qa-scripts/` 아래 `m5fe.mjs`(흐름), `m5fe_b.mjs`(페이지별 예외·S-08 링크·토스트)

| 항목 | 결과 |
|---|---|
| S-07 비회원 `/m/h_j7e2u?utm…sl_k5` | "지은 님의 내 맛집 / 두 번 이상 다시 간 곳이에요". 6행이 "N회 방문 · 최근 MM.DD"이고 상권 밖(망원)을 포함한다. 랜딩 문구와 `다시감 시작하기`(→/welcome)가 있고 하단 탭은 없다. 비회원이라 행 링크 0개 — **REQ-05 AC-1 통과** |
| 렌더당 이벤트 | 같은 URL 2회 로드 → `share_link_opened` 정확히 2건(각 `is_member:false`, utm 3종 그대로, 같은 anon_id) — **렌더당 1회 통과** |
| K-05 전체 흐름 | `다시감 시작하기` → `/welcome` → `시작하기` → `/login` → 새 사용자 → `/onboarding` "지은 님에게 맞팔 요청을 보낼까요?" → `요청 보내기` → `/pick`. `signup_completed{ref:share, utm_campaign:sl_k5, anon_id}`의 anon_id가 앞의 `share_link_opened.anon_id`와 같다. FriendRequest `request|pending` — **REQ-05 AC-3, REQ-03 AC-7, K-05 연결 통과** |
| 닫힌 지도 | `/m/h_x82kq`(friends)·`/m/h_zzzzz`(없음) 모두 "지금은 볼 수 없는 지도예요" + `다시감 시작하기`. 이벤트는 실제 사용자 handle만 기록(없는 handle 0건) — **REQ-05 AC-4, EX-10 통과** |
| 회원 열람 | me로 `/m/h_j7e2u` → 랜딩 영역·가입 CTA 숨김, 행 링크 6개(→S-04). `share_link_opened{is_member:true}`, `session_started{platform:web}`(sessionStorage를 비운 새 세션) — **TD-17 통과** |
| S-08 | 기본 선택 "친구 공개". 링크가 아닐 때 버튼 비활성 + "링크 공개로 바꾸면 만들 수 있어요". `링크 공개` → `내 맛집 지도 링크 만들기` → `POST /api/share-links` → 읽기 전용 입력칸에 `/m/h_x82kq?utm_source=share&utm_medium=link&utm_campaign=sl_…&ref=h_x82kq`(공유 시트 없는 환경). 링크 → 나만 보기 전환 시 토스트 "링크 공개를 껐어요. 이미 보낸 링크는 열리지 않아요". 안내 문구 "위치는 체크인할 때 한 번만 써요. / 이동 경로는 남기지 않아요." — **REQ-06 AC-2·AC-3, REQ-05 AC-2 통과** |
| 6-b | `/friends/usr_minsu` "민수의 내 맛집" 6행, 정렬 API와 같음, CTA 없음(리더 기본값 1), `list_viewed(friend_map)`. 유나(나만 보기) "아직 볼 수 있는 기록이 없어요". 도윤(친구 아님) → `/friends`로 돌아감 — **REQ-14 AC-1~AC-5 통과** |
| 페이지별 예외 | 13개 경로 각각 새로 열어 예외 0건 |

### 6.1 관찰

- 첫 흐름 실행 중 React 오류 #418(하이드레이션 텍스트 불일치)이 1번 나왔다. 페이지마다 새로 열어 다시 재현해 보니 13개 경로 모두 0건이었다. 어느 화면 전환에서 났는지 특정하지 못했다(미검증). 같은 흐름을 M6 E2E에서 dev 모드(전체 오류 메시지)로 다시 본다.
- WF S-08: "링크 공개에서 되돌림" 토스트와 "나만 보기로 바꿈" 토스트("친구에게도 보이지 않아요")는 둘 다 링크 → 나만 보기 전환에 해당한다. 화면은 앞의 토스트만 띄운다. 어느 쪽을 보일지 WF가 정하지 않았으므로 리더 판단이 필요하다. 결함으로 보지 않는다.

### 6.2 판정

**M5 통과.**
