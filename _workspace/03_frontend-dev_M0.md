# 03 frontend-dev — M0-FE 완료 메모

- 날짜: 2026-11-22
- 범위: tech_design 5.2 M0의 FE 몫(공통 레이아웃·하단 탭·공통 CTA 자리·클라이언트 계측·세션·딥링크·공통 상태 컴포넌트·dev 로그인·MY 골격)
- 기준: WF v3(정오표 반영), api_contract v3, tech_design v3, 리더 기본값 5건(`_workspace/03_frontend-dev_plan.md` 4절)
- 계약 변경: 없음. 백엔드 `src/types/api.ts`의 `ClientEventName`·`ClientEventPropsMap`·`ClientEventRequest`만 가져다 썼다.

## 1. 만든 것 (`web/`)

| 파일 | 내용 | 근거 |
|---|---|---|
| `src/app/(app)/layout.tsx` | 뼈대 교체. 인증·onboardedAt 분기는 유지하고 `AppShell`로 감쌈 | 계약 G, WF 0-1·0-2 |
| `src/components/layout/AppShell.tsx` | 토스트·체크인 시트 상태 제공, 하단 탭·CTA 배치, 진입 시 `startSession('app')` | TD-17, tech_design 7절 |
| `src/components/layout/BottomTabs.tsx` | 홈·기록·친구·MY 4개, `aria-current="page"`, 44px 이상, 포커스 링, 숫자 배지 없음 | WF 0-1 |
| `src/lib/app-chrome.ts` | 경로 → 탭 노출·현재 탭·CTA entry_point 순수 함수 | WF 0-1·0-2, 리더 기본값 1·5 |
| `src/components/CheckinCta.tsx` | `[ 📷 다녀왔어요 ]` 하단 고정(이모지는 aria-hidden, 접근 이름 "다녀왔어요") | WF 0-2, REQ-01 |
| `src/components/checkin/CheckinProvider.tsx` | `openCheckin(entryPoint)` → `checkin_started`(entry_point) 1회(연타 중복 방지), `sheet` 자리. **시트 본체 S-02는 M1** | WF S-02 계측 |
| `src/lib/session.ts` | sessionStorage `dg_session`, 30분 무활동이면 새 세션, 저장소 차단 시 메모리 대체 | tech_design 7절, Q-09 |
| `src/lib/track-client.ts` | `trackClient(name, props, {beacon})` → `POST /api/events`, `X-Dasigam-Session` 헤더, beacon은 `navigator.sendBeacon`. `startSession(platform)`·`activeSessionId()`가 session_started를 세션당 1회 보냄. 전송 실패는 삼킴 | TD-12, 계약 4절·C-4 |
| `src/lib/fetch-api.ts` | 화면용 `apiFetch<T>()`: `{data,error}` 해석, 세션 헤더, 5초 시간 초과, 결과 `network`/`server`/`client(code)` | 계약 C-1·C-4, WF 0-4 |
| `src/lib/use-api-query.ts` | 조회 화면 공통 훅(loading/success/error + retry, setData) | WF 0-4 |
| `src/lib/deeplink.ts` | `buildExternalMapUrl(target, place)` naver·kakao(좌표 있으면 link/map)·google, `searchQueryFor`(상권 라벨 / outside는 주소의 구 이름), 버튼 문구 `EXTERNAL_MAP_LABELS` | tech_design 6.1, D-08 |
| `src/lib/share.ts` | `shareOrCopy(url)` → shared·cancelled·copied·manual, `LINK_COPIED_TOAST = "링크를 복사했어요"` | 리더 기본값 3 |
| `src/components/states/{Skeleton,ErrorState,EmptyState}.tsx` | 스켈레톤 3줄(문구 없음) / "연결이 불안정해요"·"잠시 후 다시 시도해 주세요" + `[ 다시 시도 ]`(화면별 문구는 message) / 빈 화면 틀 | WF 0-4 |
| `src/components/feedback/ToastProvider.tsx` | `useToast().showToast(문구)`, aria-live, 3초 | 여러 화면 |
| `src/components/ui/Button.tsx` | `Button`·`LinkButton`·`buttonClass` (min-h-11=44px, focus-visible) | 접근성 |
| `src/app/(app)/me/page.tsx` | MY: `공개 범위`(→/me/visibility, M5) 행과 `로그아웃`(→/welcome)만 | tech_design 4절 |
| `src/app/login/page.tsx` | dev 로그인 다듬기: 44px 버튼, 라벨, `?next=` 같은 사이트 경로만 허용 | 계약 G |
| `src/app/globals.css` | 토큰 `--brand #c2410c`(흰 배경·흰 글자 대비 5.2:1), `--brand-strong` | 대비 |

## 2. 테스트 (`web/tests/fe/`)

| 파일 | 테스트 |
|---|---|
| `deeplink.test.ts` | `REQ-07 AC-3: deeplink 3종 URL 형식(naver·kakao·google)` 외 3개(좌표 없을 때 카카오 검색, 상권 밖 구 이름, 버튼 문구) |
| `session-track.test.ts` | 30분 경계, 저장소 차단, session_started 1회, startSession 전 세션 생성 후 알림, 세션 헤더·user_id 미전송, 30분 뒤 새 session_started, sendBeacon 경로, 전송 실패 무시, 서버 이벤트 타입 차단(`@ts-expect-error`) |
| `fetch-api.test.ts` | 성공·세션 헤더, 4xx code, 5xx, fetch 예외, 5초 시간 초과 |
| `app-chrome.test.tsx` | `REQ-01: CTA entry_point는 홈·기록·친구·장소 상세에서만`, 탭 노출 규칙, 탭 4개·aria-current, `REQ-01: CTA를 누르면 checkin_started(entry_point)를 1회 보낸다`, MY·onboarding, WF 0-4 문구 |
| `share.test.ts` | 공유 시트 / 취소 / 복사 / manual |

## 3. 확인 결과

- `npm run typecheck` 통과, `npm run lint` 통과(경고 0), `npm test` 10파일 50개 통과(백엔드 테스트 포함).
- `next build` 성공. 백엔드가 `next start -p 3101`을 띄워 두고 있어 `.next`를 덮지 않으려고 scratchpad 복사본에서 빌드했다.
- 실서버 스모크(복사본 `next start -p 3111`, dev 로그인 usr_me): `/` 200, 하단 탭과 CTA가 있고 현재 탭은 '홈'. `/me` 200, 현재 탭 'MY', CTA 없음. `/records`·`/friends/*`는 아직 없는 화면이라 404(M4·M2·M5).
- `forbidden_scan.py web/src web/prisma web/tests/fe`: 66개 파일, 위반 0건.

## 4. 알려 둘 점

- CTA를 눌러도 M0에서는 시트가 보이지 않는다(`checkin_started`만 기록). S-02 시트는 M1에서 `CheckinProvider`의 `sheet` 자리에 붙인다.
- `/welcome`(S-10)은 M2라 로그아웃·미로그인 이동 뒤 지금은 404다(백엔드 메모 5절과 같음).
- `external_map_opened`는 sendBeacon이라 세션 헤더가 없다. 서버 `/api/events`는 `props.session_id`를 우선 쓰므로 계약대로 동작한다.
- 화면에서 `src/lib/api.ts`(서버 전용)를 가져오지 않는다. 화면 요청은 `apiFetch`/`useApiQuery`만 쓴다.
