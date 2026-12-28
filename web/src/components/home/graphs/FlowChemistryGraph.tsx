'use client';
// Flow Reaction View (대규모 대응 진화형: Query-First + Top-K 국소 서브그래프)
// - 지인 수백 명: '관계 서클 + 입맛 궁합 TOP 5 + 지인 검색'으로 압축 선택
// - 맛집 수백 곳: 상단 반응기 + 키워드 검색으로 조건을 좁힌 뒤,
//   시너지 상위 K곳(기본 TOP 10) + 핵심 관련 지인 6명만 3단 베지어 리본으로 렌더링해
//   데이터 규모와 무관하게 화면 복잡도를 O(1)로 유지한다.
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  PLACE_TIER_LABELS,
  type AreaNode,
  type CategoryNode,
  type OntologyGraph,
  type OntologyNode,
  type PersonNode,
  type PlaceTier,
} from '@/domain/ontology';
import { queryTopKSubgraph } from '@/domain/ontology-query';
import { buildExternalMapUrl, EXTERNAL_MAP_LABELS, EXTERNAL_MAP_TARGETS } from '@/lib/deeplink';
import { SketchMapGoogle, SketchMapKakao, SketchMapNaver } from '@/components/ui/SketchIcons';
import { GraphViewportBar } from './GraphViewportBar';

const MAP_SKETCH_ICONS = {
  naver: SketchMapNaver,
  kakao: SketchMapKakao,
  google: SketchMapGoogle,
} as const;

const W = 1020;

function makeSymbol(name: string): string {
  const clean = name.replace(/^(수원역|행궁|인계|망포|영통|수원|매탄|권선)\s+/, '').trim();
  return clean.slice(0, 2) || name.slice(0, 2);
}

function tierDotColor(t: PlaceTier): string {
  if (t === 'hub') return 'var(--accent)';
  if (t === 'shared' || t === 'solo') return 'var(--brand)';
  if (t === 'friend') return 'var(--accent)';
  return 'var(--fg-muted)';
}

export function FlowChemistryGraph({
  graph,
  lens = 'all',
  selectedId,
  onSelect,
  onBackgroundClick,
  onPromotePlace,
}: {
  graph: OntologyGraph;
  lens?: 'all' | 'shared' | 'solo' | 'planned' | 'next';
  selectedId: string | null;
  onSelect: (id: string) => void;
  onBackgroundClick?: () => void;
  onPromotePlace: (placeId: string, placeName: string) => void;
}) {
  const [searchText, setSearchText] = useState('');
  const [friendSearch, setFriendSearch] = useState('');
  const [circleFilter, setCircleFilter] = useState<string | null>(null);
  const [withFriendId, setWithFriendId] = useState<string | null>(null);
  const [inArea, setInArea] = useState<string | null>(null);
  const [forOccasion, setForOccasion] = useState<string | null>(null);
  const PAGE_SIZE = 10;
  const [page, setPage] = useState(0);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [sortMode, setSortMode] = useState<'flow' | 'synergy'>('flow');
  const [contextAxis, setContextAxis] = useState<'area' | 'category' | 'occasion'>('area');

  // 3단 흐름 뷰포트 공통 컨트롤 (전체보기 · 줌 · 패닝 · 전체화면 · 표시 설정)
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showDisplaySettings, setShowDisplaySettings] = useState(false);
  const [edgeScale, setEdgeScale] = useState(1);
  const [rowGapScale, setRowGapScale] = useState(1);
  const flowStageRef = useRef<HTMLDivElement | null>(null);
  const panDragRef = useRef<{ active: boolean; sx: number; sy: number; ox: number; oy: number }>({
    active: false,
    sx: 0,
    sy: 0,
    ox: 0,
    oy: 0,
  });

  useEffect(() => {
    const el = flowStageRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey && !isFullscreen) return;
      e.preventDefault();
      setZoom((z) => Math.max(0.5, Math.min(2.4, Math.round((z + (e.deltaY < 0 ? 0.12 : -0.12)) * 100) / 100)));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [isFullscreen]);

  useEffect(() => {
    if (!isFullscreen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsFullscreen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isFullscreen]);

  const clampZoom = (z: number) => Math.max(0.35, Math.min(2.4, Math.round(z * 100) / 100));
  const fitFlowView = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  const allFriends = useMemo(
    () =>
      graph.nodes
        .filter((n): n is PersonNode => n.kind === 'person' && !n.props.isMe)
        .sort((a, b) => b.props.tasteAffinity - a.props.tasteAffinity || b.props.sharedWithMeCount - a.props.sharedWithMeCount),
    [graph.nodes],
  );

  const allCircles = useMemo(() => {
    const counts = new Map<string, number>();
    for (const f of allFriends) {
      const c = f.props.circle ?? '지인';
      counts.set(c, (counts.get(c) ?? 0) + 1);
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1]);
  }, [allFriends]);

  // 친구 검색 또는 입맛 궁합 TOP 5만 노출 (친구 200명이어도 칩 폭발 방지)
  const friendCandidates = useMemo(() => {
    const q = friendSearch.trim().toLowerCase();
    const base = circleFilter ? allFriends.filter((f) => f.props.circle === circleFilter) : allFriends;
    if (q) return base.filter((f) => f.label.toLowerCase().includes(q)).slice(0, 8);
    const top = base.slice(0, 5);
    if (withFriendId && !top.some((f) => f.props.userId === withFriendId)) {
      const chosen = allFriends.find((f) => f.props.userId === withFriendId);
      if (chosen) return [chosen, ...top.slice(0, 4)];
    }
    return top;
  }, [allFriends, circleFilter, friendSearch, withFriendId]);

  const { allAreas, allOccasions } = useMemo(() => {
    const areaMap = new Map<string, { label: string; count: number }>();
    const occMap = new Map<string, number>();
    for (const n of graph.nodes) {
      if (n.kind !== 'place') continue;
      const prev = areaMap.get(n.props.area) ?? { label: n.props.areaLabel.replace(/^수원\s+/, ''), count: 0 };
      prev.count += 1;
      areaMap.set(n.props.area, prev);
      for (const o of n.props.occasions) occMap.set(o, (occMap.get(o) ?? 0) + 1);
    }
    return {
      allAreas: [...areaMap.entries()].sort((a, b) => b[1].count - a[1].count),
      allOccasions: [...occMap.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8),
    };
  }, [graph.nodes]);

  // 조건이 바뀌면 항상 첫 페이지(1–10)로 복귀
  useEffect(() => {
    setPage(0);
  }, [searchText, circleFilter, withFriendId, inArea, forOccasion, lens]);

  // ★ 핵심: 대규모 그래프에서 고정 슬롯(항상 10곳) 윈도우링 추출 — 데이터가 많아도 선명도 O(1) 유지
  const slice = useMemo(
    () =>
      queryTopKSubgraph(graph, {
        search: searchText,
        circle: circleFilter,
        friendId: withFriendId,
        area: inArea,
        occasion: forOccasion,
        lens,
        maxPlaces: PAGE_SIZE,
        offset: page * PAGE_SIZE,
        maxFriends: 6,
      }),
    [graph, searchText, circleFilter, withFriendId, inArea, forOccasion, lens, page],
  );

  const totalPages = Math.max(1, Math.ceil(slice.totalMatchedPlaces / PAGE_SIZE));
  const safePage = Math.min(page, totalPages - 1);
  const rangeStart = slice.totalMatchedPlaces === 0 ? 0 : safePage * PAGE_SIZE + 1;
  const rangeEnd = Math.min(slice.totalMatchedPlaces, (safePage + 1) * PAGE_SIZE);

  const hasQuery = Boolean(searchText.trim() || circleFilter || withFriendId || inArea || forOccasion);
  const topCompounds = slice.places.slice(0, 3);
  const selectedFriend = allFriends.find((f) => f.props.userId === withFriendId);

  type ContextItem = {
    id: string;
    label: string;
    count: number;
    kind: 'area' | 'category' | 'occasion';
    rawKey: string;
  };

  // 3단 흐름도 좌표 및 리본 계산 (고정 10행 + 교차 최소화 Barycenter 정렬 + 3열 축 분리)
  const { col1, col2, col3, col1X, col2X, col3X, headerY, height, autoFitZoom, ribbons, activeNodes, activeEdges, focusActive } = useMemo(() => {
    const personsCol: PersonNode[] = [...(slice.me ? [slice.me] : []), ...slice.friends];
    const personIndex = new Map(personsCol.map((p, i) => [p.id, i]));

    // 2열: 흐름정렬 시 연결된 1열 지인들의 평균 위치(Barycenter) 기준으로 정렬해 곡선 교차 최소화
    const placesCol = [...slice.places];
    if (sortMode === 'flow') {
      const avgLeft = (placeId: string) => {
        const linked = slice.edges
          .filter((e) => e.target === placeId && personIndex.has(e.source))
          .map((e) => personIndex.get(e.source)!);
        if (linked.length === 0) return personsCol.length / 2;
        return linked.reduce((s, v) => s + v, 0) / linked.length;
      };
      placesCol.sort((a, b) => avgLeft(a.node.id) - avgLeft(b.node.id) || a.rank - b.rank);
    }

    // 3열: 동네 / 음식 / 상황 축 분리 (섞어 자르지 않음)
    const contextMap = new Map<string, ContextItem>();
    const rightLinks: Array<{ id: string; source: string; target: string; relation: 'located_in' | 'has_category' }> = [];

    for (const sp of placesCol) {
      const pl = sp.node;
      if (contextAxis === 'area') {
        const key = pl.props.area;
        const id = `area:${key}`;
        const prev = contextMap.get(id) ?? {
          id,
          label: pl.props.areaLabel.replace(/^수원\s+/, ''),
          count: 0,
          kind: 'area',
          rawKey: key,
        };
        prev.count += 1;
        contextMap.set(id, prev);
        rightLinks.push({ id: `r:${pl.id}:${id}`, source: pl.id, target: id, relation: 'located_in' });
      } else if (contextAxis === 'category') {
        const key = pl.props.category;
        const id = `category:${key}`;
        const prev = contextMap.get(id) ?? {
          id,
          label: key,
          count: 0,
          kind: 'category',
          rawKey: key,
        };
        prev.count += 1;
        contextMap.set(id, prev);
        rightLinks.push({ id: `r:${pl.id}:${id}`, source: pl.id, target: id, relation: 'has_category' });
      } else {
        const occs = pl.props.occasions.length > 0 ? pl.props.occasions : ['기타'];
        for (const occ of occs) {
          const id = `occasion:${occ}`;
          const prev = contextMap.get(id) ?? {
            id,
            label: `#${occ}`,
            count: 0,
            kind: 'occasion',
            rawKey: occ,
          };
          prev.count += 1;
          contextMap.set(id, prev);
          rightLinks.push({ id: `r:${pl.id}:${id}`, source: pl.id, target: id, relation: 'has_category' });
        }
      }
    }

    const placeIndex = new Map(placesCol.map((p, i) => [p.node.id, i]));
    const contextsCol = [...contextMap.values()];
    if (sortMode === 'flow') {
      const avgMid = (ctxId: string) => {
        const linked = rightLinks
          .filter((l) => l.target === ctxId && placeIndex.has(l.source))
          .map((l) => placeIndex.get(l.source)!);
        if (linked.length === 0) return placesCol.length / 2;
        return linked.reduce((s, v) => s + v, 0) / linked.length;
      };
      contextsCol.sort((a, b) => avgMid(a.id) - avgMid(b.id) || b.count - a.count);
    } else {
      contextsCol.sort((a, b) => b.count - a.count);
    }
    const visibleContexts = contextsCol.slice(0, 12);

    const maxRows = Math.max(personsCol.length, placesCol.length, visibleContexts.length, 5);
    // 2열 카드 높이 44px 기준: 기본 1.0×에서 18px 여유(62px), 최소값에서도 10px 이상 분리(54px 하한) 보장
    const baseRowGap = 62;
    const baseH = Math.max(480, maxRows * baseRowGap + 96);
    const rowGap = Math.max(54, Math.round(baseRowGap * rowGapScale));
    const contentH = Math.max(480, maxRows * rowGap + 96);

    // 세로 간격과 조화를 이루도록 좌우 컬럼 간격(엣지 가로 길이)도 부드럽게 확장/축소
    const colSpread = 1 + (rowGapScale - 1) * 0.25;
    const c2X = 505;
    const c1X = Math.round(c2X - 377 * colSpread);
    const c3X = Math.round(c2X + 377 * colSpread);
    const contentW = Math.max(W, (c3X + 96) - (c1X - 98));
    const fitZoom = clampZoom(Math.min(W / contentW, baseH / contentH));

    const layoutCol = <T,>(items: T[], x: number) => {
      const totalH = (items.length - 1) * rowGap;
      const startY = baseH / 2 - totalH / 2 + 14;
      return items.map((item, i) => ({ item, x, y: startY + i * rowGap }));
    };

    const c1 = layoutCol(personsCol, c1X);
    const c2 = layoutCol(placesCol, c2X);
    const c3 = layoutCol(visibleContexts, c3X);

    const topCardY = Math.min(
      c1[0]?.y ?? baseH / 2,
      c2[0]?.y ?? baseH / 2,
      c3[0]?.y ?? baseH / 2,
    );
    const hY = Math.min(26, topCardY - 36);

    const pos = new Map<string, { x: number; y: number }>();
    for (const r of c1) pos.set(r.item.id, { x: r.x, y: r.y });
    for (const r of c2) pos.set(r.item.node.id, { x: r.x, y: r.y });
    for (const r of c3) pos.set(r.item.id, { x: r.x, y: r.y });

    const leftRibbons = slice.edges
      .filter((e) => (e.relation === 'tagged' || e.relation === 'wants_to_go') && pos.has(e.source) && pos.has(e.target))
      .map((e) => {
        const s = pos.get(e.source)!;
        const t = pos.get(e.target)!;
        const sx = s.x + 82;
        const tx = t.x - 138;
        const cx1 = sx + (tx - sx) * 0.45;
        const cx2 = tx - (tx - sx) * 0.45;
        return {
          id: e.id,
          source: e.source,
          target: e.target,
          relation: e.relation,
          visitCount: e.props?.visitCount ?? 1,
          d: `M ${sx} ${s.y} C ${cx1} ${s.y}, ${cx2} ${t.y}, ${tx} ${t.y}`,
        };
      });

    const rightRibbons = rightLinks
      .filter((l) => pos.has(l.source) && pos.has(l.target))
      .map((l) => {
        const s = pos.get(l.source)!;
        const t = pos.get(l.target)!;
        const sx = s.x + 138;
        const tx = t.x - 78;
        const cx1 = sx + (tx - sx) * 0.45;
        const cx2 = tx - (tx - sx) * 0.45;
        return {
          id: l.id,
          source: l.source,
          target: l.target,
          relation: l.relation,
          visitCount: 1,
          d: `M ${sx} ${s.y} C ${cx1} ${s.y}, ${cx2} ${t.y}, ${tx} ${t.y}`,
        };
      });

    const rbs = [...leftRibbons, ...rightRibbons];

    const focusId = hoveredId ?? selectedId;
    const nSet = new Set<string>();
    const eSet = new Set<string>();
    if (focusId && pos.has(focusId)) {
      nSet.add(focusId);
      for (const rb of rbs) {
        if (rb.source === focusId || rb.target === focusId) {
          eSet.add(rb.id);
          nSet.add(rb.source);
          nSet.add(rb.target);
        }
      }
    }

    return {
      col1: c1,
      col2: c2,
      col3: c3,
      col1X: c1X,
      col2X: c2X,
      col3X: c3X,
      headerY: hY,
      height: baseH,
      autoFitZoom: fitZoom,
      ribbons: rbs,
      activeNodes: nSet.size > 0 ? nSet : null,
      activeEdges: eSet,
      focusActive: nSet.size > 0,
    };
  }, [slice, selectedId, hoveredId, sortMode, contextAxis, rowGapScale]);

  // 행 간격(rowGapScale)을 조절하면 스페이싱 스케일(줌/중앙)을 자동으로 맞춘다
  useEffect(() => {
    setZoom(autoFitZoom);
    setPan({ x: 0, y: 0 });
  }, [rowGapScale, autoFitZoom]);

  const resetAll = () => {
    setSearchText('');
    setFriendSearch('');
    setCircleFilter(null);
    setWithFriendId(null);
    setInArea(null);
    setForOccasion(null);
    setPage(0);
  };

  return (
    <div
      className={`flex flex-col gap-4 rounded-3xl bg-surface p-4 shadow-float ${
        isFullscreen ? 'fixed inset-3 z-50 overflow-auto ring-1 ring-line/60' : ''
      }`}
    >
      {/* 1) 상단: Query-First 반응기 (즉시 검색 + 서클/친구 압축 + 동네 + 상황) */}
      <div className="rounded-2xl bg-gradient-to-br from-brand-soft/50 via-surface to-surface p-4 ring-1 ring-brand/25">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-xl bg-brand px-2.5 py-0.5 font-mono text-[11px] font-semibold text-brand-ink">FLOW REACTION</span>
            <p className="text-sm font-medium text-ink">
              조건으로 먼저 좁히고, 상위 <span className="font-semibold text-brand">TOP {slice.places.length}</span> 국소 관계망만 선명하게 보여줘요
            </p>
          </div>
          <div className="flex w-full items-center gap-2 sm:w-auto">
            <input
              type="search"
              value={searchText}
              onChange={(e) => {
                setSearchText(e.target.value);
                setPage(0);
              }}
              placeholder="가게·메모·지인 즉시 검색…"
              className="h-10 min-w-0 flex-1 rounded-full border border-line bg-surface px-3.5 text-sm text-ink placeholder:text-ink-muted focus:border-brand focus:outline-none sm:h-9 sm:w-64 sm:flex-none"
            />
            {hasQuery ? (
              <button
                type="button"
                onClick={resetAll}
                className="shrink-0 text-xs font-semibold text-ink-muted underline-offset-2 hover:text-ink hover:underline"
              >
                초기화
              </button>
            ) : null}
          </div>
        </div>

        {/* 3개 반응 슬롯 */}
        <div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-3">
          {/* 01 누구랑? (서클 + 친구 검색 + 궁합 TOP 5) */}
          <div className="rounded-2xl bg-surface/90 p-3.5 ring-1 ring-line/50">
            <div className="flex items-center justify-between gap-2">
              <p className="font-mono text-xs font-medium text-ink-muted">01 · 누구랑? (총 {allFriends.length}명)</p>
              {allFriends.length > 6 ? (
                <input
                  type="text"
                  value={friendSearch}
                  onChange={(e) => setFriendSearch(e.target.value)}
                  placeholder="지인 검색"
                  className="h-6 w-24 rounded-lg border border-line bg-surface-2 px-2 text-xs text-ink placeholder:text-ink-muted focus:border-brand focus:outline-none"
                />
              ) : null}
            </div>
            {allCircles.length > 1 ? (
              <div className="no-scrollbar mt-2 flex flex-nowrap gap-1.5 overflow-x-auto pb-0.5 sm:flex-wrap sm:overflow-visible sm:pb-0">
                {allCircles.map(([c, cnt]) => {
                  const on = circleFilter === c;
                  return (
                    <button
                      key={c}
                      type="button"
                      onClick={() => {
                        setCircleFilter(on ? null : c);
                        setWithFriendId(null);
                      }}
                      className={`min-h-8 shrink-0 rounded-xl px-2.5 py-1 text-xs font-medium tabular-nums transition sm:min-h-0 ${
                        on ? 'bg-accent/15 text-accent ring-1 ring-accent/40' : 'bg-surface-2/70 text-ink-muted hover:text-ink'
                      }`}
                    >
                      {c} {cnt}
                    </button>
                  );
                })}
              </div>
            ) : null}
            <div className="no-scrollbar mt-2 flex flex-nowrap gap-1.5 overflow-x-auto pb-0.5 sm:flex-wrap sm:overflow-visible sm:pb-0">
              {friendCandidates.map((f) => {
                const on = withFriendId === f.props.userId;
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => {
                      setWithFriendId(on ? null : f.props.userId);
                      if (!on) onSelect(f.id);
                    }}
                    className={`min-h-8 shrink-0 rounded-full px-3 py-1 text-xs font-medium tabular-nums transition sm:min-h-0 ${
                      on ? 'bg-accent text-accent-ink' : 'bg-surface-2 text-ink-muted hover:text-ink'
                    }`}
                  >
                    {f.label} {Math.round(f.props.tasteAffinity * 100)}%
                  </button>
                );
              })}
            </div>
          </div>

          {/* 02 어디서? */}
          <div className="rounded-2xl bg-surface/90 p-3.5 ring-1 ring-line/50">
            <p className="font-mono text-xs font-medium text-ink-muted">02 · 어디서? ({allAreas.length}개 생활권)</p>
            <div className="no-scrollbar mt-2 flex flex-nowrap gap-1.5 overflow-x-auto pb-0.5 sm:flex-wrap sm:overflow-visible sm:pb-0">
              {allAreas.map(([code, meta]) => {
                const on = inArea === code;
                return (
                  <button
                    key={code}
                    type="button"
                    onClick={() => setInArea(on ? null : code)}
                    className={`min-h-8 shrink-0 rounded-full px-3 py-1 text-xs font-medium tabular-nums transition sm:min-h-0 ${
                      on ? 'bg-brand text-brand-ink' : 'bg-surface-2 text-ink-muted hover:text-ink'
                    }`}
                  >
                    {meta.label} <span className="opacity-70">{meta.count}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 03 무슨 기분? */}
          <div className="rounded-2xl bg-surface/90 p-3.5 ring-1 ring-line/50">
            <p className="font-mono text-xs font-medium text-ink-muted">03 · 무슨 기분? (상황 범주)</p>
            <div className="no-scrollbar mt-2 flex flex-nowrap gap-1.5 overflow-x-auto pb-0.5 sm:flex-wrap sm:overflow-visible sm:pb-0">
              {allOccasions.map(([occ, cnt]) => {
                const on = forOccasion === occ;
                return (
                  <button
                    key={occ}
                    type="button"
                    onClick={() => setForOccasion(on ? null : occ)}
                    className={`min-h-8 shrink-0 rounded-full px-3 py-1 text-xs font-medium tabular-nums transition sm:min-h-0 ${
                      on ? 'bg-brand text-brand-ink' : 'bg-surface-2 text-ink-muted hover:text-ink'
                    }`}
                  >
                    #{occ} <span className="opacity-70">{cnt}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* 반응식 결과 TOP 3 */}
        <div className="mt-3 rounded-2xl bg-surface p-3.5 ring-1 ring-line/50">
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm font-medium text-ink-muted">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-ink">나</span>
              {circleFilter && !selectedFriend ? (
                <>
                  <span>+</span>
                  <span className="text-accent">{circleFilter}</span>
                </>
              ) : null}
              {selectedFriend ? (
                <>
                  <span>+</span>
                  <span className="text-accent">{selectedFriend.label}</span>
                </>
              ) : null}
              {inArea ? (
                <>
                  <span>+</span>
                  <span className="text-brand">{allAreas.find(([c]) => c === inArea)?.[1].label}</span>
                </>
              ) : null}
              {forOccasion ? (
                <>
                  <span>+</span>
                  <span className="text-brand">#{forOccasion}</span>
                </>
              ) : null}
              {searchText.trim() ? (
                <>
                  <span>+</span>
                  <span className="text-ink">“{searchText.trim()}”</span>
                </>
              ) : null}
              <span className="mx-1 text-brand">⟹</span>
              <span className="text-ink">
                일치 <strong className="font-semibold tabular-nums text-brand">{slice.totalMatchedPlaces}곳</strong> 중 최상위 추천
              </span>
            </div>
            <span className="font-mono text-xs tabular-nums">
              연결 지인 {slice.totalMatchedFriends}명 중 핵심 {slice.friends.length}명 표시
            </span>
          </div>

          {topCompounds.length > 0 ? (
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
              {topCompounds.map((c) => (
                <div
                  key={c.node.id}
                  onClick={() => onSelect(c.node.id)}
                  className="flex cursor-pointer flex-col justify-between gap-2.5 rounded-2xl bg-brand-soft/30 p-3.5 ring-1 ring-brand/30 transition hover:ring-brand"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="flex h-10 w-10 shrink-0 flex-col items-center justify-center rounded-xl bg-surface font-mono leading-none ring-1 ring-brand/40">
                        <span className="text-[11px] font-medium text-ink-muted">{String(c.rank).padStart(2, '0')}</span>
                        <span className="text-xs font-semibold text-brand">{makeSymbol(c.node.label)}</span>
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-base font-medium text-ink">{c.node.label}</p>
                        <p className="truncate text-xs text-ink-muted">
                          {PLACE_TIER_LABELS[c.node.props.tier]} · {c.reasons.join(' · ') || c.node.props.category}
                        </p>
                      </div>
                    </div>
                    <span className="shrink-0 font-mono text-sm font-semibold tabular-nums text-brand">{c.synergy}%</span>
                  </div>
                  <div className="flex items-center justify-between gap-1.5" onClick={(e) => e.stopPropagation()}>
                    <div className="flex gap-1.5">
                      {EXTERNAL_MAP_TARGETS.map((target) => {
                        const MapIcon = MAP_SKETCH_ICONS[target];
                        const label = EXTERNAL_MAP_LABELS[target];
                        return (
                          <a
                            key={target}
                            href={buildExternalMapUrl(target, {
                              name: c.node.label,
                              area: c.node.props.area,
                              lat: c.node.props.lat,
                              lng: c.node.props.lng,
                              address: c.node.props.address,
                            })}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={label}
                            title={label}
                            className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-surface text-ink ring-1 ring-line/60 transition hover:text-brand hover:ring-brand sm:h-7 sm:w-7"
                          >
                            <MapIcon size={15} className="sm:h-3.5 sm:w-3.5" />
                          </a>
                        );
                      })}
                    </div>
                    {!c.node.props.myTagged ? (
                      <button
                        type="button"
                        onClick={() => onPromotePlace(c.node.props.placeId, c.node.label)}
                        className="min-h-9 rounded-full bg-brand px-3.5 text-xs font-semibold text-brand-ink sm:min-h-0 sm:px-2.5 sm:py-1"
                      >
                        +태깅
                      </button>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="mt-1.5 text-xs text-ink-muted">조건에 맞는 맛집이 없어요. 검색어나 필터를 조정해 보세요.</p>
          )}
        </div>
      </div>

      {/* 2) 하단: 고정 10행 슬롯 윈도우링 + 3열 축 분리 + 교차 최소화 리본 */}
      <div className="relative overflow-hidden rounded-2xl bg-canvas/55">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line/60 bg-surface-2/40 px-3.5 py-2 text-[11px]">
          <div className="flex flex-wrap items-center gap-2">
            {/* 고정 10행 페이지네이션: ‹ 1–10 / 300 › */}
            <div className="inline-flex items-center gap-0.5 rounded-full bg-surface p-0.5 shadow-sm">
              <button
                type="button"
                aria-label="이전 10곳"
                disabled={safePage === 0}
                onClick={() => setPage((p) => Math.max(0, p - 1))}
                className="inline-flex h-8 w-8 items-center justify-center rounded-full text-sm font-bold text-ink transition hover:bg-surface-2 disabled:opacity-35 sm:h-6 sm:w-6 sm:text-[11px]"
              >
                ‹
              </button>
              <span className="px-2 font-mono text-[11px] font-semibold tabular-nums text-ink">
                {rangeStart}–{rangeEnd} <span className="text-ink-muted">/ {slice.totalMatchedPlaces}</span>
              </span>
              <button
                type="button"
                aria-label="다음 10곳"
                disabled={safePage >= totalPages - 1}
                onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
                className="inline-flex h-8 w-8 items-center justify-center rounded-full text-sm font-bold text-ink transition hover:bg-surface-2 disabled:opacity-35 sm:h-6 sm:w-6 sm:text-[11px]"
              >
                ›
              </button>
            </div>

            {/* 정렬 토글: 흐름정렬(교차 최소화) | 시너지순 */}
            <div className="inline-flex rounded-full bg-surface p-0.5 font-bold shadow-sm">
              {(
                [
                  ['flow', '흐름정렬'],
                  ['synergy', '시너지순'],
                ] as const
              ).map(([mode, label]) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setSortMode(mode)}
                  className={`min-h-8 rounded-full px-3 py-0.5 text-[11px] transition sm:min-h-0 sm:px-2.5 sm:text-[10.5px] ${
                    sortMode === mode ? 'bg-brand-soft text-brand' : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {/* 3열 축 분리: 동네 | 음식 | 상황 */}
            <div className="inline-flex rounded-full bg-surface p-0.5 font-bold shadow-sm">
              {(
                [
                  ['area', '동네'],
                  ['category', '음식'],
                  ['occasion', '상황'],
                ] as const
              ).map(([axis, label]) => (
                <button
                  key={axis}
                  type="button"
                  onClick={() => setContextAxis(axis)}
                  className={`min-h-8 rounded-full px-3 py-0.5 text-[11px] transition sm:min-h-0 sm:px-2.5 sm:text-[10.5px] ${
                    contextAxis === axis ? 'bg-ink text-canvas' : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5" />
        </div>

        {showDisplaySettings ? (
          <div className="shadow-float absolute bottom-16 end-3 z-30 flex w-60 max-w-[calc(100%-24px)] flex-col gap-3 rounded-2xl bg-surface/95 p-3.5 text-xs ring-1 ring-line/60 backdrop-blur lg:bottom-14">
            <div className="flex items-center justify-between">
              <span className="font-bold text-ink">3단 흐름 표시 설정</span>
              <button
                type="button"
                onClick={() => {
                  setEdgeScale(1);
                  setRowGapScale(1);
                  fitFlowView();
                }}
                className="text-[11px] font-semibold text-brand hover:underline"
              >
                초기화
              </button>
            </div>
            <label className="flex flex-col gap-1">
              <span className="flex justify-between text-[11px] text-ink-muted">
                <span>리본 굵기</span>
                <strong className="font-mono text-ink">{edgeScale.toFixed(1)}×</strong>
              </span>
              <input
                type="range"
                min={0.5}
                max={2.2}
                step={0.1}
                value={edgeScale}
                onChange={(e) => setEdgeScale(Number(e.target.value))}
                className="accent-[var(--brand)]"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="flex justify-between text-[11px] text-ink-muted">
                <span>행 간격 (엣지 길이)</span>
                <strong className="font-mono text-ink">
                  {rowGapScale.toFixed(2)}× · 스케일 {Math.round(autoFitZoom * 100)}%
                </strong>
              </span>
              <input
                type="range"
                min={0.85}
                max={1.6}
                step={0.05}
                value={rowGapScale}
                onChange={(e) => setRowGapScale(Number(e.target.value))}
                className="accent-[var(--brand)]"
              />
            </label>
          </div>
        ) : null}

        <p className="border-b border-line/40 bg-surface-2/25 px-3.5 py-1.5 text-[11px] text-ink-muted lg:hidden">
          좌우로 밀어 3단 흐름을 확인하고, 항목을 눌러 상세 정보를 열어보세요
        </p>

        <div
          ref={flowStageRef}
          className={`${
            isFullscreen ? 'h-[calc(100dvh-230px)]' : 'h-[440px] lg:h-[58dvh] lg:min-h-[380px] lg:max-h-[680px]'
          } cursor-grab overflow-x-auto overflow-y-hidden pb-14 active:cursor-grabbing lg:overflow-hidden lg:pb-0`}
          onPointerDown={(e) => {
            if (e.pointerType === 'touch') return;
            if ((e.target as HTMLElement).closest('g.cursor-pointer')) return;
            panDragRef.current = { active: true, sx: e.clientX, sy: e.clientY, ox: pan.x, oy: pan.y };
            (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
          }}
          onPointerMove={(e) => {
            if (!panDragRef.current.active) return;
            setPan({
              x: panDragRef.current.ox + (e.clientX - panDragRef.current.sx),
              y: panDragRef.current.oy + (e.clientY - panDragRef.current.sy),
            });
          }}
          onPointerUp={(e) => {
            if (panDragRef.current.active) {
              const dist = Math.hypot(
                e.clientX - panDragRef.current.sx,
                e.clientY - panDragRef.current.sy,
              );
              if (dist < 5) onBackgroundClick?.();
            }
            panDragRef.current.active = false;
          }}
          onPointerCancel={() => {
            panDragRef.current.active = false;
          }}
        >
          <svg
            viewBox={`0 0 ${W} ${height}`}
            preserveAspectRatio="xMidYMid meet"
            className="block h-full min-w-[760px] w-full select-none lg:min-w-0"
            role="img"
            aria-label="Flow Reaction View 3단 원소 흐름 지식그래프"
          >
            <g transform={`translate(${W / 2 + pan.x}, ${height / 2 + pan.y}) scale(${zoom}) translate(${-W / 2}, ${-height / 2})`}>
            <g fontSize={13} fontWeight="500" fill="var(--fg-muted)">
              <text x={col1X} y={headerY} textAnchor="middle">1. 핵심 지인 (TOP {slice.friends.length})</text>
              <text x={col2X} y={headerY} textAnchor="middle">2. 맛집 원소 ({rangeStart}–{rangeEnd} / {slice.totalMatchedPlaces})</text>
              <text x={col3X} y={headerY} textAnchor="middle">
                3. {contextAxis === 'area' ? '동네' : contextAxis === 'category' ? '음식 범주' : '상황 태그'}
              </text>
            </g>

            {/* 베지어 리본 (기본 상태는 잔잔하게 감쇠, 호버/선택 시 1-hop만 선명하게 강조) */}
            <g>
              {ribbons.map((rb) => {
                const isActive = focusActive && activeEdges.has(rb.id);
                const isTag = rb.relation === 'tagged';
                const isPlan = rb.relation === 'wants_to_go';
                const stroke = isTag ? 'var(--brand)' : isPlan ? 'var(--fg-muted)' : 'var(--border)';
                const baseWidth = isTag ? Math.min(4.2, 1.35 + rb.visitCount * 0.55) : 1.25;
                const width = (isActive ? baseWidth * 1.25 : baseWidth) * edgeScale;
                const opacity = focusActive
                  ? isActive
                    ? isTag
                      ? 0.92
                      : 0.78
                    : 0.06
                  : isTag
                    ? 0.34
                    : 0.2;
                return (
                  <path
                    key={rb.id}
                    d={rb.d}
                    fill="none"
                    stroke={stroke}
                    strokeWidth={width}
                    strokeDasharray={isPlan ? '4 4' : undefined}
                    strokeOpacity={opacity}
                    style={{
                      transition:
                        'stroke-opacity 1100ms cubic-bezier(0.22, 1, 0.36, 1), stroke-width 1100ms cubic-bezier(0.22, 1, 0.36, 1)',
                    }}
                  />
                );
              })}
            </g>

            {/* 1열: 핵심 지인 */}
            {col1.map(({ item: node, x, y }) => {
              const isSel = node.id === selectedId || withFriendId === node.props.userId;
              const on = !activeNodes || activeNodes.has(node.id);
              return (
                <g
                  key={node.id}
                  transform={`translate(${x}, ${y})`}
                  opacity={on ? 1 : 0.18}
                  className="cursor-pointer"
                  style={{ transition: 'opacity 1100ms cubic-bezier(0.22, 1, 0.36, 1)' }}
                  onMouseEnter={() => setHoveredId(node.id)}
                  onMouseLeave={() => setHoveredId((prev) => (prev === node.id ? null : prev))}
                  onClick={() => {
                    onSelect(node.id);
                    if (!node.props.isMe) {
                      setWithFriendId((prev) => (prev === node.props.userId ? null : node.props.userId));
                    }
                  }}
                >
                  <rect
                    x={-82}
                    y={-17}
                    width={164}
                    height={34}
                    rx={17}
                    fill={node.props.isMe ? 'var(--fg)' : 'var(--surface)'}
                    stroke={isSel ? 'var(--accent)' : node.props.isMe ? 'var(--brand)' : 'var(--border)'}
                    strokeWidth={isSel ? 2.2 : 1.2}
                  />
                  <text x={-66} y={5} fontSize={14.5} fontWeight="500" fill={node.props.isMe ? 'var(--bg)' : 'var(--fg)'}>
                    {node.label}
                  </text>
                  <text x={70} y={5} textAnchor="end" fontSize={12} fontWeight="500" fill={node.props.isMe ? 'var(--brand)' : 'var(--accent)'}>
                    {node.props.isMe ? 'ME' : `${node.props.circle ?? ''} ${Math.round(node.props.tasteAffinity * 100)}%`}
                  </text>
                </g>
              );
            })}

            {/* 2열: 상위 K개 맛집 원소 카드 */}
            {col2.map(({ item: scored, x, y }) => {
              const node = scored.node;
              const isSel = node.id === selectedId;
              const on = !activeNodes || activeNodes.has(node.id);
              const isShared = node.props.tier === 'hub' || node.props.tier === 'shared';
              return (
                <g
                  key={node.id}
                  transform={`translate(${x}, ${y})`}
                  opacity={on ? 1 : 0.16}
                  className="cursor-pointer"
                  style={{ transition: 'opacity 1100ms cubic-bezier(0.22, 1, 0.36, 1)' }}
                  onMouseEnter={() => setHoveredId(node.id)}
                  onMouseLeave={() => setHoveredId((prev) => (prev === node.id ? null : prev))}
                  onClick={() => onSelect(node.id)}
                >
                  <rect
                    x={-138}
                    y={-22}
                    width={276}
                    height={44}
                    rx={12}
                    fill={isShared ? 'var(--brand-soft)' : 'var(--surface)'}
                    stroke={isSel ? 'var(--brand)' : isShared ? 'var(--brand)' : 'var(--border)'}
                    strokeWidth={isSel ? 2.2 : isShared ? 1.5 : 1.1}
                    strokeDasharray={node.props.tier === 'planned' ? '4 3' : undefined}
                  />
                  <rect x={-130} y={-14} width={34} height={28} rx={8} fill="var(--surface)" stroke={tierDotColor(node.props.tier)} strokeWidth={1.3} />
                  <text x={-113} y={-3} textAnchor="middle" fontSize={7.5} fontWeight="700" fill="var(--fg-muted)">
                    {String(scored.rank).padStart(2, '0')}
                  </text>
                  <text x={-113} y={9} textAnchor="middle" fontSize={10} fontWeight="900" fill={tierDotColor(node.props.tier)}>
                    {makeSymbol(node.label)}
                  </text>

                  <text x={-88} y={0} fontSize={15} fontWeight="500" fill="var(--fg)">
                    {node.label.length > 10 ? `${node.label.slice(0, 9)}…` : node.label}
                  </text>
                  <text x={-88} y={13} fontSize={11.5} fontWeight="400" fill="var(--fg-muted)">
                    {node.props.occasions.slice(0, 2).map((o) => `#${o}`).join(' ') || node.props.category}
                  </text>

                  <text x={128} y={0} textAnchor="end" fontSize={12} fontWeight="500" fill={isShared ? 'var(--brand)' : 'var(--accent)'}>
                    {node.props.totalVisits > 0 ? `${node.props.totalVisits}v · ${node.props.totalTaggers}명` : 'plan'}
                  </text>
                  <text x={128} y={13} textAnchor="end" fontSize={11} fontWeight="400" fill="var(--fg-muted)">
                    {PLACE_TIER_LABELS[node.props.tier]}
                  </text>
                </g>
              );
            })}

            {/* 3열: 분리된 단일 축 (동네 | 음식 범주 | 상황 태그) */}
            {col3.map(({ item, x, y }) => {
              const isSel =
                item.id === selectedId ||
                (item.kind === 'area' && inArea === item.rawKey) ||
                (item.kind === 'occasion' && forOccasion === item.rawKey);
              const on = !activeNodes || activeNodes.has(item.id);
              const isArea = item.kind === 'area';
              return (
                <g
                  key={item.id}
                  transform={`translate(${x}, ${y})`}
                  opacity={on ? 1 : 0.18}
                  className="cursor-pointer"
                  style={{ transition: 'opacity 1100ms cubic-bezier(0.22, 1, 0.36, 1)' }}
                  onMouseEnter={() => setHoveredId(item.id)}
                  onMouseLeave={() => setHoveredId((prev) => (prev === item.id ? null : prev))}
                  onClick={() => {
                    if (item.kind === 'area') {
                      onSelect(item.id);
                      setInArea((prev) => (prev === item.rawKey ? null : item.rawKey));
                    } else if (item.kind === 'category') {
                      onSelect(item.id);
                    } else {
                      setForOccasion((prev) => (prev === item.rawKey ? null : item.rawKey));
                    }
                  }}
                >
                  <rect
                    x={-78}
                    y={-16}
                    width={156}
                    height={32}
                    rx={isArea ? 8 : 16}
                    fill={isArea ? 'var(--surface)' : 'var(--surface-2)'}
                    stroke={isSel ? 'var(--brand)' : 'var(--border)'}
                    strokeWidth={isSel ? 2 : 1.1}
                  />
                  <text x={-64} y={5} fontSize={14} fontWeight="500" fill="var(--fg)">
                    {isArea ? `#${item.label}` : item.label}
                  </text>
                  <text x={66} y={5} textAnchor="end" fontSize={12} fontWeight="400" fill="var(--fg-muted)">
                    {item.count}곳
                  </text>
                </g>
              );
            })}
            </g>
          </svg>
        </div>

        {/* 아틀라스 뷰와 동일한 우하단 위치·기능의 통일된 뷰포트 컨트롤 바 */}
        <GraphViewportBar
          scopeLabel="3단 흐름"
          zoom={zoom}
          onZoomOut={() => setZoom((z) => clampZoom(z - 0.2))}
          onZoomIn={() => setZoom((z) => clampZoom(z + 0.2))}
          onFitAll={() => {
            setZoom(autoFitZoom);
            setPan({ x: 0, y: 0 });
          }}
          settingsOpen={showDisplaySettings}
          onToggleSettings={() => setShowDisplaySettings((v) => !v)}
          className="pointer-events-auto absolute bottom-3 end-3 z-20"
        />
      </div>
    </div>
  );
}
