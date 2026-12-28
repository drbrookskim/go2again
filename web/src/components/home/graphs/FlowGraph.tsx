'use client';
// 안 B: 3단 온톨로지 흐름 그래프 (Layered Flow / Sankey)
// - 1열(사람·관계) → 2열(맛집·승화 단계) → 3열(동네·음식 범주)
// - 선이 여러 가닥 모이는 집(= 공동 맛집)이 리본 두께와 흐름으로 즉시 읽힌다.
import { useMemo } from 'react';
import {
  PLACE_TIER_LABELS,
  type AreaNode,
  type CategoryNode,
  type OntologyEdge,
  type OntologyNode,
  type PersonNode,
  type PlaceNode,
  type PlaceTier,
} from '@/domain/ontology';

const W = 980;
const TIER_ORDER: Record<PlaceTier, number> = { hub: 0, shared: 1, solo: 2, friend: 3, planned: 4 };

function tierDotColor(t: PlaceTier): string {
  if (t === 'hub') return 'var(--accent)';
  if (t === 'shared' || t === 'solo') return 'var(--brand)';
  if (t === 'friend') return 'var(--accent)';
  return 'var(--fg-muted)';
}

export function FlowGraph({
  visibleNodes,
  visibleEdges,
  selectedId,
  onSelect,
}: {
  visibleNodes: OntologyNode[];
  visibleEdges: OntologyEdge[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  const { persons, places, contexts, height, posById, ribbons } = useMemo(() => {
    const col1 = visibleNodes
      .filter((n): n is PersonNode => n.kind === 'person')
      .sort((a, b) => (a.props.isMe ? -1 : b.props.isMe ? 1 : b.props.tasteAffinity - a.props.tasteAffinity));

    const col2 = visibleNodes
      .filter((n): n is PlaceNode => n.kind === 'place')
      .sort(
        (a, b) =>
          TIER_ORDER[a.props.tier] - TIER_ORDER[b.props.tier] ||
          b.props.totalTaggers - a.props.totalTaggers ||
          b.props.totalVisits - a.props.totalVisits,
      );

    const col3 = visibleNodes
      .filter((n): n is AreaNode | CategoryNode => n.kind === 'area' || n.kind === 'category')
      .sort((a, b) => (a.kind === b.kind ? b.props.placeCount - a.props.placeCount : a.kind === 'area' ? -1 : 1));

    const maxRows = Math.max(col1.length, col2.length, col3.length, 5);
    const rowGap = 46;
    const h = Math.max(460, maxRows * rowGap + 88);

    const placeCol = <T extends OntologyNode>(items: T[], x: number) => {
      const totalH = (items.length - 1) * rowGap;
      const startY = (h - totalH) / 2 + 12;
      return items.map((n, i) => ({ node: n, x, y: startY + i * rowGap }));
    };

    const p1 = placeCol(col1, 130);
    const p2 = placeCol(col2, 490);
    const p3 = placeCol(col3, 850);

    const map = new Map<string, { x: number; y: number }>();
    for (const item of [...p1, ...p2, ...p3]) map.set(item.node.id, { x: item.x, y: item.y });

    const rbs = visibleEdges
      .filter((e) => e.relation !== 'connected_to' && map.has(e.source) && map.has(e.target))
      .map((e) => {
        const s = map.get(e.source)!;
        const t = map.get(e.target)!;
        const sx = s.x + (s.x < 300 ? 78 : 112);
        const tx = t.x - (t.x > 700 ? 74 : 112);
        const cx1 = sx + (tx - sx) * 0.45;
        const cx2 = tx - (tx - sx) * 0.45;
        return {
          edge: e,
          d: `M ${sx} ${s.y} C ${cx1} ${s.y}, ${cx2} ${t.y}, ${tx} ${t.y}`,
        };
      });

    return { persons: p1, places: p2, contexts: p3, height: h, posById: map, ribbons: rbs };
  }, [visibleNodes, visibleEdges]);

  const { activeNodes, activeEdges } = useMemo(() => {
    if (!selectedId || !posById.has(selectedId)) {
      return { activeNodes: null as Set<string> | null, activeEdges: new Set<string>() };
    }
    const nSet = new Set<string>([selectedId]);
    const eSet = new Set<string>();
    for (const { edge } of ribbons) {
      if (edge.source === selectedId || edge.target === selectedId) {
        eSet.add(edge.id);
        nSet.add(edge.source);
        nSet.add(edge.target);
      }
    }
    return { activeNodes: nSet, activeEdges: eSet };
  }, [selectedId, posById, ribbons]);

  return (
    <div className="relative h-[54dvh] min-h-[390px] overflow-auto rounded-3xl border border-line bg-surface shadow-float lg:h-[calc(100dvh-260px)] lg:min-h-[520px]">
      <svg
        viewBox={`0 0 ${W} ${height}`}
        className="block h-auto min-h-full w-full select-none"
        role="img"
        aria-label="안 B: 3단 온톨로지 흐름 지식그래프"
      >
        {/* 열 헤더 */}
        <g fontSize={11} fontWeight="700" fill="var(--fg-muted)">
          <text x={130} y={28} textAnchor="middle">1. 사람 · 관계</text>
          <text x={490} y={28} textAnchor="middle">2. 맛집 · 승화 단계</text>
          <text x={850} y={28} textAnchor="middle">3. 동네 · 음식 범주</text>
        </g>

        {/* 흐름 리본 */}
        <g>
          {ribbons.map(({ edge, d }) => {
            const on = !activeNodes || activeEdges.has(edge.id);
            const isTag = edge.relation === 'tagged';
            const isPlan = edge.relation === 'wants_to_go';
            const stroke = isTag ? 'var(--brand)' : isPlan ? 'var(--fg-muted)' : 'var(--border)';
            const width = isTag ? Math.min(4.2, 1.5 + (edge.props?.visitCount ?? 1) * 0.65) : 1.3;
            return (
              <path
                key={edge.id}
                d={d}
                fill="none"
                stroke={stroke}
                strokeWidth={on ? width : 1}
                strokeDasharray={isPlan ? '4 4' : undefined}
                strokeOpacity={on ? (isTag ? 0.72 : 0.55) : 0.1}
              />
            );
          })}
        </g>

        {/* 1열: 사람 */}
        {persons.map(({ node, x, y }) => {
          const isSel = node.id === selectedId;
          const on = !activeNodes || activeNodes.has(node.id);
          return (
            <g
              key={node.id}
              transform={`translate(${x}, ${y})`}
              opacity={on ? 1 : 0.22}
              className="cursor-pointer"
              onClick={() => onSelect(node.id)}
            >
              <rect
                x={-78}
                y={-17}
                width={156}
                height={34}
                rx={17}
                fill={node.props.isMe ? 'var(--fg)' : 'var(--surface-2)'}
                stroke={isSel ? 'var(--brand)' : node.props.isMe ? 'var(--brand)' : 'var(--border)'}
                strokeWidth={isSel ? 2.2 : 1.2}
              />
              <text x={-62} y={4} fontSize={12} fontWeight="700" fill={node.props.isMe ? 'var(--bg)' : 'var(--fg)'}>
                {node.label}
              </text>
              <text x={66} y={4} textAnchor="end" fontSize={10} fontWeight="700" fill={node.props.isMe ? 'var(--brand)' : 'var(--accent)'}>
                {node.props.isMe ? 'ME' : `궁합 ${Math.round(node.props.tasteAffinity * 100)}%`}
              </text>
            </g>
          );
        })}

        {/* 2열: 맛집 */}
        {places.map(({ node, x, y }) => {
          const isSel = node.id === selectedId;
          const on = !activeNodes || activeNodes.has(node.id);
          const isShared = node.props.tier === 'hub' || node.props.tier === 'shared';
          return (
            <g
              key={node.id}
              transform={`translate(${x}, ${y})`}
              opacity={on ? 1 : 0.22}
              className="cursor-pointer"
              onClick={() => onSelect(node.id)}
            >
              <rect
                x={-112}
                y={-18}
                width={224}
                height={36}
                rx={12}
                fill={isShared ? 'var(--brand-soft)' : 'var(--surface)'}
                stroke={isSel ? 'var(--brand)' : isShared ? 'var(--brand)' : 'var(--border)'}
                strokeWidth={isSel ? 2.2 : isShared ? 1.5 : 1.1}
                strokeDasharray={node.props.tier === 'planned' ? '4 3' : undefined}
              />
              <circle cx={-96} cy={0} r={5} fill={tierDotColor(node.props.tier)} />
              <text x={-84} y={4} fontSize={12} fontWeight="700" fill="var(--fg)">
                {node.label.length > 12 ? `${node.label.slice(0, 11)}…` : node.label}
              </text>
              <text x={102} y={4} textAnchor="end" fontSize={10} fontWeight="700" fill={isShared ? 'var(--brand)' : 'var(--fg-muted)'}>
                {PLACE_TIER_LABELS[node.props.tier]}
              </text>
            </g>
          );
        })}

        {/* 3열: 동네 · 범주 */}
        {contexts.map(({ node, x, y }) => {
          const isSel = node.id === selectedId;
          const on = !activeNodes || activeNodes.has(node.id);
          const isArea = node.kind === 'area';
          return (
            <g
              key={node.id}
              transform={`translate(${x}, ${y})`}
              opacity={on ? 1 : 0.22}
              className="cursor-pointer"
              onClick={() => onSelect(node.id)}
            >
              <rect
                x={-74}
                y={-16}
                width={148}
                height={32}
                rx={isArea ? 8 : 16}
                fill={isArea ? 'var(--surface)' : 'var(--surface-2)'}
                stroke={isSel ? 'var(--brand)' : 'var(--border)'}
                strokeWidth={isSel ? 2 : 1.1}
              />
              <text x={-60} y={4} fontSize={11.5} fontWeight="700" fill="var(--fg)">
                {isArea ? `#${node.label}` : node.label}
              </text>
              <text x={62} y={4} textAnchor="end" fontSize={10} fontWeight="600" fill="var(--fg-muted)">
                {node.props.placeCount}곳
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
