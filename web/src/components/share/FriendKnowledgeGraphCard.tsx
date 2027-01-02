'use client';
// 친구들과의 맛집 지도(/me/visibility) — 1안 모바일 최적화 Atlas 지식그래프 카드
// - GET /api/network 기반 나 · 친구 · 공동 맛집 관계망을 60fps 중력 우주/성단 뷰로 표시
// - 관점 필터(전체 · 공동 맛집 · 나만의 맛집)는 SpringTabPill 적용
// - 노드 탭 시 하단 요약 바에서 맛집 상세(/places/[id]) 또는 친구 지도(/friends/[id])로 바로 이동
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { PLACE_TIER_LABELS, type OntologyGraph, type PlaceNode, type PersonNode } from '@/domain/ontology';
import { ErrorState } from '@/components/states/ErrorState';
import { Skeleton } from '@/components/states/Skeleton';
import { SpringTabPill } from '@/components/ui/SpringTabPill';
import { useApiQuery } from '@/lib/use-api-query';

const SemanticGravityAtlas = dynamic(
  () => import('@/components/home/graphs/SemanticGravityAtlas').then((m) => m.SemanticGravityAtlas),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-[340px] items-center justify-center rounded-[var(--radius-nested)] border border-line bg-canvas/50 text-xs font-semibold text-ink-muted">
        지식그래프를 불러오는 중…
      </div>
    ),
  },
);

type AtlasLens = 'all' | 'shared' | 'solo';

const LENS_OPTIONS: ReadonlyArray<{ value: AtlasLens; label: string }> = [
  { value: 'all', label: '전체' },
  { value: 'shared', label: '공동 맛집' },
  { value: 'solo', label: '나만의 맛집' },
];

export function FriendKnowledgeGraphCard() {
  const network = useApiQuery<OntologyGraph>('/api/network');
  const [lens, setLens] = useState<AtlasLens>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    if (!expanded) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setExpanded(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [expanded]);

  const selectedNode = useMemo(() => {
    if (network.status !== 'success' || !selectedId) return null;
    return network.data.nodes.find((n) => n.id === selectedId) ?? null;
  }, [network, selectedId]);

  const selectedPlace: PlaceNode | null = selectedNode?.kind === 'place' ? selectedNode : null;
  const selectedPerson: PersonNode | null =
    selectedNode?.kind === 'person' && !selectedNode.props.isMe ? selectedNode : null;

  if (network.status === 'loading') {
    return (
      <div className="soft-card flex flex-col gap-[var(--spacing-03)] rounded-[var(--radius-panel)] p-[var(--spacing-05)]">
        <p className="font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-brand">
          KNOWLEDGE GRAPH
        </p>
        <Skeleton />
      </div>
    );
  }

  if (network.status === 'error') {
    return (
      <div className="soft-card rounded-[var(--radius-panel)] p-[var(--spacing-05)]">
        <ErrorState kind={network.kind} onRetry={network.retry} />
      </div>
    );
  }

  const graph = network.data;
  const hasPlaces = graph.summary.totalPlaces > 0;

  const content = (
    <div
      className={
        expanded
          ? 'fixed inset-0 z-50 flex flex-col gap-[var(--spacing-03)] bg-canvas p-[var(--spacing-04)] pt-[max(var(--spacing-04),env(safe-area-inset-top))] pb-[max(var(--spacing-04),env(safe-area-inset-bottom))]'
          : 'soft-card flex flex-col gap-[var(--spacing-03)] rounded-[var(--radius-panel)] p-[var(--spacing-05)]'
      }
      data-testid="friend-knowledge-graph-card"
    >
      {/* 헤더 + 전체화면 확장/닫기 */}
      <div className="flex items-start justify-between gap-[var(--spacing-03)]">
        <div className="min-w-0">
          <p className="font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-brand">
            KNOWLEDGE GRAPH
          </p>
          <h2 className="mt-0.5 text-[15px] font-bold tracking-tight text-ink">
            친구들과의 맛집 관계망
          </h2>
          <p className="mt-0.5 text-[12px] font-medium text-ink-muted">
            노드를 탭하면 해당 맛집 상세나 친구 지도로 바로 이동해요.
          </p>
        </div>
        {hasPlaces ? (
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            aria-label={expanded ? '지식그래프 전체화면 닫기' : '지식그래프 크게 보기'}
            className="inline-flex min-h-8 shrink-0 items-center gap-1 rounded-[var(--radius-control)] border border-line bg-surface-2/80 px-2.5 py-1 text-[11px] font-bold text-ink transition hover:border-brand/50 hover:text-brand focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand"
          >
            {expanded ? '닫기 ✕' : '크게 보기 ⤢'}
          </button>
        ) : null}
      </div>

      {/* 관점 필터 (SpringTabPill) */}
      {hasPlaces ? (
        <SpringTabPill
          options={LENS_OPTIONS}
          value={lens}
          onChange={setLens}
          ariaLabel="지식그래프 관점 선택"
          fullWidth
          size="sm"
        />
      ) : null}

      {/* Atlas 캔버스 또는 빈 상태 */}
      {hasPlaces ? (
        <div className={expanded ? 'min-h-0 flex-1' : ''}>
          <SemanticGravityAtlas
            graph={graph}
            lens={lens}
            selectedId={selectedId}
            onSelect={(id) => setSelectedId(id)}
            onBackgroundClick={() => setSelectedId(null)}
            onPromotePlace={() => {}}
            containerClassName={
              expanded
                ? 'h-full w-full rounded-[var(--radius-nested)] border border-line/70'
                : 'h-[340px] w-full rounded-[var(--radius-nested)] border border-line/70'
            }
          />
        </div>
      ) : (
        <div className="flex flex-col items-center justify-center gap-2 rounded-[var(--radius-nested)] border border-dashed border-line bg-surface-2/35 px-4 py-8 text-center">
          <p className="text-sm font-bold text-ink">아직 연결된 맛집이 없어요</p>
          <p className="text-xs font-medium leading-[1.5] text-ink-muted">
            맛집을 등록하거나 맞팔 친구를 맺으면 관계망이 자동으로 그려져요.
          </p>
        </div>
      )}

      {/* 선택된 노드 바로가기 바 */}
      {selectedPlace ? (
        <div className="flex items-center justify-between gap-[var(--spacing-03)] rounded-[var(--radius-control)] border border-brand/35 bg-brand-soft/45 px-3 py-2.5">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="truncate text-[13px] font-bold text-ink">{selectedPlace.label}</span>
              <span className="shrink-0 rounded-full border border-brand/40 bg-surface px-2 py-0.5 text-[10px] font-bold text-brand">
                {PLACE_TIER_LABELS[selectedPlace.props.tier]}
              </span>
            </div>
            <p className="mt-0.5 truncate text-[11px] font-medium text-ink-muted">
              {selectedPlace.props.category}
              {selectedPlace.props.myVisitCount > 0 ? ` · 내 방문 ${selectedPlace.props.myVisitCount}회` : ''}
            </p>
          </div>
          <Link
            href={`/places/${selectedPlace.props.placeId}`}
            onClick={() => setExpanded(false)}
            className="inline-flex min-h-8 shrink-0 items-center rounded-[var(--radius-control)] bg-brand px-3 text-[12px] font-bold text-brand-ink transition hover:brightness-95"
          >
            상세 보기 →
          </Link>
        </div>
      ) : selectedPerson ? (
        <div className="flex items-center justify-between gap-[var(--spacing-03)] rounded-[var(--radius-control)] border border-accent/35 bg-accent/10 px-3 py-2.5">
          <div className="min-w-0">
            <p className="truncate text-[13px] font-bold text-ink">{selectedPerson.label}</p>
            <p className="mt-0.5 truncate text-[11px] font-medium text-ink-muted">
              {selectedPerson.props.circle ?? '맞팔 친구'} · 입맛 궁합 {Math.round(selectedPerson.props.tasteAffinity * 100)}%
            </p>
          </div>
          <Link
            href={`/friends/${selectedPerson.props.userId}`}
            onClick={() => setExpanded(false)}
            className="inline-flex min-h-8 shrink-0 items-center rounded-[var(--radius-control)] bg-accent px-3 text-[12px] font-bold text-accent-ink transition hover:brightness-95"
          >
            친구 맛집 →
          </Link>
        </div>
      ) : null}
    </div>
  );

  return content;
}
