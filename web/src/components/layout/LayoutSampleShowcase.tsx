'use client';

import { useState } from 'react';
import { ThemeToggle } from '@/components/ui/ThemeToggle';

type PlanId = 'asis' | 'a' | 'b' | 'c';
type ScreenId = 'home' | 'records' | 'friends' | 'me' | 'welcome';
type ViewportMode = 'desktop' | 'mobile';

type MockPlace = {
  id: string;
  name: string;
  area: string;
  category: string;
  tier: 'hub' | 'shared' | 'solo';
  friends: string[];
  occasion: string;
  memo: string;
};

const MOCK_PLACES: MockPlace[] = [
  {
    id: 'p1',
    name: '수원 진미갈비',
    area: '인계동',
    category: '고깃집',
    tier: 'hub',
    friends: ['민수', '지은', '태호'],
    occasion: '#회식',
    memo: '양념갈비 굽고 된장술밥 필수',
  },
  {
    id: 'p2',
    name: '성수 골목국수',
    area: '성수',
    category: '면·분식',
    tier: 'shared',
    friends: ['민수', '지은'],
    occasion: '#해장',
    memo: '멸치 육수가 깔끔해서 점심 단골',
  },
  {
    id: 'p3',
    name: '을지로 노포포차',
    area: '을지로',
    category: '술집',
    tier: 'shared',
    friends: ['태호'],
    occasion: '#2차',
    memo: '비 오는 날 계란말이 최고',
  },
  {
    id: 'p4',
    name: '연남 심야우동',
    area: '연남',
    category: '일식',
    tier: 'solo',
    friends: [],
    occasion: '#혼밥',
    memo: '아직 나만 아는 늦은 밤 숨은 집',
  },
];

const PLAN_META: Record<
  PlanId,
  { badge: string; label: string; summary: string; highlights: string[] }
> = {
  asis: {
    badge: 'BEFORE',
    label: '현재 (AS-IS)',
    summary: '3층 상단 머리 + 고정 340px 인스펙터 + fixed 좌표 겹침 사이드바',
    highlights: ['그래프 첫 화면 밀림 (~380px 상단)', '그래프 폭 약 636px로 협소', '설정 2열에 빈 칸 발생'],
  },
  a: {
    badge: '추천',
    label: 'A안 · Full-Canvas',
    summary: '슬림 1줄 탑바 + 전체 폭 그래프 + 선택형 인스펙터 드로어 + 정상 flex 사이드바',
    highlights: ['그래프 폭 +56% 확보 (전체 캔버스)', '사이드바 한국어 통일 & 겹침 제거', '설정 Apple Inset Grouped List'],
  },
  b: {
    badge: '최소 변경',
    label: 'B안 · 홈 캔버스 우선',
    summary: '기존 사이드바·타 탭은 유지하고 /home의 캔버스·인스펙터만 개편',
    highlights: ['변경 범위 최소화', '/home 그래프 폭 확보', '타 탭·웰컴 불일치는 유지'],
  },
  c: {
    badge: '단순화',
    label: 'C안 · 3탭 통합',
    summary: '친구 탭을 네트워크 안의 시트로 흡수해 핵심 3탭(네트워크·기록·설정)으로 압축',
    highlights: ['내비게이션 3탭으로 초간결', '네트워크 위에서 즉시 지인 초대', '기존 라우트·테스트 개편 폭 큼'],
  },
};

const TIER_STYLE = {
  hub: 'bg-brand text-brand-ink',
  shared: 'bg-accent/15 text-accent',
  solo: 'bg-brand-soft text-brand',
} as const;

const TIER_LABEL = {
  hub: '공동 허브',
  shared: '공동 맛집',
  solo: '나만의 맛집',
} as const;

export function LayoutSampleShowcase() {
  const [plan, setPlan] = useState<PlanId>('a');
  const [screen, setScreen] = useState<ScreenId>('home');
  const [viewport, setViewport] = useState<ViewportMode>('desktop');
  const [selectedPlace, setSelectedPlace] = useState<MockPlace | null>(null);
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [friendsSheetOpen, setFriendsSheetOpen] = useState(false);
  const [graphMode, setGraphMode] = useState<'flow' | 'atlas'>('flow');

  const meta = PLAN_META[plan];
  const isMobile = viewport === 'mobile';
  const useKoreanTabs = plan === 'a' || plan === 'c';
  const isThreeTabs = plan === 'c';
  const isCanvasHome = plan !== 'asis';

  const tabs: Array<{ id: ScreenId; label: string; icon: string }> = isThreeTabs
    ? [
        { id: 'home', label: '네트워크', icon: '◉' },
        { id: 'records', label: '기록', icon: '☰' },
        { id: 'me', label: '설정', icon: '⚙' },
      ]
    : useKoreanTabs
      ? [
          { id: 'home', label: '네트워크', icon: '◉' },
          { id: 'records', label: '기록', icon: '☰' },
          { id: 'friends', label: '친구', icon: '👥' },
          { id: 'me', label: '설정', icon: '⚙' },
        ]
      : [
          { id: 'home', label: 'Start', icon: '◉' },
          { id: 'records', label: 'Log', icon: '☰' },
          { id: 'friends', label: 'With Friends', icon: '👥' },
          { id: 'me', label: 'Settings', icon: '⚙' },
        ];

  function openPlace(place: MockPlace) {
    setSelectedPlace(place);
    setInspectorOpen(true);
  }

  function switchPlan(next: PlanId) {
    setPlan(next);
    setFriendsSheetOpen(false);
    if (next === 'c' && screen === 'friends') {
      setScreen('home');
      setFriendsSheetOpen(true);
    }
    if (next === 'asis') {
      setSelectedPlace(MOCK_PLACES[0]);
      setInspectorOpen(true);
    } else {
      setInspectorOpen(false);
    }
  }

  const activePlace = selectedPlace ?? MOCK_PLACES[0];

  return (
    <div className="min-h-dvh bg-canvas text-ink">
      {/* 상단 고정 샘플 비교 컨트롤 바 */}
      <header className="sticky top-0 z-50 border-b border-line/70 bg-surface/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1440px] flex-col gap-3 px-4 py-3 lg:px-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="rounded-full bg-brand px-2.5 py-0.5 font-mono text-[10px] font-extrabold uppercase tracking-wider text-brand-ink">
                LAYOUT SAMPLE
              </span>
              <h1 className="text-sm font-bold text-ink lg:text-base">
                Go2Again 레이아웃 구조 비교 프로토타입
              </h1>
            </div>
            <div className="flex items-center gap-2">
              <div className="inline-flex rounded-full bg-surface-2 p-1 text-[11px] font-bold">
                <button
                  type="button"
                  onClick={() => setViewport('desktop')}
                  className={`rounded-full px-3 py-1 transition ${
                    !isMobile ? 'bg-surface text-ink shadow-sm' : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  데스크톱
                </button>
                <button
                  type="button"
                  onClick={() => setViewport('mobile')}
                  className={`rounded-full px-3 py-1 transition ${
                    isMobile ? 'bg-surface text-ink shadow-sm' : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  모바일 (390)
                </button>
              </div>
              <ThemeToggle compact />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            {/* 안 선택 */}
            <div className="flex flex-wrap gap-1.5">
              {(['a', 'b', 'c', 'asis'] as PlanId[]).map((id) => {
                const on = plan === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => switchPlan(id)}
                    className={`inline-flex min-h-9 items-center gap-1.5 rounded-full px-3.5 text-xs font-bold transition ${
                      on
                        ? id === 'a'
                          ? 'bg-brand text-brand-ink shadow-sm'
                          : 'bg-accent text-accent-ink shadow-sm'
                        : 'bg-surface-2 text-ink-muted hover:text-ink'
                    }`}
                  >
                    <span>{PLAN_META[id].label}</span>
                  </button>
                );
              })}
            </div>

            {/* 화면 선택 */}
            <div className="flex flex-wrap gap-1">
              {(
                [
                  ['home', '홈'],
                  ['records', '기록'],
                  ['friends', '친구'],
                  ['me', '설정'],
                  ['welcome', '소개 (/welcome)'],
                ] as Array<[ScreenId, string]>
              ).map(([id, label]) => {
                const disabled = isThreeTabs && id === 'friends';
                const on = screen === id;
                return (
                  <button
                    key={id}
                    type="button"
                    disabled={disabled}
                    onClick={() => {
                      setScreen(id);
                      setFriendsSheetOpen(false);
                    }}
                    className={`min-h-8 rounded-lg px-2.5 text-xs font-semibold transition ${
                      disabled
                        ? 'cursor-not-allowed text-ink-muted/40 line-through'
                        : on
                          ? 'bg-brand-soft text-brand'
                          : 'text-ink-muted hover:bg-surface-2 hover:text-ink'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1440px] space-y-4 px-4 py-4 lg:px-6 lg:py-6">
        {/* 선택된 안의 요약 카드 */}
        <section className="flex flex-col gap-2 rounded-2xl bg-surface p-4 shadow-float lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-brand-soft px-2.5 py-0.5 font-mono text-[10px] font-bold text-brand">
              {meta.badge}
            </span>
            <p className="text-sm font-bold text-ink">{meta.label}</p>
            <span className="text-xs text-ink-muted">— {meta.summary}</span>
          </div>
          <ul className="flex flex-wrap gap-1.5 text-[11px] font-semibold">
            {meta.highlights.map((h) => (
              <li key={h} className="rounded-full bg-surface-2 px-2.5 py-1 text-ink-muted">
                {h}
              </li>
            ))}
          </ul>
        </section>

        {/* 실제 프리뷰 프레임 */}
        <div className="flex justify-center">
          <div
            className={`relative overflow-hidden bg-canvas shadow-float transition-all duration-300 ${
              isMobile
                ? 'w-[390px] max-w-full rounded-[2.5rem] ring-8 ring-surface-2'
                : 'w-full rounded-3xl ring-1 ring-line/60'
            }`}
            style={{ minHeight: isMobile ? 740 : 660 }}
          >
            {screen === 'welcome' ? (
              <WelcomePreview plan={plan} isMobile={isMobile} />
            ) : (
              <div className={`flex h-full ${isMobile ? 'flex-col' : 'min-h-[660px] flex-row'}`}>
                {/* 데스크톱 사이드바 */}
                {!isMobile ? (
                  <aside className="flex w-56 shrink-0 flex-col justify-between border-e border-line/60 bg-surface p-4">
                    <div className="space-y-6">
                      <div className="px-2">
                        <p className="font-display text-lg font-extrabold text-brand">Go2Again</p>
                        <p className="text-[10px] font-mono text-ink-muted">
                          {plan === 'asis' ? 'fixed 겹침 배치 (기존)' : '정상 flex 스택'}
                        </p>
                      </div>
                      <nav className="flex flex-col gap-1">
                        {tabs.map((t) => {
                          const active = screen === t.id;
                          return (
                            <button
                              key={t.id}
                              type="button"
                              onClick={() => setScreen(t.id)}
                              className={`flex min-h-10 items-center gap-2.5 rounded-full px-3.5 text-sm font-semibold transition ${
                                active
                                  ? 'bg-brand text-brand-ink'
                                  : 'text-ink-muted hover:bg-surface-2 hover:text-ink'
                              }`}
                            >
                              <span aria-hidden="true" className="text-xs">
                                {t.icon}
                              </span>
                              <span>{t.label}</span>
                            </button>
                          );
                        })}
                      </nav>
                    </div>

                    <div className="space-y-3">
                      <div className="flex items-center justify-between rounded-2xl bg-surface-2/70 px-3 py-2 text-[11px] text-ink-muted">
                        <span>테마 · 계정</span>
                        <span className="font-bold text-ink">지은</span>
                      </div>
                      <button
                        type="button"
                        className="flex min-h-11 w-full items-center justify-center gap-2 rounded-full bg-accent text-sm font-extrabold text-accent-ink shadow-float"
                      >
                        📷 다녀왔어요
                      </button>
                    </div>
                  </aside>
                ) : null}

                {/* 메인 콘텐츠 영역 */}
                <div className="relative flex min-w-0 flex-1 flex-col overflow-hidden">
                  {screen === 'home' ? (
                    <div className="flex flex-1 flex-col gap-3 p-4">
                      {/* AS-IS: 거대한 3층 머리 */}
                      {!isCanvasHome ? (
                        <>
                          <div className="rounded-3xl bg-surface p-4 shadow-sm">
                            <p className="font-mono text-[10px] font-bold text-brand">
                              ● GO ONCE. LOVE IT. GO AGAIN.
                            </p>
                            <h2 className="mt-1 text-xl font-bold text-ink">맛집 관계 네트워크</h2>
                            <p className="text-[11px] text-ink-muted">
                              나만의 맛집이 지인과 이어져 공동 맛집으로 승화되는 온톨로지 그래프
                            </p>
                            <div className="mt-2.5 flex flex-wrap gap-1.5 text-[10px] font-bold">
                              <span className="rounded-full bg-surface-2 px-2.5 py-1 text-ink-muted">
                                내 데이터
                              </span>
                              <span className="rounded-full bg-brand-soft px-2.5 py-1 text-brand">
                                공동 맛집 48
                              </span>
                            </div>
                          </div>
                          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                            <div className="inline-flex rounded-xl bg-surface-2 p-1 font-bold">
                              <span className="rounded-lg bg-surface px-2.5 py-1 text-brand">Flow Reaction</span>
                              <span className="px-2.5 py-1 text-ink-muted">Atlas</span>
                            </div>
                            <div className="flex gap-1">
                              {['전체', '공동', '나만의', '다음'].map((f) => (
                                <span key={f} className="rounded-full bg-surface px-2.5 py-1 font-semibold text-ink-muted">
                                  {f}
                                </span>
                              ))}
                            </div>
                          </div>
                        </>
                      ) : (
                        /* A / B / C: 슬림 1줄 탑바 */
                        <div className="relative flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-surface px-3 py-2 shadow-sm">
                          <div className="flex min-w-0 items-center gap-2.5">
                            <h2 className="truncate text-sm font-extrabold text-ink">
                              맛집 네트워크
                            </h2>
                            <div className="inline-flex rounded-xl bg-surface-2 p-0.5 text-[11px] font-bold">
                              <button
                                type="button"
                                onClick={() => setGraphMode('flow')}
                                className={`rounded-lg px-2.5 py-1 transition ${
                                  graphMode === 'flow' ? 'bg-surface text-brand shadow-sm' : 'text-ink-muted'
                                }`}
                              >
                                Flow
                              </button>
                              <button
                                type="button"
                                onClick={() => setGraphMode('atlas')}
                                className={`rounded-lg px-2.5 py-1 transition ${
                                  graphMode === 'atlas' ? 'bg-surface text-brand shadow-sm' : 'text-ink-muted'
                                }`}
                              >
                                Atlas
                              </button>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5">
                            {isThreeTabs ? (
                              <button
                                type="button"
                                onClick={() => setFriendsSheetOpen(true)}
                                className="inline-flex min-h-8 items-center gap-1 rounded-full bg-accent/15 px-3 text-[11px] font-bold text-accent hover:bg-accent/25"
                              >
                                👥 친구 관리
                              </button>
                            ) : null}
                          </div>
                        </div>
                      )}

                      {/* 그래프 영역 + 인스펙터 */}
                      <div
                        className={`relative flex flex-1 gap-3 ${
                          !isCanvasHome && !isMobile ? 'flex-row' : 'flex-col'
                        }`}
                      >
                        {/* 그래프 캔버스 */}
                        <div className="relative flex min-h-[340px] flex-1 flex-col justify-between overflow-hidden rounded-3xl bg-surface p-4 shadow-sm">
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="font-mono font-bold text-brand">
                              {graphMode === 'flow' ? 'FLOW REACTION' : 'ATLAS GRAVITY'} ·{' '}
                              {!isCanvasHome ? '협소한 칸 (~636px)' : '전체 폭 확장 (+56%)'}
                            </span>
                            <span className="rounded-full bg-surface-2 px-2.5 py-0.5 text-[10px] font-bold text-ink-muted">
                              노드 클릭 → 상세 드로어
                            </span>
                          </div>

                          {/* 시각적 간이 관계 그래프 (클릭 가능) */}
                          <div className="my-auto grid grid-cols-1 gap-3 py-4 sm:grid-cols-3 sm:items-center">
                            <div className="flex flex-wrap gap-1.5 sm:flex-col">
                              {['나 (기준)', '민수 · 68%', '지은 · 54%', '태호 · 41%'].map((p, i) => (
                                <span
                                  key={p}
                                  className={`rounded-full px-3 py-1.5 text-xs font-bold ${
                                    i === 0 ? 'bg-brand text-brand-ink' : 'bg-surface-2 text-ink'
                                  }`}
                                >
                                  {p}
                                </span>
                              ))}
                            </div>

                            <div className="flex flex-col gap-2">
                              {MOCK_PLACES.map((pl) => {
                                const selected = activePlace.id === pl.id && (inspectorOpen || !isCanvasHome);
                                return (
                                  <button
                                    key={pl.id}
                                    type="button"
                                    onClick={() => openPlace(pl)}
                                    className={`flex items-center justify-between gap-2 rounded-2xl px-3.5 py-2.5 text-start text-xs font-bold transition ${
                                      selected
                                        ? 'bg-brand-soft text-ink ring-2 ring-brand'
                                        : 'bg-canvas text-ink hover:bg-surface-2'
                                    }`}
                                  >
                                    <span className="truncate">{pl.name}</span>
                                    <span
                                      className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                                        TIER_STYLE[pl.tier]
                                      }`}
                                    >
                                      {TIER_LABEL[pl.tier]}
                                    </span>
                                  </button>
                                );
                              })}
                            </div>

                            <div className="hidden flex-col items-end gap-1.5 sm:flex">
                              {['📍 인계동', '📍 성수', '#회식', '#해장', '#2차'].map((tag) => (
                                <span
                                  key={tag}
                                  className="rounded-full bg-surface-2/80 px-3 py-1.5 text-xs font-semibold text-ink-muted"
                                >
                                  {tag}
                                </span>
                              ))}
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-ink-muted">
                            <span>지인 150 · 공동 맛집 48 · 전체 300</span>
                            <span className="font-mono text-[10px]">
                              {isCanvasHome ? '인스펙터 숨김으로 캔버스 몰입 극대화' : '인스펙터 고정 점유 중'}
                            </span>
                          </div>
                        </div>

                        {/* AS-IS 고정 우측 인스펙터 */}
                        {!isCanvasHome && !isMobile ? (
                          <aside className="flex w-72 shrink-0 flex-col gap-3 rounded-3xl bg-surface p-4 shadow-sm">
                            <InspectorContent place={activePlace} />
                          </aside>
                        ) : null}

                        {/* A / B / C 선택형 인스펙터 (오버레이 드로어 / 모바일 바텀시트) */}
                        {isCanvasHome && inspectorOpen ? (
                          <div
                            className={`absolute z-30 rounded-3xl bg-surface p-4 shadow-float ring-1 ring-line/70 ${
                              isMobile
                                ? 'inset-x-2 bottom-2'
                                : 'bottom-2 end-2 top-2 w-72 overflow-y-auto'
                            }`}
                          >
                            <div className="mb-3 flex items-center justify-between">
                              <span className="font-mono text-[10px] font-bold text-brand">
                                {isMobile ? 'BOTTOM SHEET' : 'OVERLAY DRAWER'}
                              </span>
                              <button
                                type="button"
                                onClick={() => setInspectorOpen(false)}
                                className="rounded-full bg-surface-2 px-2.5 py-1 text-[11px] font-bold text-ink-muted hover:text-ink"
                              >
                                닫기 ✕
                              </button>
                            </div>
                            <InspectorContent place={activePlace} />
                          </div>
                        ) : null}

                        {/* C안: 네트워크 위 친구 관리 시트 */}
                        {isThreeTabs && friendsSheetOpen ? (
                          <div className="absolute inset-x-3 bottom-3 top-3 z-40 flex flex-col gap-3 overflow-y-auto rounded-3xl bg-surface p-5 shadow-float ring-1 ring-line/70">
                            <div className="flex items-center justify-between">
                              <div>
                                <p className="font-mono text-[10px] font-bold text-accent">
                                  INLINE SHEET
                                </p>
                                <h3 className="text-base font-bold text-ink">친구 연결 · 초대</h3>
                              </div>
                              <button
                                type="button"
                                onClick={() => setFriendsSheetOpen(false)}
                                className="rounded-full bg-surface-2 px-3 py-1 text-xs font-bold text-ink-muted"
                              >
                                닫기 ✕
                              </button>
                            </div>
                            <p className="text-xs text-ink-muted">
                              별도 탭으로 이동하지 않고 네트워크 화면 위에서 바로 지인을 초대·연결해요.
                            </p>
                            <div className="flex flex-col divide-y divide-line/50 rounded-2xl bg-surface-2/50">
                              {['민수 · 공동 12곳', '지은 · 공동 8곳', '태호 · 공동 5곳'].map((f) => (
                                <div key={f} className="flex items-center justify-between px-4 py-3 text-xs font-semibold">
                                  <span>{f}</span>
                                  <span className="text-brand">연결됨</span>
                                </div>
                              ))}
                            </div>
                            <button
                              type="button"
                              className="mt-auto min-h-11 rounded-full bg-brand text-xs font-extrabold text-brand-ink"
                            >
                              초대 링크 복사하기
                            </button>
                          </div>
                        ) : null}
                      </div>
                    </div>
                  ) : null}

                  {screen === 'records' ? (
                    <div className="flex flex-1 flex-col gap-4 p-4 lg:p-6">
                      <div className={plan === 'asis' || plan === 'b' ? 'rounded-3xl bg-surface p-5' : ''}>
                        <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-brand">
                          Log
                        </p>
                        <h2 className="mt-1 text-2xl font-bold text-ink">기록</h2>
                        <p className="text-xs text-ink-muted">내가 태깅한 맛집과 방문 예정 목록</p>
                      </div>
                      <ul className="divide-y divide-line/50 overflow-hidden rounded-3xl bg-surface">
                        {MOCK_PLACES.map((pl) => (
                          <li key={pl.id} className="flex items-center justify-between px-4 py-3.5 text-sm">
                            <div>
                              <p className="font-bold text-ink">{pl.name}</p>
                              <p className="text-xs text-ink-muted">
                                {pl.area} · {pl.category} · {pl.occasion}
                              </p>
                            </div>
                            <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${TIER_STYLE[pl.tier]}`}>
                              {TIER_LABEL[pl.tier]}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}

                  {screen === 'friends' ? (
                    <div className="flex flex-1 flex-col gap-4 p-4 lg:p-6">
                      <div>
                        <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-brand">
                          Friends
                        </p>
                        <h2 className="mt-1 text-2xl font-bold text-ink">친구</h2>
                        <p className="text-xs text-ink-muted">초대 링크와 연락처로 연결한 지인</p>
                      </div>
                      <ul className="divide-y divide-line/50 overflow-hidden rounded-3xl bg-surface">
                        {['민수 · 입맛 궁합 68%', '지은 · 입맛 궁합 54%', '태호 · 입맛 궁합 41%'].map((f) => (
                          <li key={f} className="flex items-center justify-between px-4 py-3.5 text-sm font-semibold">
                            <span>{f}</span>
                            <span className="rounded-full bg-surface-2 px-2.5 py-1 text-[11px] text-ink-muted">
                              공동 맛집 보기
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}

                  {screen === 'me' ? (
                    <div className="flex flex-1 flex-col gap-4 p-4 lg:p-6">
                      <div>
                        <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-brand">
                          Settings
                        </p>
                        <h2 className="mt-1 text-2xl font-bold text-ink">설정</h2>
                        <p className="text-xs text-ink-muted">
                          {plan === 'asis' || plan === 'b'
                            ? '기존 2열 그리드 (항목 3개 → 우측 하단 빈 칸)'
                            : 'Apple Inset Grouped List (빈 칸 없는 단일 그룹)'}
                        </p>
                      </div>

                      {plan === 'asis' || plan === 'b' ? (
                        <div className="grid gap-3 sm:grid-cols-2">
                          <div className="rounded-3xl bg-surface p-5 font-bold">공개 범위 →</div>
                          <div className="rounded-3xl bg-surface p-5 font-bold">로그아웃 →</div>
                          <div className="rounded-3xl bg-surface p-5 font-bold">선호 지도 앱</div>
                        </div>
                      ) : (
                        <div className="mx-auto w-full max-w-2xl space-y-4">
                          <div className="divide-y divide-line/50 overflow-hidden rounded-3xl bg-surface">
                            <div className="flex min-h-14 items-center justify-between px-5 text-sm">
                              <div>
                                <p className="font-bold text-ink">공개 범위</p>
                                <p className="text-xs text-ink-muted">친구 공개 · 링크 공개 · 나만 보기</p>
                              </div>
                              <span className="text-ink-muted">›</span>
                            </div>
                            <div className="flex min-h-14 items-center justify-between px-5 text-sm">
                              <div>
                                <p className="font-bold text-ink">선호 지도 앱</p>
                                <p className="text-xs text-ink-muted">네이버 지도 · 카카오맵 · 구글 지도</p>
                              </div>
                              <span className="text-xs font-bold text-brand">네이버</span>
                            </div>
                          </div>
                          <div className="overflow-hidden rounded-3xl bg-surface">
                            <div className="flex min-h-14 items-center justify-center px-5 text-sm font-bold text-accent">
                              로그아웃
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  ) : null}

                  {/* 모바일 하단 탭바 */}
                  {isMobile ? (
                    <div className="mt-auto border-t border-line/60 bg-surface/95 px-2 pb-4 pt-2 backdrop-blur">
                      <div className="mb-2 px-2">
                        <button
                          type="button"
                          className="flex min-h-10 w-full items-center justify-center gap-1.5 rounded-full bg-accent text-xs font-extrabold text-accent-ink"
                        >
                          📷 다녀왔어요
                        </button>
                      </div>
                      <div
                        className={`grid text-center text-[10px] font-bold ${
                          isThreeTabs ? 'grid-cols-3' : 'grid-cols-4'
                        }`}
                      >
                        {tabs.map((t) => (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => setScreen(t.id)}
                            className={`flex min-h-10 flex-col items-center justify-center gap-0.5 ${
                              screen === t.id ? 'text-brand' : 'text-ink-muted'
                            }`}
                          >
                            <span>{t.icon}</span>
                            <span>{t.label}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : null}
                </div>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}

function InspectorContent({ place }: { place: MockPlace }) {
  return (
    <div className="space-y-3 text-xs">
      <div>
        <span className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-bold ${TIER_STYLE[place.tier]}`}>
          {TIER_LABEL[place.tier]}
        </span>
        <h3 className="mt-1.5 text-lg font-bold text-ink">{place.name}</h3>
        <p className="text-ink-muted">
          {place.area} · {place.category} · {place.occasion}
        </p>
      </div>
      <div className="rounded-2xl bg-surface-2/60 p-3 space-y-1.5">
        <p className="text-ink">“{place.memo}”</p>
        <p className="font-bold text-accent">
          함께 인정: {place.friends.length > 0 ? place.friends.join(', ') : '아직 나만 태깅'}
        </p>
      </div>
      <div className="grid grid-cols-3 gap-1.5 font-bold">
        {['네이버', '카카오', '구글'].map((m) => (
          <span key={m} className="rounded-full bg-surface-2 py-2 text-center text-[11px] text-ink">
            {m}
          </span>
        ))}
      </div>
      <button
        type="button"
        className="min-h-10 w-full rounded-full bg-brand font-bold text-brand-ink"
      >
        나도 맛있음 태깅 (+1)
      </button>
    </div>
  );
}

function WelcomePreview({ plan, isMobile }: { plan: PlanId; isMobile: boolean }) {
  const unified = plan === 'a' || plan === 'c';
  return (
    <div className="flex flex-col gap-6 p-6 lg:p-10">
      <div className="flex items-center justify-between">
        <span className="font-display text-lg font-extrabold text-brand">Go2Again</span>
        <span className="rounded-full bg-surface-2 px-3 py-1 text-[11px] font-bold text-ink-muted">
          {unified ? '메시지 통일됨 (공동 맛집 승화)' : '기존: 단골 재방문 vs 공동 맛집 혼재'}
        </span>
      </div>

      <div className={`grid gap-6 ${isMobile ? 'grid-cols-1' : 'grid-cols-12 items-center'}`}>
        <div className={`${isMobile ? '' : 'col-span-6'} space-y-4`}>
          <p className="font-mono text-[11px] font-bold text-brand">
            {unified ? 'SHARED FOOD NETWORK · Go2Again' : 'REAL REVISIT LOG · Go2Again'}
          </p>
          <h2 className="text-3xl font-bold leading-tight text-ink">
            {unified ? (
              <>
                내 맛집이 친구와 만나
                <br />
                <span className="text-brand">공동 맛집</span>이 되는 곳.
              </>
            ) : (
              <>
                Go once. Love it.
                <br />
                <span className="text-brand">Go again.</span>
              </>
            )}
          </h2>
          <p className="text-sm text-ink-muted">
            {unified
              ? '맛있음 태깅 한 번 → 지인에게 공유 → 친구도 태깅하면 우리 네트워크의 공동 맛집으로 승화돼요.'
              : '별 다섯 개보다, 친구가 세 번 간 집. (아래 #how 인터랙티브와 다른 이야기)'}
          </p>
          <button
            type="button"
            className="min-h-11 rounded-full bg-brand px-6 text-sm font-extrabold text-brand-ink"
          >
            시작하기
          </button>
        </div>

        <div className={`${isMobile ? '' : 'col-span-6'} rounded-3xl bg-surface p-5 shadow-float`}>
          {unified ? (
            <div className="space-y-3">
              <p className="font-mono text-[10px] font-bold text-brand">LIVE PREVIEW · 승격 흐름</p>
              <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
                <span className="rounded-full bg-brand px-3 py-1 text-brand-ink">나 · 태깅</span>
                <span className="text-ink-muted">→</span>
                <span className="rounded-full bg-surface-2 px-3 py-1 text-ink">성수 골목국수</span>
                <span className="text-ink-muted">←</span>
                <span className="rounded-full bg-accent/15 px-3 py-1 text-accent">민수·지은</span>
              </div>
              <div className="rounded-2xl bg-brand-soft p-3 text-xs font-bold text-brand">
                ★ 3명이 함께 인정 → 네트워크 공동 허브 승격!
              </div>
              <p className="text-[11px] text-ink-muted">
                위치·길찾기는 네이버·카카오·구글 지도 앱으로 바로 열어요.
              </p>
            </div>
          ) : (
            <div className="space-y-2 text-xs">
              <p className="font-mono text-[10px] font-bold text-brand">SEONGSU · REVISITS (구버전)</p>
              <div className="rounded-xl bg-canvas p-3">성수 골목국수 · 민수 4회 · 지은 3회 다시 감</div>
              <div className="rounded-xl bg-canvas p-3">성수 연탄돼지 · 지은 2회 · 민수 2회 다시 감</div>
              <div className="rounded-xl bg-canvas p-3">성수 작은빵집 · 지은 3회 다시 감</div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
