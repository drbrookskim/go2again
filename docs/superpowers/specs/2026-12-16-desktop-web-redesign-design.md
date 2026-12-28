# 다시감 데스크탑 웹 재구성 설계 (1안: 따뜻한 에디토리얼)

- **작성일**: 2026-12-16
- **목표**: 기존 모바일(`~430px`) UI·기능·테스트·제품 원칙을 100% 보존하면서, `md` (`>= 768px`) 이상 데스크탑 뷰포트에서 따뜻한 에디토리얼 톤의 데스크탑 웹 경험을 제공한다.

## 1. 핵심 원칙 및 제약
- **모바일 보존**: `< 768px` 뷰포트에서는 기존 `max-w-[430px]` 폭, `BottomTabs`, 하단 고정 `CheckinCta`, 바텀 시트 동작을 그대로 유지한다.
- **제품 원칙 준수**: 별점·총 방문 합계·저장 수·친구 수 노출 금지, 비회원 `/m/[handle]`에서 저장/내보내기 버튼 미노출, 시작/온보딩 단계 권한 선요청 금지, `CHECKIN_CTA_LABEL`('다녀왔어요') 등 기존 `copy.ts` 문구 및 `data-testid` 유지.
- **시각 톤**: 브랜드 컬러(`#c2410c`), 따뜻한 크림 배경(`#faf7f2`), 따뜻한 보더(`#e7e0d6`) 기반의 에디토리얼 다이닝 톤.

## 2. 반응형 셸 아키텍처
1. **`web/src/app/globals.css`**:
   - `--surface-cream: #faf7f2`, `--border-warm: #e7e0d6` CSS 변수 및 `@theme inline` 토큰(`--color-cream`, `--color-warm-border`) 추가.
2. **`web/src/app/layout.tsx`**:
   - 루트 래퍼를 `mx-auto min-h-dvh w-full max-w-[430px] md:max-w-none`으로 변경해 데스크탑에서 풀폭 렌더링 허용.
3. **`web/src/components/layout/DesktopSidebar.tsx`** (신규):
   - `hidden md:flex` 좌측 고정 사이드바(`w-60`).
   - 상단 브랜드 로고(`/` 링크), 4개 내비게이션 탭(`TABS` 재사용: 홈·기록·친구·MY), 하단 `entryPoint` 존재 시 `📷 다녀왔어요` 버튼(`useCheckin().openCheckin(entryPoint)`).
4. **`web/src/components/layout/BottomTabs.tsx` & `web/src/components/CheckinCta.tsx`**:
   - 각각 `md:hidden`을 추가해 데스크탑에서는 `DesktopSidebar`로 대체.
5. **`web/src/components/layout/AppShell.tsx`**:
   - 데스크탑에서 `md:flex md:min-h-dvh md:bg-cream` 2단 셸(`DesktopSidebar` + `main`), 모바일에서는 기존 `pb-36`/`pb-16` 여백 유지하고 `md:pb-12` 적용.
6. **다이얼로그/시트 (`CheckinSheet`, `CheckinResultModal`, `NewCollectionSheet`, `Dialog`)**:
   - 모바일에서는 기존 바텀 시트 유지, 데스크탑(`md:`)에서는 중앙 정렬 모달(`md:items-center md:rounded-2xl md:max-w-lg`)로 표시.

## 3. 공개 및 진입 페이지 재구성
1. **`/welcome` (`web/src/app/welcome/page.tsx`)**:
   - 모바일: 기존 1열 중앙 정렬 유지.
   - 데스크탑(`md:`): 크림 배경(`bg-cream`) + 상단 헤더(다시감 로고, 로그인 링크) + 2컬럼 히어로(좌: `WELCOME_LINE1/2`, `WELCOME_SUB`, `START` CTA + 권한 미요구 안내; 우: 에디토리얼 샘플 재방문 카드 + 3개 핵심 가치 카드).
2. **`/m/[handle]` (`web/src/app/m/[handle]/page.tsx`)**:
   - 상단 헤더(로고 + 비회원 시 `START_CTA`) + 데스크탑 2단 레이아웃(좌: 주인 타이틀·안내·시작하기 배너 카드, 우: 재방문 장소 카드 리스트). 서버 `getPublicMap` 1회 호출 및 비회원 제한 유지.
3. **`/login`, `/onboarding`**:
   - 데스크탑에서 크림 배경 중앙의 단정한 카드(`md:max-w-md md:mx-auto md:my-16 md:rounded-2xl md:border md:border-warm-border md:bg-white md:p-8 md:shadow-sm`)로 배치.

## 4. 로그인 후 `(app)` 화면 데스크탑 확장
- 공통: 본문 컨테이너를 `mx-auto w-full max-w-4xl md:px-8 md:py-8` 수준으로 확장해 가독성 확보.
- **`/` (`HomeScreen.tsx`)**: 데스크탑에서 상단 헤더(제목 + `AreaChips` 배치) + `md:grid md:grid-cols-2 md:gap-4` 2열 카드 그리드.
- **`/records`, `/friends`, `/places/[placeId]`, `/me`, `/me/visibility`, `/pick`, `/friends/[userId]`, `/records/collections/[collectionId]`**: 데스크탑 컨테이너 여백, 카드 보더/배경 통일, 목록의 2열 그리드(`md:grid-cols-2`) 및 상세 화면 가독성 개선.

## 5. 검증 계획
- `npm run typecheck`, `npm run lint`, `npm test` 전체 통과 확인.
- 모바일(`390x844`) 및 데스크탑(`1280x800`) 뷰포트에서 주요 라우트 렌더링 및 인터랙션 이상 없음 확인.
