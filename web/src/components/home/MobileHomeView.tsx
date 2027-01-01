'use client';
// 모바일 전용 홈 화면 — IBM Carbon 간격 토큰($spacing-01~$spacing-13) + 7대 UI 기준 반영:
// 하이어라키(단일 초점 CTA) · 기준선 정렬 · 반경 토큰 · 명도 대비 · 타입 스케일 · 여백 분리 · 버튼 어포던스.
import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useToast } from '@/components/feedback/ToastProvider';
import { NewCollectionSheet } from '@/components/records/NewCollectionSheet';
import { ErrorState } from '@/components/states/ErrorState';
import { Skeleton } from '@/components/states/Skeleton';
import { AvatarGroup } from '@/components/ui/AvatarGroup';
import { Button, LinkButton } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { SketchCategoryIcon } from '@/components/ui/SketchCategoryIcon';
import { SketchUser } from '@/components/ui/SketchIcons';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { formatPlaceRegion } from '@/domain/format';
import { formatMonthDayKst } from '@/domain/time';
import type { OntologyGraph, PlaceMemoEntry, PlaceNode, PlaceTier } from '@/domain/ontology';
import { apiFetch, type ApiFailureKind } from '@/lib/fetch-api';
import { getMutationVersion, markDataMutated } from '@/lib/mutation-sync';
import { useApiQuery } from '@/lib/use-api-query';
import type { CollectionDetailResult, CollectionsResult, MemoResult, Visibility } from '@/types/api';

const VISIBILITY_LABELS: Record<Visibility, string> = {
  private: '나만 보기',
  friends: '친구 공개',
  link: '전체공개',
};

const VISIBILITY_DESCS: Record<Visibility, string> = {
  private: '나만 볼 수 있어요',
  friends: '맞팔 친구에게 공개돼요',
  link: '누구나 볼 수 있어요',
};

const ALL_TAB = '__all__';
const AUTO_CAT_PREFIX = 'cat:';
const VIEW_MODE_KEY = 'dg_my_view_mode';

export type ViewMode = 'list' | 'grid';

export type CirclePlace = {
  placeId: string;
  name: string;
  category: string;
  areaLabel: string | null;
  highlighted: boolean;
  tierLabel: string | null;
  visibility?: Visibility;
  myRegistered?: boolean;
  memos: PlaceMemoEntry[];
};

const TIER_ORDER: Record<PlaceTier, number> = {
  hub: 0,
  shared: 1,
  solo: 2,
  friend: 3,
  planned: 4,
};

export function MemoAuthorAvatar({
  name,
  isMe,
  userImage,
  size = 'sm',
}: {
  name: string;
  isMe: boolean;
  userImage?: string | null;
  size?: 'sm' | 'md';
}) {
  const [failed, setFailed] = useState(false);
  const initial = Array.from(name.trim())[0] ?? '';
  const dims = size === 'sm' ? 'h-5 w-5 text-[10px]' : 'h-8 w-8 text-xs';
  const tone = isMe
    ? 'border-brand/45 bg-brand-soft text-brand'
    : 'border-line bg-surface-2 text-ink-muted';

  if (userImage && !failed) {
    return (
      /* eslint-disable-next-line @next/next/no-img-element */
      <img
        src={userImage}
        alt=""
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`${dims} shrink-0 rounded-full border border-line object-cover`}
      />
    );
  }
  return (
    <span
      aria-hidden="true"
      className={`${dims} ${tone} inline-flex shrink-0 items-center justify-center rounded-full border font-bold leading-none`}
    >
      {initial || <SketchUser size={size === 'sm' ? 11 : 15} />}
    </span>
  );
}

function resolvePlaceMemos(p: PlaceNode, meName: string): PlaceMemoEntry[] {
  if (Array.isArray(p.props.memos)) return p.props.memos;
  const fallback: PlaceMemoEntry[] = [];
  if (p.props.myMemo?.trim()) {
    fallback.push({
      userId: 'me',
      userName: meName || '나',
      isMe: true,
      memo: p.props.myMemo.trim(),
      updatedAt: null,
    });
  }
  for (const ft of p.props.friendTaggers) {
    if (ft.memo?.trim()) {
      fallback.push({
        userId: ft.userId,
        userName: ft.name,
        isMe: false,
        memo: ft.memo.trim(),
        updatedAt: ft.lastVisitedAt,
      });
    }
  }
  return fallback;
}

function circlePlacesFromGraph(graph: OntologyGraph | null, meName: string): CirclePlace[] {
  if (!graph) return [];
  // MY에는 내가 직접 방문·메모했거나 MY 등록(저장)한 맛집만 표시한다.
  // '공개 맛집에서 골라보기'로 담은 곳(plannedOrigin === 'picked')은 북마크의 '방문예정'에만 등록되고 MY에선 미등록 상태를 유지한다.
  const places = graph.nodes.filter(
    (n): n is PlaceNode =>
      n.kind === 'place' &&
      (n.props.myTagged || (n.props.myPlanned && n.props.plannedOrigin === 'saved')),
  );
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
    highlighted:
      (p.props.tier === 'shared' || p.props.tier === 'hub') && p.props.myVisibility !== 'private',
    tierLabel: p.props.tier === 'hub' ? '공동 허브' : p.props.tier === 'shared' ? '공동 맛집' : null,
    visibility: p.props.myVisibility,
    memos: resolvePlaceMemos(p, meName),
  }));
}

function CollectionPlacesGrid({
  collectionId,
  collectionName,
  viewMode,
  memosByPlaceId,
  userImage,
  onOpenMemos,
}: {
  collectionId: string;
  collectionName: string;
  viewMode: ViewMode;
  memosByPlaceId: Map<string, PlaceMemoEntry[]>;
  userImage?: string | null;
  onOpenMemos: (place: CirclePlace) => void;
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
    areaLabel: formatPlaceRegion(item.place.area, item.place.address),
    highlighted: item.visitCount >= 2,
    tierLabel: item.visitCount >= 2 ? '단골' : null,
    memos: memosByPlaceId.get(item.place.placeId) ?? [],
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

  return (
    <PlaceBubbleGrid
      items={items}
      ariaLabel={`${collectionName} 가게 목록`}
      viewMode={viewMode}
      userImage={userImage}
      onOpenMemos={onOpenMemos}
    />
  );
}

export function shortPlaceTitle(name: string): string {
  const stripped = name.replace(/\s*\([^)]*\)\s*$/, '').trim();
  return stripped || name.trim();
}

function FlipPlaceCard({
  place,
  userImage,
  onOpenMemos,
  mode = 'my',
}: {
  place: CirclePlace;
  userImage?: string | null;
  onOpenMemos: (place: CirclePlace) => void;
  mode?: 'my' | 'friend';
}) {
  const [flipped, setFlipped] = useState(false);
  const displayName = shortPlaceTitle(place.name);
  const branchMatch = place.name.match(/\(([^)]+)\)\s*$/);
  const branch = branchMatch ? branchMatch[1] : null;
  const categoryText =
    place.category.trim() && place.category.trim() !== '기타' ? place.category.trim() : null;
  const subMeta = [place.areaLabel, categoryText, branch].filter(Boolean).join(' · ');
  const latestMemo = place.memos[0] ?? null;
  const effectiveVis: Visibility = place.visibility ?? 'friends';
  const badgeText = place.visibility
    ? VISIBILITY_LABELS[place.visibility]
    : place.tierLabel ?? categoryText;
  const badgeHighlighted = place.visibility
    ? place.visibility !== 'private'
    : Boolean(place.tierLabel);

  const borderTone = place.highlighted
    ? 'border-brand/55 bg-brand-soft/45 shadow-sm hover:border-brand'
    : 'border-line bg-surface shadow-[0_6px_16px_-12px_rgba(23,22,20,0.18)] hover:border-brand/50';

  return (
    <li className="flex min-w-0 [perspective:1000px]">
      <div
        data-testid={`mobile-place-bubble-${place.placeId}`}
        style={{
          transformStyle: 'preserve-3d',
          WebkitTransformStyle: 'preserve-3d',
          transform: flipped ? 'rotateY(180deg)' : 'rotateY(0deg)',
        }}
        className="relative min-h-[164px] w-full min-w-0 transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
      >
        {/* 앞면 (iOS Safari backface-visibility 버그 방지: 명시적 translateZ(1px) + 비활성 시 opacity-0) */}
        <article
          aria-hidden={flipped}
          style={{
            transform: 'rotateY(0deg) translateZ(1px)',
            backfaceVisibility: 'hidden',
            WebkitBackfaceVisibility: 'hidden',
          }}
          className={`group/card relative flex h-full min-h-[164px] w-full min-w-0 flex-col justify-between overflow-visible rounded-[var(--radius-control)] border text-left transition-[opacity,border-color,box-shadow] duration-200 hover:shadow-[0_12px_24px_-12px_rgba(0,0,0,0.45)] focus-within:ring-2 focus-within:ring-brand/50 ${borderTone} ${
            flipped ? 'pointer-events-none opacity-0' : 'opacity-100'
          }`}
        >
          {/* Card Media: 상단 비주얼 스트립 + 카테고리 메달리온 + 뒤집기 버튼(공유 배지) */}
          <div
            onClick={() => setFlipped(true)}
            className={`relative flex h-[54px] w-full cursor-pointer items-center justify-between gap-[var(--spacing-02)] overflow-hidden rounded-t-[calc(var(--radius-control)-1px)] border-b border-line/50 px-[var(--spacing-04)] ${
              place.highlighted
                ? 'bg-gradient-to-br from-brand/20 via-brand-soft/60 to-surface-2/40'
                : 'bg-gradient-to-br from-surface-2/90 via-surface-2/55 to-surface/60'
            }`}
          >
            <span
              aria-hidden="true"
              className="pointer-events-none absolute -bottom-2 -right-2 text-brand opacity-[0.08] transition-transform duration-300 group-hover/card:scale-110"
            >
              <SketchCategoryIcon category={place.category} size={52} strokeWidth={1.2} />
            </span>
            <span
              aria-hidden="true"
              className={`relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-transform duration-200 group-hover/card:scale-105 ${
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
            <button
              type="button"
              tabIndex={flipped ? -1 : 0}
              aria-pressed={flipped}
              aria-label={`${place.name} 카드 뒤집어 등록·공개 정보 보기`}
              title="탭해서 뒷면 보기"
              onClick={(e) => {
                e.stopPropagation();
                setFlipped(true);
              }}
              className={`relative z-10 inline-flex shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-[var(--radius-nested)] border px-1.5 py-1 text-[10px] font-bold leading-none transition active:scale-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand ${
                badgeHighlighted
                  ? 'border-brand/40 bg-brand-soft text-brand hover:border-brand'
                  : 'border-line bg-surface/90 text-ink-muted hover:border-brand/50 hover:text-ink'
              }`}
            >
              {badgeText ? <span>{badgeText}</span> : null}
              <svg
                width="10"
                height="10"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
                <path d="M3 3v5h5" />
              </svg>
            </button>
          </div>

          {/* Card Header & Content: 제목(상세 이동 링크) + 설명(빈 공간 탭 시 뒤집기) */}
          <div
            onClick={() => setFlipped(true)}
            className="flex flex-1 cursor-pointer flex-col justify-center gap-[var(--spacing-01)] px-[var(--spacing-04)] py-[var(--spacing-03)]"
          >
            <h3 className="line-clamp-2 break-keep text-[14px] font-bold leading-[1.3] tracking-[-0.015em] text-ink">
              <Link
                href={`/places/${encodeURIComponent(place.placeId)}`}
                tabIndex={flipped ? -1 : 0}
                aria-label={`${place.name} 상세 보기`}
                title={place.name}
                onClick={(e) => e.stopPropagation()}
                className="inline-block cursor-pointer transition-colors hover:text-brand focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
              >
                {displayName}
              </Link>
            </h3>
            {subMeta ? (
              <p className="truncate text-[11px] font-medium leading-[1.35] text-ink-muted">
                {subMeta}
              </p>
            ) : null}
          </div>

          {/* Card Footer: 아바타 그룹 + 한줄 메모 액션 */}
          <footer className="relative z-10 border-t border-line/60">
            {latestMemo ? (
              <button
                type="button"
                tabIndex={flipped ? -1 : 0}
                onClick={() => onOpenMemos(place)}
                aria-label={`${place.name} 한줄 메모 모두 보기 (${place.memos.map((m) => m.userName).slice(0, 3).join(', ')}${place.memos.length > 3 ? ` 외 ${place.memos.length - 3}명` : ''})`}
                className="flex w-full cursor-pointer items-center gap-[var(--spacing-02)] rounded-b-[calc(var(--radius-control)-1px)] bg-surface-2/35 px-[var(--spacing-04)] py-[var(--spacing-03)] text-left transition hover:bg-surface-2/80 active:bg-surface-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-brand"
              >
                <AvatarGroup
                  items={place.memos.map((entry) => ({
                    id: entry.userId,
                    name: entry.userName,
                    image: entry.userImage ?? (entry.isMe ? userImage : null),
                    highlight: entry.isMe,
                  }))}
                  max={3}
                  size="sm"
                  reverseOrder
                  label="메모 작성자"
                />
                <span className="min-w-0 flex-1 truncate text-[11px] font-medium leading-[1.35] text-ink/90">
                  {latestMemo.memo}
                </span>
              </button>
            ) : (
              <button
                type="button"
                tabIndex={flipped ? -1 : 0}
                onClick={() => onOpenMemos(place)}
                aria-label={`${place.name} 한줄 메모 남기기`}
                className="flex w-full cursor-pointer items-center justify-between gap-[var(--spacing-02)] rounded-b-[calc(var(--radius-control)-1px)] bg-surface-2/25 px-[var(--spacing-04)] py-[var(--spacing-03)] text-left text-[11px] font-medium leading-[1.35] text-ink-muted transition hover:bg-surface-2/70 hover:text-brand active:bg-surface-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-brand"
              >
                <span className="truncate">+ 한줄 메모 남기기</span>
              </button>
            )}
          </footer>
        </article>

        {/* 뒷면: MY 등록 여부 + 공개 범위 + 상세 보기 */}
        <article
          aria-hidden={!flipped}
          onClick={() => setFlipped(false)}
          style={{
            transform: 'rotateY(180deg) translateZ(1px)',
            backfaceVisibility: 'hidden',
            WebkitBackfaceVisibility: 'hidden',
          }}
          className={`absolute inset-0 flex h-full w-full cursor-pointer flex-col justify-between overflow-hidden rounded-[var(--radius-control)] border border-brand/55 bg-surface p-[var(--spacing-04)] text-left shadow-md transition-opacity duration-200 ${
            flipped ? 'opacity-100' : 'pointer-events-none opacity-0'
          }`}
        >
          <div className="flex items-center justify-between gap-2 border-b border-line/60 pb-[var(--spacing-02)]">
            <span className="min-w-0 truncate text-xs font-bold text-ink">{displayName}</span>
            <button
              type="button"
              tabIndex={flipped ? 0 : -1}
              aria-label={`${place.name} 앞면 보기`}
              onClick={(e) => {
                e.stopPropagation();
                setFlipped(false);
              }}
              className="inline-flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-full border border-line bg-surface-2 text-ink-muted transition hover:border-brand/60 hover:text-brand focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand"
            >
              <svg
                width="11"
                height="11"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M21 12a9 9 0 1 1-3-6.7L21 8" />
                <path d="M21 3v5h-5" />
              </svg>
            </button>
          </div>

          <dl className="flex flex-1 flex-col justify-center gap-[var(--spacing-02)] py-[var(--spacing-02)]">
            {mode === 'my' ? (
              <div className="flex items-center justify-between gap-2">
                <dt className="text-[11px] font-semibold text-ink-muted">MY 등록</dt>
                {place.myRegistered === false ? (
                  <dd className="inline-flex items-center rounded-full border border-line bg-surface-2 px-2 py-0.5 text-[10px] font-bold text-ink-muted">
                    MY 미등록
                  </dd>
                ) : (
                  <dd className="inline-flex items-center gap-1 rounded-full bg-brand-soft px-2 py-0.5 text-[10px] font-bold text-brand">
                    <span aria-hidden="true">✓</span>
                    <span>MY 등록됨</span>
                  </dd>
                )}
              </div>
            ) : null}
            <div className="flex flex-col gap-0.5">
              <div className="flex items-center justify-between gap-2">
                <dt className="text-[11px] font-semibold text-ink-muted">공개 범위</dt>
                <dd
                  className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                    effectiveVis === 'private'
                      ? 'border-line bg-surface-2 text-ink-muted'
                      : 'border-brand/40 bg-brand-soft text-brand'
                  }`}
                >
                  {VISIBILITY_LABELS[effectiveVis]}
                </dd>
              </div>
              <p className="text-right text-[10px] font-medium leading-tight text-ink-muted">
                {VISIBILITY_DESCS[effectiveVis]}
              </p>
            </div>
          </dl>

          {mode === 'my' ? (
            <Link
              href={`/places/${encodeURIComponent(place.placeId)}`}
              tabIndex={flipped ? 0 : -1}
              onClick={(e) => e.stopPropagation()}
              className="inline-flex min-h-8 w-full cursor-pointer items-center justify-center rounded-[var(--radius-nested)] border border-brand/45 bg-brand-soft px-3 text-[11px] font-bold text-brand transition hover:bg-brand hover:text-brand-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand"
            >
              상세 · 설정 변경 →
            </Link>
          ) : null}
        </article>
      </div>
    </li>
  );
}

export function PlaceBubbleGrid({
  items,
  ariaLabel,
  viewMode,
  userImage,
  onOpenMemos,
  mode = 'my',
}: {
  items: CirclePlace[];
  ariaLabel: string;
  viewMode: ViewMode;
  userImage?: string | null;
  onOpenMemos: (place: CirclePlace) => void;
  mode?: 'my' | 'friend';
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
                    {place.visibility ? (
                      <span
                        className={`shrink-0 whitespace-nowrap rounded-[var(--radius-nested)] border px-1.5 py-0.5 text-[10px] font-bold leading-none ${
                          place.visibility === 'private'
                            ? 'border-line bg-surface-2/80 text-ink-muted'
                            : 'border-brand/35 bg-brand-soft text-brand'
                        }`}
                      >
                        {VISIBILITY_LABELS[place.visibility]}
                      </span>
                    ) : place.tierLabel ? (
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
      {items.map((place) => (
        <FlipPlaceCard
          key={place.placeId}
          place={place}
          userImage={userImage}
          onOpenMemos={onOpenMemos}
          mode={mode}
        />
      ))}
    </ul>
  );
}

export function MobileHomeView({
  userName = null,
  userHandle = null,
  userBio = null,
  userImage = null,
  initialCollections,
  graph,
  graphStatus,
  graphErrorKind,
  onRetryGraph,
}: {
  userName?: string | null;
  userHandle?: string | null;
  userBio?: string | null;
  userImage?: string | null;
  initialCollections?: CollectionsResult;
  graph: OntologyGraph | null;
  graphStatus: 'loading' | 'error' | 'success';
  graphErrorKind?: ApiFailureKind;
  onRetryGraph: () => void;
}) {
  const { showToast } = useToast();
  const [mountMutation] = useState(() => getMutationVersion());
  const collectionsQuery = useApiQuery<CollectionsResult>('/api/collections', {
    initialData: initialCollections,
    revalidateOnMount: mountMutation > 0,
  });
  const [activeTab, setActiveTab] = useState<string>(ALL_TAB);
  const [creating, setCreating] = useState(false);
  const [createdVersion, setCreatedVersion] = useState(0);
  const [viewMode, setViewMode] = useState<ViewMode>('list');
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [profileName, setProfileName] = useState(userName?.trim() ?? '');
  const [profileBio, setProfileBio] = useState(userBio?.trim() ?? '');
  const [editingProfile, setEditingProfile] = useState(false);
  const [nameDraft, setNameDraft] = useState('');
  const [bioDraft, setBioDraft] = useState('');
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [memoSheetPlace, setMemoSheetPlace] = useState<CirclePlace | null>(null);
  const [sheetMemoDraft, setSheetMemoDraft] = useState('');
  const [sheetMemoSaving, setSheetMemoSaving] = useState(false);
  const [sheetMemoError, setSheetMemoError] = useState<string | null>(null);
  const tabRefs = useRef<Map<string, HTMLButtonElement>>(new Map());

  useEffect(() => {
    setProfileName(userName?.trim() ?? '');
  }, [userName]);

  useEffect(() => {
    setProfileBio(userBio?.trim() ?? '');
  }, [userBio]);

  function openProfileEditor() {
    setNameDraft(profileName);
    setBioDraft(profileBio);
    setProfileError(null);
    setEditingProfile(true);
  }

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    if (profileSaving) return;
    const nextName = nameDraft.trim();
    const nextBio = bioDraft.trim();
    if (!nextName) {
      setProfileError('이름을 입력해 주세요.');
      return;
    }
    setProfileSaving(true);
    setProfileError(null);
    const r = await apiFetch<{ name: string; handle: string; bio: string | null }>('/api/me/profile', {
      method: 'PATCH',
      body: { name: nextName, bio: nextBio },
    });
    setProfileSaving(false);
    if (!r.ok) {
      setProfileError('프로필을 저장하지 못했어요. 잠시 후 다시 시도해 주세요.');
      return;
    }
    setProfileName(r.data.name);
    setProfileBio(r.data.bio ?? '');
    setEditingProfile(false);
    showToast('프로필을 저장했어요');
    markDataMutated();
  }

  function openMemoSheet(place: CirclePlace) {
    const mine = place.memos.find((m) => m.isMe);
    setSheetMemoDraft(mine?.memo ?? '');
    setSheetMemoError(null);
    setMemoSheetPlace(place);
  }

  async function submitSheetMemo(e: React.FormEvent) {
    e.preventDefault();
    if (!memoSheetPlace || sheetMemoSaving) return;
    const trimmed = sheetMemoDraft.trim();
    if (!trimmed) return;
    setSheetMemoSaving(true);
    setSheetMemoError(null);
    const r = await apiFetch<MemoResult>(
      `/api/places/${encodeURIComponent(memoSheetPlace.placeId)}/memo`,
      { method: 'POST', body: { memo: trimmed } },
    );
    setSheetMemoSaving(false);
    if (!r.ok) {
      setSheetMemoError('메모를 저장하지 못했어요. 잠시 후 다시 시도해 주세요.');
      return;
    }
    const savedMemo = r.data.memo ?? trimmed;
    const nowIso = new Date().toISOString();
    setMemoSheetPlace((prev) => {
      if (!prev) return null;
      const others = prev.memos.filter((m) => !m.isMe);
      const nextEntry: PlaceMemoEntry = {
        userId: 'me',
        userName: trimmedName || '나',
        ...(userImage ? { userImage } : {}),
        isMe: true,
        memo: savedMemo,
        updatedAt: nowIso,
      };
      return { ...prev, memos: [nextEntry, ...others] };
    });
    markDataMutated();
    window.dispatchEvent(new CustomEvent('dg:checkin-recorded'));
  }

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
  const trimmedName = profileName.trim();
  const displayHandle = userHandle?.trim() || null;
  const displayBio = profileBio.trim() || '내 진짜 맛집을 모아 두고 친구와 한줄 메모를 나눠요';
  const allPlaces = useMemo(() => circlePlacesFromGraph(graph, trimmedName), [graph, trimmedName]);
  const memosByPlaceId = useMemo(() => {
    const map = new Map<string, PlaceMemoEntry[]>();
    for (const p of allPlaces) {
      if (p.memos.length > 0) map.set(p.placeId, p.memos);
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

  const initial = trimmedName ? Array.from(trimmedName)[0] : '';
  const accountLabel = trimmedName ? `${trimmedName} 계정 · 설정으로 이동` : '계정 · 설정으로 이동';

  const tabItems = useMemo(
    () => [
      { id: ALL_TAB, label: '전체' },
      ...autoCategories.map((cat) => ({ id: `${AUTO_CAT_PREFIX}${cat}`, label: cat })),
      ...collections.map((c) => ({ id: c.collectionId, label: c.name })),
    ],
    [autoCategories, collections],
  );

  function activateTab(id: string, focusTab = false) {
    setActiveTab(id);
    if (focusTab) {
      const btn = tabRefs.current.get(id);
      if (btn) {
        btn.focus();
        btn.scrollIntoView({ behavior: 'smooth', inline: 'nearest', block: 'nearest' });
      }
    }
  }

  function handleTabKeyDown(e: React.KeyboardEvent<HTMLButtonElement>, index: number) {
    if (tabItems.length === 0) return;
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      const next = tabItems[(index + 1) % tabItems.length];
      activateTab(next.id, true);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      const prev = tabItems[(index - 1 + tabItems.length) % tabItems.length];
      activateTab(prev.id, true);
    } else if (e.key === 'Home') {
      e.preventDefault();
      activateTab(tabItems[0].id, true);
    } else if (e.key === 'End') {
      e.preventDefault();
      activateTab(tabItems[tabItems.length - 1].id, true);
    }
  }

  const activeTabDomId = `my-tab-${encodeURIComponent(activeTab)}`;

  return (
    <div
      data-testid="mobile-home-view"
      className="flex h-[calc(100dvh-var(--spacing-11)-env(safe-area-inset-top)-var(--bottom-safe))] min-h-[520px] flex-col gap-[var(--spacing-04)] px-[var(--spacing-05)] pt-[var(--spacing-04)]"
    >
      {/* 상단 프로필 카드 — 커버 · 오버랩 아바타 · 이름/@핸들 · 소개 · 숫자 요약 · 편집 버튼 */}
      <header className="soft-card relative shrink-0 overflow-hidden rounded-[var(--radius-panel)] text-ink">
        {/* 커버 배너 */}
        <div className="relative h-[60px] w-full overflow-hidden bg-gradient-to-br from-brand/25 via-surface-2 to-accent/15">
          <div aria-hidden="true" className="diner-glow pointer-events-none absolute inset-0 opacity-85" />
          <div className="relative flex items-center justify-between gap-[var(--spacing-03)] px-[var(--spacing-04)] pt-[var(--spacing-03)]">
            <p className="flex min-w-0 items-center gap-[var(--spacing-02)] font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-brand">
              <span aria-hidden="true" className="amber-dot inline-block h-2 w-2 shrink-0 rounded-full bg-brand" />
              <span className="truncate">MY · PROFILE</span>
            </p>
            <ThemeToggle compact />
          </div>
        </div>

        {/* 아바타(커버 하단 경계 오버랩) + 소유자 편집 버튼 */}
        <div className="px-[var(--spacing-04)] pb-[var(--spacing-04)]">
          <div className="flex items-end justify-between gap-[var(--spacing-03)]">
            <Link
              href="/me"
              aria-label={accountLabel}
              data-testid="mobile-account-icon"
              className="group relative -mt-8 inline-flex h-[60px] w-[60px] shrink-0 cursor-pointer items-center justify-center rounded-full border-[3px] border-surface bg-surface-2 text-xl font-bold leading-none text-brand shadow-sm transition hover:border-brand/70 active:scale-[0.97] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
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
                className="absolute bottom-0 right-0 h-3.5 w-3.5 rounded-full border-2 border-surface bg-emerald-500"
              />
            </Link>

            <button
              type="button"
              onClick={openProfileEditor}
              aria-label="프로필 편집"
              className="mt-[var(--spacing-02)] inline-flex min-h-8 shrink-0 cursor-pointer items-center justify-center rounded-full border border-line bg-surface-2 px-3.5 text-xs font-bold leading-none text-ink transition hover:border-brand/60 hover:bg-brand-soft hover:text-brand active:scale-[0.97] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
            >
              프로필 편집
            </button>
          </div>

          {/* 이름 · @핸들 · 소개 */}
          <div className="mt-[var(--spacing-02)]">
            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
              <h1 className="text-base font-bold leading-[1.25] tracking-[-0.015em] text-ink">
                {trimmedName || '내 맛집'}
              </h1>
              {displayHandle ? (
                <span className="truncate font-mono text-xs font-medium text-ink-muted">
                  @{displayHandle}
                </span>
              ) : null}
            </div>
            <p className="mt-1 line-clamp-2 text-[12px] font-medium leading-[1.4] text-ink-muted">
              {displayBio}
            </p>
          </div>

          {/* 숫자 요약 (내 맛집 · 카테고리 · 컬렉션) */}
          <dl
            aria-label="내 맛집 요약"
            className="mt-[var(--spacing-03)] flex items-center gap-[var(--spacing-05)] border-t border-line/60 pt-[var(--spacing-03)]"
          >
            <div className="flex items-baseline gap-1.5">
              <dt className="text-[11px] font-medium text-ink-muted">내 맛집</dt>
              <dd className="text-sm font-bold tabular-nums text-ink">{allPlaces.length}</dd>
            </div>
            <div className="flex items-baseline gap-1.5">
              <dt className="text-[11px] font-medium text-ink-muted">카테고리</dt>
              <dd className="text-sm font-bold tabular-nums text-ink">{autoCategories.length}</dd>
            </div>
            <div className="flex items-baseline gap-1.5">
              <dt className="text-[11px] font-medium text-ink-muted">컬렉션</dt>
              <dd className="text-sm font-bold tabular-nums text-ink">{collections.length}</dd>
            </div>
          </dl>
        </div>
      </header>

      {/* Liquid Glass 필 탭 바 (WAI-ARIA 키보드 방향키·Home·End 탐색 지원) */}
      <div className="flex min-h-0 flex-1 flex-col gap-[var(--spacing-03)]">
      <div className="flex shrink-0 items-center gap-[var(--spacing-03)]">
        <div
          role="tablist"
          aria-label="내 카테고리"
          className="flex min-w-0 flex-1 items-center gap-[var(--spacing-03)] overflow-x-auto px-[var(--spacing-01)] py-[var(--spacing-02)] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {tabItems.map((tab, index) => {
            const selected = activeTab === tab.id;
            const domId = `my-tab-${encodeURIComponent(tab.id)}`;
            return (
              <button
                key={tab.id}
                ref={(el) => {
                  if (el) tabRefs.current.set(tab.id, el);
                  else tabRefs.current.delete(tab.id);
                }}
                id={domId}
                type="button"
                role="tab"
                aria-selected={selected}
                aria-controls="my-places-panel"
                tabIndex={selected ? 0 : -1}
                onClick={() => activateTab(tab.id)}
                onKeyDown={(e) => handleTabKeyDown(e, index)}
                className={`relative inline-flex h-[38px] max-w-[144px] shrink-0 cursor-pointer items-center truncate whitespace-nowrap rounded-full px-[var(--spacing-05)] text-sm leading-[1.25] transition active:scale-[0.97] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:cursor-not-allowed disabled:opacity-45 ${
                  selected
                    ? 'glass-pill-active font-bold text-ink'
                    : 'glass-pill font-semibold text-ink-muted hover:text-ink'
                }`}
              >
                {tab.label}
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
        id="my-places-panel"
        role="tabpanel"
        aria-labelledby={activeTabDomId}
        tabIndex={0}
        className="luxury-panel flex min-h-0 flex-1 flex-col overflow-hidden rounded-[var(--radius-panel)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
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
                  공개 맛집에서 골라보기
                </Link>
              </div>
            ) : (
              <PlaceBubbleGrid
                items={visibleCategoryPlaces}
                ariaLabel={activeCategory ? `${activeCategory} 가게 목록` : '전체 가게 목록'}
                viewMode={viewMode}
                userImage={userImage}
                onOpenMemos={(place) => openMemoSheet(place)}
              />
            )
          ) : activeCollection ? (
            <CollectionPlacesGrid
              key={`${activeCollection.collectionId}-${createdVersion}`}
              collectionId={activeCollection.collectionId}
              collectionName={activeCollection.name}
              viewMode={viewMode}
              memosByPlaceId={memosByPlaceId}
              userImage={userImage}
              onOpenMemos={(place) => openMemoSheet(place)}
            />
          ) : (
            <div className="p-[var(--spacing-05)]">
              <Skeleton />
            </div>
          )}
        </div>
      </div>
      </div>

      {editingProfile ? (
        <Dialog
          title="프로필 편집"
          lead={displayHandle ? `@${displayHandle}` : undefined}
          onClose={() => setEditingProfile(false)}
          testId="profile-edit-sheet"
        >
          <form onSubmit={(e) => void saveProfile(e)} className="flex flex-col gap-[var(--spacing-04)]">
            <div className="flex flex-col gap-[var(--spacing-02)]">
              <label htmlFor="my-profile-name" className="text-xs font-bold text-ink">
                이름
              </label>
              <input
                id="my-profile-name"
                type="text"
                maxLength={20}
                value={nameDraft}
                onChange={(e) => setNameDraft(e.target.value)}
                placeholder="표시할 이름 (최대 20자)"
                className="min-h-10 w-full rounded-[var(--radius-control)] border border-line bg-surface-2/50 px-3 text-sm font-medium text-ink placeholder:text-ink-muted/70 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
              />
            </div>

            <div className="flex flex-col gap-[var(--spacing-02)]">
              <div className="flex items-center justify-between">
                <label htmlFor="my-profile-bio" className="text-xs font-bold text-ink">
                  한줄 소개
                </label>
                <span className="font-mono text-[11px] tabular-nums text-ink-muted">
                  {Array.from(bioDraft).length}/100
                </span>
              </div>
              <textarea
                id="my-profile-bio"
                rows={3}
                maxLength={100}
                value={bioDraft}
                onChange={(e) => setBioDraft(e.target.value)}
                placeholder="내 입맛이나 좋아하는 맛집 스타일을 한두 줄로 소개해 보세요"
                className="w-full resize-none rounded-[var(--radius-control)] border border-line bg-surface-2/50 px-3 py-2 text-sm font-medium leading-[1.45] text-ink placeholder:text-ink-muted/70 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
              />
            </div>

            {profileError ? (
              <p role="alert" className="text-xs font-semibold text-accent">
                {profileError}
              </p>
            ) : null}

            <div className="flex items-center gap-[var(--spacing-02)] pt-[var(--spacing-01)]">
              <Button
                type="submit"
                variant="primary"
                className="min-h-10 flex-1 text-xs"
                disabled={profileSaving || !nameDraft.trim()}
              >
                {profileSaving ? '저장 중…' : '저장'}
              </Button>
              <Button
                type="button"
                variant="secondary"
                className="min-h-10 px-5 text-xs"
                onClick={() => setEditingProfile(false)}
              >
                취소
              </Button>
            </div>
          </form>
        </Dialog>
      ) : null}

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

      {memoSheetPlace ? (
        <Dialog
          title={`${shortPlaceTitle(memoSheetPlace.name)} 한 줄 메모`}
          lead={memoSheetPlace.areaLabel ?? undefined}
          onClose={() => setMemoSheetPlace(null)}
          testId="place-memos-sheet"
        >
          <ul aria-label="한 줄 메모 목록" className="divide-y divide-line/60 overflow-hidden rounded-[var(--radius-control)] border border-line bg-surface-2/35">
            {memoSheetPlace.memos.map((entry) => (
              <li
                key={`${entry.userId}-${entry.updatedAt ?? entry.memo}`}
                className="flex items-start gap-[var(--spacing-03)] px-[var(--spacing-04)] py-[var(--spacing-03)]"
              >
                <MemoAuthorAvatar
                  name={entry.userName}
                  isMe={entry.isMe}
                  userImage={entry.userImage ?? (entry.isMe ? userImage : null)}
                  size="md"
                />
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <div className="flex items-center gap-[var(--spacing-02)]">
                    <span className="truncate text-xs font-bold text-ink">{entry.userName}</span>
                    {entry.isMe ? (
                      <span className="rounded-full bg-brand-soft px-1.5 py-0.5 text-[10px] font-bold leading-none text-brand">
                        나
                      </span>
                    ) : null}
                    {entry.updatedAt ? (
                      <span className="ml-auto shrink-0 text-[11px] font-medium text-ink-muted tabular-nums">
                        {formatMonthDayKst(entry.updatedAt)}
                      </span>
                    ) : null}
                  </div>
                  <p className="break-keep text-sm font-medium leading-[1.45] text-ink">
                    {entry.memo}
                  </p>
                </div>
              </li>
            ))}
          </ul>
          <form onSubmit={(e) => void submitSheetMemo(e)} className="mt-[var(--spacing-04)] flex flex-col gap-[var(--spacing-02)]">
            <div className="flex items-center gap-[var(--spacing-02)]">
              <input
                type="text"
                maxLength={40}
                value={sheetMemoDraft}
                onChange={(e) => setSheetMemoDraft(e.target.value)}
                aria-label="내 한 줄 메모 입력"
                placeholder="내 한 줄 메모 추가 (최대 40자)"
                className="min-h-10 min-w-0 flex-1 rounded-[var(--radius-control)] border border-line bg-surface-2/50 px-3 text-xs font-medium text-ink placeholder:text-ink-muted/70 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
              />
              <Button
                type="submit"
                variant="primary"
                className="min-h-10 shrink-0 px-4 text-xs"
                disabled={sheetMemoSaving || !sheetMemoDraft.trim()}
              >
                {sheetMemoSaving ? '저장 중…' : memoSheetPlace.memos.some((m) => m.isMe) ? '수정' : '추가'}
              </Button>
            </div>
            {sheetMemoError ? <p className="text-xs text-accent">{sheetMemoError}</p> : null}
          </form>
          <div className="mt-[var(--spacing-03)] flex items-center gap-[var(--spacing-02)]">
            <LinkButton
              href={`/places/${encodeURIComponent(memoSheetPlace.placeId)}`}
              variant="secondary"
              className="min-h-10 flex-1 text-xs"
            >
              장소 상세 보기
            </LinkButton>
            <Button
              type="button"
              variant="secondary"
              className="min-h-10 px-5 text-xs"
              onClick={() => setMemoSheetPlace(null)}
            >
              닫기
            </Button>
          </div>
        </Dialog>
      ) : null}
    </div>
  );
}
