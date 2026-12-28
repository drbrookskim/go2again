'use client';
// 온톨로지 기반 맛집 관계 네트워크 뷰 (개체 · 범주 · 속성 · 관계)
// - 통합 2종(흐름 × 반응기, 아틀라스 × 중력우주) 전환 지원
// - 공간·길찾기는 네이버·카카오·구글 외부 지도 딥링크에 위임한다.
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import {
  PLACE_TIER_LABELS,
  RELATION_LABELS,
  type OntologyEdge,
  type OntologyEntityKind,
  type OntologyGraph,
  type OntologyNode,
  type PlaceNode,
  type PlaceTier,
} from '@/domain/ontology';
import { buildExternalMapUrl, EXTERNAL_MAP_LABELS, EXTERNAL_MAP_TARGETS } from '@/lib/deeplink';
import { SketchMapGoogle, SketchMapKakao, SketchMapNaver, SketchPin } from '@/components/ui/SketchIcons';

const MAP_SKETCH_ICONS = {
  naver: SketchMapNaver,
  kakao: SketchMapKakao,
  google: SketchMapGoogle,
} as const;
import { FlowChemistryGraph } from './graphs/FlowChemistryGraph';
import { SemanticGravityAtlas } from './graphs/SemanticGravityAtlas';

type NetworkLens = 'all' | 'shared' | 'solo' | 'planned' | 'next';
type GraphStyle = 'fusion_bi' | 'fusion_dh';

const ENTITY_LABELS: Record<OntologyEntityKind, string> = {
  person: '개체 · 사람',
  place: '개체 · 맛집',
  area: '개체 · 동네',
  category: '범주 · 음식',
};

const TIER_BADGE: Record<PlaceTier, string> = {
  hub: 'border-accent/50 bg-accent/15 text-accent',
  shared: 'border-brand/50 bg-brand-soft text-brand',
  solo: 'border-brand/40 bg-brand-soft text-brand',
  friend: 'border-accent/40 bg-accent/10 text-accent',
  planned: 'border-line bg-surface-2 text-ink-muted',
};

const STYLE_TABS: Array<{ key: GraphStyle; label: string }> = [
  { key: 'fusion_bi', label: 'Flow Reaction' },
  { key: 'fusion_dh', label: 'Atlas' },
];

export function OntologyNetworkView({
  graph,
  onTagVisit,
  taggingPlaceId,
  onDeletePlace,
}: {
  graph: OntologyGraph;
  onTagVisit: (placeId: string, placeName: string) => void;
  taggingPlaceId: string | null;
  onDeletePlace: (placeId: string, placeName: string) => void;
}) {
  const [lens, setLens] = useState<NetworkLens>('all');
  const [style, setStyle] = useState<GraphStyle>('fusion_bi');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [inspectorOpen, setInspectorOpen] = useState(false);

  const nodeById = useMemo(() => new Map(graph.nodes.map((n) => [n.id, n])), [graph.nodes]);

  useEffect(() => {
    if (selectedId && nodeById.has(selectedId)) return;
    const firstShared = graph.nodes.find((n) => n.kind === 'place' && (n.props.tier === 'hub' || n.props.tier === 'shared'));
    const firstPlace = graph.nodes.find((n) => n.kind === 'place');
    setSelectedId(firstShared?.id ?? firstPlace?.id ?? graph.meId);
  }, [graph.nodes, nodeById, selectedId, graph.meId]);

  useEffect(() => {
    if (!inspectorOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setInspectorOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [inspectorOpen]);

  function handleSelectNode(id: string) {
    setSelectedId(id);
    setInspectorOpen(true);
  }

  const selectedNode = selectedId ? nodeById.get(selectedId) ?? null : null;
  const selectedRelations = useMemo(() => {
    if (!selectedNode) return [] as Array<{ edge: OntologyEdge; other: OntologyNode }>;
    const out: Array<{ edge: OntologyEdge; other: OntologyNode }> = [];
    for (const e of graph.edges) {
      if (e.source === selectedNode.id) {
        const o = nodeById.get(e.target);
        if (o) out.push({ edge: e, other: o });
      } else if (e.target === selectedNode.id) {
        const o = nodeById.get(e.source);
        if (o) out.push({ edge: e, other: o });
      }
    }
    out.sort((a, b) => (b.edge.props?.visitCount ?? 0) - (a.edge.props?.visitCount ?? 0) || b.edge.weight - a.edge.weight);
    return out;
  }, [selectedNode, graph.edges, nodeById]);

  const lensItems: Array<{ key: NetworkLens; label: string; count: number }> = [
    { key: 'all', label: '전체 관계망', count: graph.summary.totalPlaces },
    { key: 'shared', label: '공동 맛집', count: graph.summary.sharedCount },
    { key: 'solo', label: '나만의 맛집', count: graph.summary.soloCount },
    { key: 'next', label: '다음 가볼 곳', count: graph.summary.friendOnlyCount },
    { key: 'planned', label: '방문예정', count: graph.summary.plannedCount },
  ];

  return (
    <div className="flex flex-col gap-4" data-testid="ontology-network-view">
      {/* 상단: Apple HIG Segmented Control + 가벼운 표면 톤 관점 필터 */}
      <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between lg:gap-4">
        <div
          role="tablist"
          aria-label="지식그래프 시각화 방식"
          className="relative grid w-full grid-cols-2 rounded-full bg-surface-2 p-1 lg:w-72 lg:shrink-0"
        >
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-1 start-1 w-[calc(50%-0.25rem)] rounded-full bg-surface shadow-sm transition-transform duration-200 ease-out motion-reduce:transition-none"
            style={{ transform: style === 'fusion_dh' ? 'translateX(100%)' : 'translateX(0%)' }}
          />
          {STYLE_TABS.map((tab) => {
            const on = style === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={on}
                onClick={() => setStyle(tab.key)}
                className={`relative z-10 inline-flex min-h-11 items-center justify-center whitespace-nowrap rounded-full px-4 text-xs transition-colors duration-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand lg:min-h-9 lg:text-sm ${
                  on ? 'font-semibold text-ink' : 'font-medium text-ink-muted hover:text-ink'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div
          role="group"
          aria-label="관계 네트워크 관점"
          className="no-scrollbar flex gap-2 overflow-x-auto pb-0.5 lg:flex-wrap lg:overflow-visible lg:pb-0"
        >
          {lensItems.map((item) => {
            const on = lens === item.key;
            return (
              <button
                key={item.key}
                type="button"
                aria-pressed={on}
                onClick={() => setLens(item.key)}
                className={`inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-xs font-bold transition lg:min-h-9 ${
                  on
                    ? 'bg-brand-soft text-brand'
                    : 'bg-surface text-ink-muted hover:bg-surface-2 hover:text-ink'
                }`}
              >
                <span>{item.label}</span>
                <span className="text-[11px] tabular-nums opacity-80">{item.count}</span>
              </button>
            );
          })}
          <button
            type="button"
            aria-expanded={inspectorOpen}
            onClick={() => setInspectorOpen((v) => !v)}
            className={`inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-xs font-bold transition lg:min-h-9 ${
              inspectorOpen
                ? 'bg-accent text-accent-ink'
                : 'bg-surface-2 text-ink hover:bg-brand-soft hover:text-brand'
            }`}
          >
            {inspectorOpen ? '상세 닫기 ✕' : '상세 정보'}
          </button>
        </div>
      </div>

      {/* A안 Full-Canvas: 평소엔 그래프가 전체 폭(100%) 사용, 노드 선택 시 오버레이 드로어/바텀시트 오픈 */}
      <div className="relative">
        {style === 'fusion_bi' ? (
          <FlowChemistryGraph
            graph={graph}
            lens={lens}
            selectedId={selectedId}
            onSelect={handleSelectNode}
            onBackgroundClick={() => setInspectorOpen(false)}
            onPromotePlace={onTagVisit}
          />
        ) : (
          <SemanticGravityAtlas
            graph={graph}
            lens={lens}
            selectedId={selectedId}
            onSelect={handleSelectNode}
            onBackgroundClick={() => setInspectorOpen(false)}
            onPromotePlace={onTagVisit}
          />
        )}

        {inspectorOpen ? (
          <>
            <div
              aria-hidden="true"
              onClick={() => setInspectorOpen(false)}
              className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[1px] lg:hidden"
            />
            <aside
              aria-label="선택된 노드 상세"
              className="shadow-float max-lg:fixed max-lg:inset-x-0 max-lg:bottom-0 max-lg:z-50 max-lg:max-h-[78dvh] max-lg:overflow-y-auto max-lg:rounded-b-none max-lg:pb-[max(1.25rem,env(safe-area-inset-bottom))] lg:fixed lg:end-6 lg:top-1/2 lg:z-40 lg:max-h-[calc(100dvh-48px)] lg:w-[372px] lg:-translate-y-1/2 lg:overflow-y-auto flex flex-col gap-3 rounded-3xl bg-surface/95 p-4 ring-1 ring-line/60 backdrop-blur-md lg:p-5"
            >
              <div aria-hidden="true" className="mx-auto -mt-1 h-1 w-10 shrink-0 rounded-full bg-line lg:hidden" />
              <div className="flex items-center justify-between gap-2 border-b border-line/50 pb-2.5">
                <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-brand">
                  Inspector
                </span>
                <button
                  type="button"
                  onClick={() => setInspectorOpen(false)}
                  className="inline-flex min-h-9 items-center rounded-full bg-surface-2 px-3.5 text-xs font-bold text-ink-muted transition hover:text-ink lg:min-h-8 lg:px-3 lg:text-[11px]"
                >
                  닫기 ✕
                </button>
              </div>
            {selectedNode ? (
              <>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-mono text-[11px] font-bold uppercase tracking-[0.12em] text-brand">
                      {ENTITY_LABELS[selectedNode.kind]}
                    </p>
                    <h3 className="mt-0.5 truncate text-lg font-bold text-ink">{selectedNode.label}</h3>
                  </div>
                  {selectedNode.kind === 'place' ? (
                    <span className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${TIER_BADGE[selectedNode.props.tier]}`}>
                      {PLACE_TIER_LABELS[selectedNode.props.tier]}
                    </span>
                  ) : null}
                </div>

                {selectedNode.kind === 'place' ? (
                  <PlaceInspector
                    node={selectedNode}
                    tagging={taggingPlaceId === selectedNode.props.placeId}
                    onTagVisit={onTagVisit}
                    onDeletePlace={onDeletePlace}
                  />
                ) : null}

                {selectedNode.kind === 'person' ? (
                  <div className="flex flex-col gap-2 rounded-2xl bg-surface-2/70 p-4 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-ink-muted">태깅한 맛집</span>
                      <span className="font-bold text-ink">{selectedNode.props.taggedPlaceCount}곳</span>
                    </div>
                    {!selectedNode.props.isMe ? (
                      <>
                        <div className="flex items-center justify-between">
                          <span className="text-ink-muted">나와 겹치는 공동 맛집</span>
                          <span className="font-bold text-brand">{selectedNode.props.sharedWithMeCount}곳</span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-ink-muted">입맛 궁합</span>
                          <span className="font-bold text-accent">{Math.round(selectedNode.props.tasteAffinity * 100)}%</span>
                        </div>
                      </>
                    ) : (
                      <div className="flex items-center justify-between">
                        <span className="text-ink-muted">연결된 지인</span>
                        <span className="font-bold text-ink">{graph.summary.friendCount}명</span>
                      </div>
                    )}
                  </div>
                ) : null}

                {selectedNode.kind === 'area' ? (
                  <p className="rounded-2xl bg-surface-2/70 p-4 text-xs text-ink-muted">
                    <strong className="text-ink">{selectedNode.props.fullLabel}</strong> 생활권에 연결된 맛집이{' '}
                    <strong className="text-brand">{selectedNode.props.placeCount}곳</strong> 있어요.
                  </p>
                ) : null}

                {selectedNode.kind === 'category' ? (
                  <p className="rounded-2xl bg-surface-2/70 p-4 text-xs text-ink-muted">
                    <strong className="text-ink">{selectedNode.props.category}</strong> 범주에 연결된 맛집이{' '}
                    <strong className="text-brand">{selectedNode.props.placeCount}곳</strong> 있어요.
                  </p>
                ) : null}

                <div className="flex flex-col gap-2 border-t border-line/60 pt-4">
                  <p className="text-[11px] font-bold text-ink-muted">
                    연결된 관계 ({selectedRelations.length}
                    {selectedRelations.length > 24 ? ' · 상위 24개 표시' : ''})
                  </p>
                  <ul className="flex max-h-[240px] flex-col divide-y divide-line/50 overflow-y-auto rounded-2xl bg-surface-2/40">
                    {selectedRelations.slice(0, 24).map(({ edge, other }) => (
                      <li key={`${edge.id}-${other.id}`}>
                        <button
                          type="button"
                          onClick={() => setSelectedId(other.id)}
                          className="flex min-h-11 w-full items-center justify-between gap-2 px-3 py-2 text-start text-xs transition hover:bg-surface-2"
                        >
                          <span className="min-w-0 truncate font-semibold text-ink">{other.label}</span>
                          <span className="shrink-0 rounded-full bg-surface px-2 py-0.5 text-[11px] font-semibold tabular-nums text-ink-muted">
                            {RELATION_LABELS[edge.relation]}
                            {edge.props?.visitCount ? ` · ${edge.props.visitCount}회` : ''}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              </>
            ) : (
              <p className="text-sm text-ink-muted">노드를 눌러 관계와 속성을 확인해 보세요.</p>
            )}
          </aside>
          </>
        ) : null}
      </div>
    </div>
  );
}

function PlaceInspector({
  node,
  compact = false,
  tagging,
  onTagVisit,
  onDeletePlace,
}: {
  node: PlaceNode;
  compact?: boolean;
  tagging: boolean;
  onTagVisit: (placeId: string, placeName: string) => void;
  onDeletePlace: (placeId: string, placeName: string) => void;
}) {
  const p = node.props;
  return (
    <div className="flex flex-col gap-2.5">
      {!compact ? (
        <div className="flex flex-col gap-2 rounded-2xl bg-surface-2/70 p-4 text-xs">
          <div className="flex items-center justify-between">
            <span className="text-ink-muted">동네 · 범주</span>
            <span className="font-semibold text-ink">
              {p.areaLabel} · {p.category}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-ink-muted">내 기록</span>
            <span className="font-bold text-brand">
              {p.myTagged
                ? p.myVerified
                  ? `태깅 완료 · ${p.myVisitCount}회`
                  : '태깅 완료 · 수동 입력'
                : p.myPlanned
                  ? `방문예정 (${p.plannedOrigin === 'saved' ? '저장함' : '담음'})`
                  : '아직 방문 전'}
            </span>
          </div>
          {p.friendTaggers.length > 0 ? (
            <div className="flex flex-col gap-1 border-t border-line/40 pt-1.5">
              <span className="shrink-0 whitespace-nowrap text-ink-muted">함께 태깅한 지인</span>
              <span className="truncate font-bold text-accent">
                {p.friendTaggers.map((f) => `${f.name}(${f.visitCount}회)`).join(', ')}
              </span>
            </div>
          ) : null}
          {p.myMemo ? <p className="mt-1 rounded-xl bg-surface px-3 py-2 text-ink">“{p.myMemo}”</p> : null}
        </div>
      ) : null}

      <div className="flex flex-col gap-2">
        {!compact ? (
          <p className="inline-flex items-center gap-1.5 text-[11px] font-bold text-ink-muted">
            <SketchPin size={12} /> 외부 지도로 위치·길찾기
          </p>
        ) : null}
        <div className="grid grid-cols-3 gap-2">
          {EXTERNAL_MAP_TARGETS.map((target) => {
            const MapIcon = MAP_SKETCH_ICONS[target];
            return (
              <a
                key={target}
                href={buildExternalMapUrl(target, {
                  name: node.label,
                  area: p.area,
                  lat: p.lat,
                  lng: p.lng,
                  address: p.address,
                })}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-10 items-center justify-center gap-1 rounded-full bg-surface-2 px-2 text-[11px] font-bold text-ink transition hover:bg-brand-soft hover:text-brand lg:min-h-9"
              >
                <MapIcon size={13} />
                <span>{EXTERNAL_MAP_LABELS[target].replace(' 지도', '')}</span>
              </a>
            );
          })}
        </div>
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={tagging}
          onClick={() => onTagVisit(p.placeId, node.label)}
          className="inline-flex min-h-11 flex-1 items-center justify-center rounded-full bg-brand px-4 text-xs font-bold text-brand-ink transition hover:bg-brand-strong disabled:opacity-50 lg:min-h-10"
        >
          {tagging ? '태깅 중…' : p.myTagged ? '또 갔어요 (+1 태깅)' : '맛있음 태깅'}
        </button>
        <Link
          href={`/places/${encodeURIComponent(p.placeId)}`}
          className="inline-flex min-h-11 items-center justify-center rounded-full bg-surface-2 px-4 text-xs font-semibold text-ink transition hover:bg-brand-soft hover:text-brand lg:min-h-10"
        >
          상세
        </Link>
        {p.myTagged || p.myPlanned ? (
          <button
            type="button"
            aria-label={`${node.label} 삭제`}
            onClick={() => onDeletePlace(p.placeId, node.label)}
            className="inline-flex min-h-11 items-center justify-center rounded-full bg-surface-2 px-3 text-xs font-semibold text-ink-muted transition hover:text-accent lg:min-h-10"
          >
            삭제
          </button>
        ) : null}
      </div>
    </div>
  );
}
