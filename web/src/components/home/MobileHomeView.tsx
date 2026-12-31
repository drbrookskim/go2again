'use client';
// 모바일 전용 홈 화면 — IBM Carbon 간격 토큰($spacing-01~$spacing-13) + 7대 UI 기준 반영:
// 하이어라키(단일 초점 CTA) · 기준선 정렬 · 반경 토큰 · 명도 대비 · 타입 스케일 · 여백 분리 · 버튼 어포던스.
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { NewCollectionSheet } from '@/components/records/NewCollectionSheet';
import { ErrorState } from '@/components/states/ErrorState';
import { Skeleton } from '@/components/states/Skeleton';
import { SketchCategoryIcon } from '@/components/ui/SketchCategoryIcon';
import { SketchUser } from '@/components/ui/SketchIcons';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { AREA_LABELS } from '@/domain/constants';
import type { OntologyGraph, PlaceNode, PlaceTier } from '@/domain/ontology';
import type { ApiFailureKind } from '@/lib/fetch-api';
import { useApiQuery } from '@/lib/use-api-query';
import type { CollectionDetailResult, CollectionsResult } from '@/types/api';

const ALL_TAB = '__all__';
const AUTO_CAT_PREFIX = 'cat:';
const VIEW_MODE_KEY = 'dg_my_view_mode';

type ViewMode = 'list' | 'grid';

type CirclePlace = {
  placeId: string;
  name: string;
  category: string;
  areaLabel: string | null;
  highlighted: boolean;
  tierLabel: string | null;
  memo: string | null;
};

const TIER_ORDER: Record<PlaceTier, number> = {
  hub: 0,
  shared: 1,
  solo: 2,
  friend: 3,
  planned: 4,
};

function circlePlacesFromGraph(graph: OntologyGraph | null): CirclePlace[] {
  if (!graph) return [];
  const places = graph.nodes.filter((n): n is PlaceNode => n.kind === 'place');
  places.sort((a, b) => {
    const tDiff = TIER_ORDER[a.props.tier] - TIER_ORDER[b.props.tier];
    if (tDiff !== 0) return tDiff;
    return b.props.totalVisits - a.props.totalVisits;
  });
  return places.map((p) => ({
    placeId: p.props.placeId,
    name: p.label,
    category: p.props.category,
    areaLabel: p.props.areaLabel || null,
    highlighted: p.props.tier === 'shared' || p.props.tier === 'hub',
    tierLabel: p.props.tier === 'hub' ? '공동 허브' : p.props.tier === 'shared' ? '공동 맛집' : null,
    memo: p.props.myMemo?.trim() || null,
  }));
}

function CollectionPlacesGrid({
  collectionId,
  collectionName,
  viewMode,
  memoByPlaceId,
}: {
  collectionId: string;
  collectionName: string;
  viewMode: ViewMode;
  memoByPlaceId: Map<string, string>;
}) {
  const q = useApiQuery<CollectionDetailResult>(
    `/api/collections/${encodeURIComponent(collectionId)}`,
  );

  if (q.status === 'loading') {
    return (
      <div className="p-[var(--spacing-05)]">
        <Skeleton />
      </div>
    );
  }
  if (q.status === 'error') {
    return (
      <div className="p-[var(--spacing-05)]">
        <ErrorState kind={q.kind} onRetry={q.retry} />
      </div>
    );
  }

  const items: CirclePlace[] = q.data.items.map((item) => ({
    placeId: item.place.placeId,
    name: item.place.name,
    category: item.place.category,
    areaLabel: item.place.area === 'outside' ? null : AREA_LABELS[item.place.area],
    highlighted: item.visitCount >= 2,
    tierLabel: item.visitCount >= 2 ? '단골' : null,
    memo: memoByPlaceId.get(item.place.placeId) ?? null,
  }));

  if (items.length === 0) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-[var(--spacing-04)] px-[var(--spacing-06)] py-[var(--spacing-08)] text-center">
        <p className="text-sm font-semibold leading-[1.45] text-ink">
          <strong className="font-bold">{collectionName}</strong>에 아직 담은 가게가 없어요
        </p>
        <Link
          href={`/records/collections/${encodeURIComponent(collectionId)}`}
          className="inline-flex min-h-[var(--spacing-08)] cursor-pointer items-center justify-center rounded-full border border-line bg-surface-2 px-[var(--spacing-06)] text-sm font-bold leading-[1.25] text-ink transition hover:border-brand/60 hover:bg-brand-soft hover:text-brand active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
        >
          장소 넣기
        </Link>
      </div>
    );
  }

  return <PlaceBubbleGrid items={items} ariaLabel={`${collectionName} 가게 목록`} viewMode={viewMode} />;
}

function shortPlaceTitle(name: string): string {
  const stripped = name.replace(/\s*\([^)]*\)\s*$/, '').trim();
  return stripped || name.trim();
}

function PlaceBubbleGrid({
  items,
  ariaLabel,
  viewMode,
}: {
  items: CirclePlace[];
  ariaLabel: string;
  viewMode: ViewMode;
}) {
  if (viewMode === 'list') {
    return (
      <ul aria-label={ariaLabel} className="divide-y divide-line/60 border-b border-line/60 bg-surface">
        {items.map((place) => {
          const displayName = shortPlaceTitle(place.name);
          const branchMatch = place.name.match(/\(([^)]+)\)\s*$/);
          const branch = branchMatch ? branchMatch[1] : null;
          const metaParts = [
            place.category.trim() && place.category.trim() !== '기타' ? place.category.trim() : null,
            place.areaLabel,
            branch,
          ].filter(Boolean);
          const metaLine = metaParts.join(' · ');

          return (
            <li key={place.placeId}>
              <Link
                href={`/places/${encodeURIComponent(place.placeId)}`}
                aria-label={place.name}
                title={place.name}
                data-testid={`mobile-place-bubble-${place.placeId}`}
                className="group flex min-h-[68px] w-full cursor-pointer items-center gap-[var(--spacing-04)] px-[var(--spacing-05)] py-[var(--spacing-04)] text-left transition-colors duration-150 hover:bg-surface-2/45 active:bg-surface-2/75 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-brand"
              >
                <span
                  aria-hidden="true"
                  className={`relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition duration-200 ${
                    place.highlighted ? 'place-medallion-featured' : 'place-medallion'
                  }`}
                >
                  <span className="place-medallion-ring pointer-events-none absolute inset-[3px] rounded-full" />
                  <SketchCategoryIcon
                    category={place.category}
                    size={20}
                    strokeWidth={1.55}
                    className="place-medallion-icon relative transition-colors duration-200"
                  />
                </span>

                <span aria-hidden="true" className="flex min-w-0 flex-1 flex-col gap-[var(--spacing-01)]">
                  <span className="flex min-w-0 items-center gap-[var(--spacing-02)]">
                    <span className="truncate text-[15px] font-bold leading-[1.3] tracking-[-0.015em] text-ink">
                      {displayName}
                    </span>
                    {place.tierLabel ? (
                      <span className="shrink-0 whitespace-nowrap rounded-[var(--radius-nested)] border border-brand/35 bg-brand-soft px-1.5 py-0.5 text-[10px] font-bold leading-none text-brand">
                        {place.tierLabel}
                      </span>
                    ) : null}
                  </span>
                  {metaLine ? (
                    <span className="truncate text-[12px] font-medium leading-[1.35] text-ink-muted">
                      {metaLine}
                    </span>
                  ) : null}
                </span>

                <svg
                  aria-hidden="true"
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="shrink-0 text-ink-muted/70 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-brand"
                >
                  <path d="m9 6 6 6-6 6" />
                </svg>
              </Link>
            </li>
          );
        })}
      </ul>
    );
  }

  return (
    <ul
      aria-label={ariaLabel}
      className="grid grid-cols-2 gap-[var(--spacing-04)] p-[var(--spacing-04)] pb-[var(--spacing-05)]"
    >
      {items.map((place) => {
        const displayName = shortPlaceTitle(place.name);
        const branchMatch = place.name.match(/\(([^)]+)\)\s*$/);
        const branch = branchMatch ? branchMatch[1] : null;
        const categoryText =
          place.category.trim() && place.category.trim() !== '기타' ? place.category.trim() : null;
        const subMeta = [place.areaLabel, branch].filter(Boolean).join(' · ');

        return (
          <li key={place.placeId} className="flex min-w-0">
            <Link
              href={`/places/${encodeURIComponent(place.placeId)}`}
              aria-label={place.name}
              title={place.name}
              data-testid={`mobile-place-bubble-${place.placeId}`}
              className={`group flex min-h-[124px] w-full min-w-0 cursor-pointer flex-col justify-between gap-[var(--spacing-04)] rounded-[var(--radius-control)] border p-[var(--spacing-04)] text-left transition duration-200 hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand ${
                place.highlighted
                  ? 'border-brand/55 bg-brand-soft/45 shadow-sm hover:border-brand'
                  : 'border-line bg-surface shadow-[0_6px_16px_-12px_rgba(23,22,20,0.18)] hover:border-brand/45 hover:bg-surface-2/35'
              }`}
            >
              {/* 상단: 소형 각인 코인 배지 + 카테고리/티어 태그 */}
              <span aria-hidden="true" className="flex w-full min-w-0 items-center justify-between gap-[var(--spacing-02)]">
                <span
                  className={`relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition duration-200 ${
                    place.highlighted ? 'place-medallion-featured' : 'place-medallion'
                  }`}
                >
                  <span className="place-medallion-ring pointer-events-none absolute inset-[3px] rounded-full" />
                  <SketchCategoryIcon
                    category={place.category}
                    size={17}
                    strokeWidth={1.55}
                    className="place-medallion-icon relative transition-colors duration-200"
                  />
                </span>
                {place.tierLabel ? (
                  <span className="shrink-0 whitespace-nowrap rounded-[var(--radius-nested)] border border-brand/35 bg-brand-soft px-1.5 py-0.5 text-[10px] font-bold leading-none text-brand">
                    {place.tierLabel}
                  </span>
                ) : categoryText ? (
                  <span className="min-w-0 truncate rounded-[var(--radius-nested)] border border-line/80 bg-surface-2/75 px-1.5 py-0.5 text-[10px] font-semibold leading-none text-ink-muted">
                    {categoryText}
                  </span>
                ) : null}
              </span>

              {/* 하단: 상호명(어절 단위 최대 2줄) + 동네·지점 + 한줄 메모 */}
              <span aria-hidden="true" className="flex min-w-0 flex-col gap-[var(--spacing-01)]">
                <span className="line-clamp-2 break-keep text-[14px] font-bold leading-[1.3] tracking-[-0.015em] text-ink">
                  {displayName}
                </span>
                {subMeta ? (
                  <span className="truncate text-[11px] font-medium leading-[1.35] text-ink-muted">
                    {subMeta}
                  </span>
                ) : null}
                {place.memo ? (
                  <span className="mt-[var(--spacing-02)] truncate border-t border-line/50 pt-[var(--spacing-02)] text-[11px] font-medium leading-[1.35] text-ink/85">
                    {place.memo}
                  </span>
                ) : null}
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

export function MobileHomeView({
  userName = null,
  userImage = null,
  initialCollections,
  graph,
  graphStatus,
  graphErrorKind,
  onRetryGraph,
}: {
  userName?: string | null;
  userImage?: string | null;
  initialCollections?: CollectionsResult;
  graph: OntologyGraph | null;
  graphStatus: 'loading' | 'error' | 'success';
  graphErrorKind?: ApiFailureKind;
  onRetryGraph: () => void;
}) {
  const collectionsQuery = useApiQuery<CollectionsResult>('/api/collections', {
    initialData: initialCollections,
  });
  const [activeTab, setActiveTab] = useState<string>(ALL_TAB);
  const [creating, setCreating] = useState(false);
  const [createdVersion, setCreatedVersion] = useState(0);
  const [viewMode, setViewMode] = useState<ViewMode>('list');
  const [avatarFailed, setAvatarFailed] = useState(false);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(VIEW_MODE_KEY);
      if (saved === 'list' || saved === 'grid') setViewMode(saved);
    } catch {
      // ignore storage errors
    }
  }, []);

  function changeViewMode(next: ViewMode) {
    setViewMode(next);
    try {
      window.localStorage.setItem(VIEW_MODE_KEY, next);
    } catch {
      // ignore storage errors
    }
  }

  useEffect(() => {
    const onRecorded = () => collectionsQuery.retry();
    window.addEventListener('dg:checkin-recorded', onRecorded);
    return () => window.removeEventListener('dg:checkin-recorded', onRecorded);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const collections = useMemo(
    () => (collectionsQuery.status === 'success' ? collectionsQuery.data.items : []),
    [collectionsQuery],
  );
  const allPlaces = useMemo(() => circlePlacesFromGraph(graph), [graph]);
  const memoByPlaceId = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of allPlaces) {
      if (p.memo) map.set(p.placeId, p.memo);
    }
    return map;
  }, [allPlaces]);

  // 장소들의 세부 카테고리(예: 해장국, 찌개·전골, 포장마차, 호프·주점 등)를 자동 폴더 탭으로 추출
  const autoCategories = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of allPlaces) {
      const cat = p.category.trim();
      if (!cat || cat === '기타') continue;
      counts.set(cat, (counts.get(cat) ?? 0) + 1);
    }
    const collectionNames = new Set(collections.map((c) => c.name.trim()));
    return [...counts.entries()]
      .filter(([name]) => !collectionNames.has(name))
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'ko'))
      .map(([name]) => name);
  }, [allPlaces, collections]);

  const activeCategory = activeTab.startsWith(AUTO_CAT_PREFIX)
    ? activeTab.slice(AUTO_CAT_PREFIX.length)
    : null;
  const visibleCategoryPlaces = useMemo(
    () => (activeCategory ? allPlaces.filter((p) => p.category.trim() === activeCategory) : allPlaces),
    [allPlaces, activeCategory],
  );

  const activeCollection =
    activeTab === ALL_TAB || activeCategory !== null
      ? null
      : collections.find((c) => c.collectionId === activeTab) ?? null;

  const trimmedName = userName?.trim() ?? '';
  const initial = trimmedName ? Array.from(trimmedName)[0] : '';
  const accountLabel = trimmedName ? `${trimmedName} 계정 · 설정으로 이동` : '계정 · 설정으로 이동';

  return (
    <div
      data-testid="mobile-home-view"
      className="flex h-[calc(100dvh-var(--spacing-13)-env(safe-area-inset-top)-var(--bottom-safe))] min-h-[460px] flex-col gap-[var(--spacing-05)] px-[var(--spacing-05)] pt-[var(--spacing-04)]"
    >
      {/* 상단 카드 — 다른 탭(PageHero)과 동일한 좌표·표면·diner-glow·ThemeToggle 기준선 싱크 */}
      <header className="relative shrink-0 rounded-[var(--radius-panel)] border border-line bg-surface p-[var(--spacing-05)] text-ink">
        <div
          aria-hidden="true"
          className="diner-glow pointer-events-none absolute inset-0 overflow-hidden rounded-[var(--radius-panel)] opacity-70"
        />
        <div className="relative">
          <div className="flex items-center justify-between gap-[var(--spacing-03)]">
            <p className="flex min-w-0 items-center gap-[var(--spacing-03)] font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-brand">
              <span aria-hidden="true" className="amber-dot inline-block h-[var(--spacing-03)] w-[var(--spacing-03)] shrink-0 rounded-full bg-brand" />
              <span className="truncate">MY · PLACES</span>
            </p>
            <ThemeToggle compact />
          </div>

          <div className="mt-[var(--spacing-03)] flex flex-col items-center">
            <Link
              href="/me"
              aria-label={accountLabel}
              data-testid="mobile-account-icon"
              className="group relative inline-flex h-[56px] w-[56px] cursor-pointer items-center justify-center rounded-full border border-line bg-surface-2 text-xl font-bold leading-none text-brand transition hover:border-brand/70 hover:bg-brand-soft active:scale-[0.97] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
            >
              {userImage && !avatarFailed ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={userImage}
                  alt=""
                  referrerPolicy="no-referrer"
                  onError={() => setAvatarFailed(true)}
                  className="h-full w-full rounded-full object-cover"
                />
              ) : initial ? (
                <span aria-hidden="true">{initial}</span>
              ) : (
                <SketchUser size={26} />
              )}
              <span
                aria-hidden="true"
                className="absolute bottom-0 right-0 h-[var(--spacing-04)] w-[var(--spacing-04)] rounded-full border-2 border-surface bg-emerald-500"
              />
            </Link>
            {trimmedName ? (
              <span className="mt-[var(--spacing-02)] text-[12px] font-semibold leading-[1.35] text-ink">
                {trimmedName}
              </span>
            ) : null}
          </div>
        </div>
      </header>

      {/* Liquid Glass 필 탭 바 (가로 스크롤, 글로우 링 여백 확보) */}
      <div className="flex min-h-0 flex-1 flex-col gap-[var(--spacing-03)]">
      <div className="flex shrink-0 items-center gap-[var(--spacing-03)]">
        <div
          role="tablist"
          aria-label="내 카테고리"
          className="flex min-w-0 flex-1 items-center gap-[var(--spacing-03)] overflow-x-auto px-[var(--spacing-01)] py-[var(--spacing-02)] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === ALL_TAB}
            onClick={() => setActiveTab(ALL_TAB)}
            className={`relative inline-flex h-[38px] shrink-0 cursor-pointer items-center whitespace-nowrap rounded-full px-[var(--spacing-05)] text-sm leading-[1.25] transition active:scale-[0.97] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:cursor-not-allowed disabled:opacity-45 ${
              activeTab === ALL_TAB
                ? 'glass-pill-active font-bold text-ink'
                : 'glass-pill font-semibold text-ink-muted hover:text-ink'
            }`}
          >
            전체
          </button>

          {autoCategories.map((cat) => {
            const tabKey = `${AUTO_CAT_PREFIX}${cat}`;
            const selected = activeTab === tabKey;
            return (
              <button
                key={tabKey}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setActiveTab(tabKey)}
                className={`relative inline-flex h-[38px] max-w-[144px] shrink-0 cursor-pointer items-center truncate whitespace-nowrap rounded-full px-[var(--spacing-05)] text-sm leading-[1.25] transition active:scale-[0.97] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:cursor-not-allowed disabled:opacity-45 ${
                  selected
                    ? 'glass-pill-active font-bold text-ink'
                    : 'glass-pill font-semibold text-ink-muted hover:text-ink'
                }`}
              >
                {cat}
              </button>
            );
          })}

          {collections.map((c) => {
            const selected = activeTab === c.collectionId;
            return (
              <button
                key={c.collectionId}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setActiveTab(c.collectionId)}
                className={`relative inline-flex h-[38px] max-w-[144px] shrink-0 cursor-pointer items-center truncate whitespace-nowrap rounded-full px-[var(--spacing-05)] text-sm leading-[1.25] transition active:scale-[0.97] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:cursor-not-allowed disabled:opacity-45 ${
                  selected
                    ? 'glass-pill-active font-bold text-ink'
                    : 'glass-pill font-semibold text-ink-muted hover:text-ink'
                }`}
              >
                {c.name}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          aria-label="카테고리 추가"
          title="새 카테고리 추가"
          onClick={() => setCreating(true)}
          className="glass-pill inline-flex h-[38px] w-[38px] shrink-0 cursor-pointer items-center justify-center rounded-full text-base font-bold leading-none text-ink transition hover:text-brand active:scale-[0.96] disabled:cursor-not-allowed disabled:opacity-45 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
        >
          +
        </button>
      </div>

      {/* 패널 내부 보기 전환(우측 상단 1열/2열) + 목록 영역 */}
      <div
        role="tabpanel"
        className="luxury-panel flex min-h-0 flex-1 flex-col overflow-hidden rounded-[var(--radius-panel)]"
      >
        <div className="flex shrink-0 items-center justify-between gap-[var(--spacing-03)] border-b border-line/60 px-[var(--spacing-04)] py-[var(--spacing-02)]">
          <span className="min-w-0 truncate text-[11px] font-bold tracking-[0.02em] text-ink-muted">
            {activeCategory ?? activeCollection?.name ?? '전체'}
          </span>
          <div
            role="group"
            aria-label="보기 방식"
            className="soft-seg inline-flex shrink-0 items-center gap-0.5 rounded-full p-0.5"
          >
            <button
              type="button"
              aria-label="리스트 보기"
              title="리스트 보기"
              aria-pressed={viewMode === 'list'}
              onClick={() => changeViewMode('list')}
              className={`inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-full transition active:scale-[0.95] focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand ${
                viewMode === 'list'
                  ? 'soft-seg-active'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M8 6h12" />
                <path d="M8 12h12" />
                <path d="M8 18h12" />
                <path d="M4 6h.01" />
                <path d="M4 12h.01" />
                <path d="M4 18h.01" />
              </svg>
            </button>
            <button
              type="button"
              aria-label="카드 보기"
              title="카드 보기"
              aria-pressed={viewMode === 'grid'}
              onClick={() => changeViewMode('grid')}
              className={`inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-full transition active:scale-[0.95] focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand ${
                viewMode === 'grid'
                  ? 'soft-seg-active'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <rect x="4" y="4" width="6.5" height="6.5" rx="1.5" />
                <rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5" />
                <rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5" />
                <rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5" />
              </svg>
            </button>
          </div>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
          {activeTab === ALL_TAB || activeCategory !== null ? (
            graphStatus === 'loading' ? (
              <div className="p-[var(--spacing-05)]">
                <Skeleton />
              </div>
            ) : graphStatus === 'error' ? (
              <div className="p-[var(--spacing-05)]">
                <ErrorState kind={graphErrorKind ?? 'server'} onRetry={onRetryGraph} />
              </div>
            ) : visibleCategoryPlaces.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center gap-[var(--spacing-04)] px-[var(--spacing-06)] py-[var(--spacing-08)] text-center">
                <p className="text-sm font-semibold leading-[1.45] text-ink">
                  아직 담은 가게가 없어요
                </p>
                <Link
                  href="/pick"
                  className="inline-flex min-h-[var(--spacing-08)] cursor-pointer items-center justify-center rounded-full border border-line bg-surface-2 px-[var(--spacing-06)] text-sm font-bold leading-[1.25] text-ink transition hover:border-brand/60 hover:bg-brand-soft hover:text-brand active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
                >
                  가본 곳 고르기
                </Link>
              </div>
            ) : (
              <PlaceBubbleGrid
                items={visibleCategoryPlaces}
                ariaLabel={activeCategory ? `${activeCategory} 가게 목록` : '전체 가게 목록'}
                viewMode={viewMode}
              />
            )
          ) : activeCollection ? (
            <CollectionPlacesGrid
              key={`${activeCollection.collectionId}-${createdVersion}`}
              collectionId={activeCollection.collectionId}
              collectionName={activeCollection.name}
              viewMode={viewMode}
              memoByPlaceId={memoByPlaceId}
            />
          ) : (
            <div className="p-[var(--spacing-05)]">
              <Skeleton />
            </div>
          )}
        </div>
      </div>
      </div>

      {creating ? (
        <NewCollectionSheet
          onClose={() => setCreating(false)}
          onCreated={(c) => {
            setCreating(false);
            setCreatedVersion((v) => v + 1);
            collectionsQuery.setData((d) => ({
              items: d ? [...d.items, c] : [c],
            }));
            setActiveTab(c.collectionId);
          }}
        />
      ) : null}
    </div>
  );
}
