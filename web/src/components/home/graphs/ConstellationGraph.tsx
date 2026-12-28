'use client';
// 안 A: 중력 클러스터 별자리 그래프 (Taste Constellation)
// - 동네(Area)는 선 대신 부드러운 영역(Hull/Aura)으로 감싸 선 복잡도를 낮춘다.
// - 사람 ↔ 맛집 관계선에만 집중하고, 노드 드래그 + 추천 추론 경로 하이라이트를 제공한다.
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  PLACE_TIER_LABELS,
  type OntologyEdge,
  type OntologyGraph,
  type OntologyNode,
  type PersonNode,
  type PlaceNode,
  type PlaceTier,
} from '@/domain/ontology';

const W = 980;
const H = 600;
const CX = W / 2;
const CY = H / 2;

const AREA_HULL_COLORS = [
  { fill: 'rgba(242, 184, 75, 0.09)', stroke: 'rgba(242, 184, 75, 0.32)' },
  { fill: 'rgba(255, 107, 74, 0.08)', stroke: 'rgba(255, 107, 74, 0.28)' },
  { fill: 'rgba(127, 178, 240, 0.09)', stroke: 'rgba(127, 178, 240, 0.30)' },
  { fill: 'rgba(118, 200, 147, 0.09)', stroke: 'rgba(118, 200, 147, 0.30)' },
  { fill: 'rgba(181, 163, 240, 0.09)', stroke: 'rgba(181, 163, 240, 0.30)' },
];

function clamp(v: number, min: number, max: number) {
  return Math.min(max, Math.max(min, v));
}

function tierColor(tier: PlaceTier) {
  if (tier === 'hub') return { fill: 'var(--accent)', stroke: 'var(--brand)' };
  if (tier === 'shared') return { fill: 'var(--brand)', stroke: 'var(--accent)' };
  if (tier === 'solo') return { fill: 'var(--brand)', stroke: 'var(--surface)' };
  if (tier === 'friend') return { fill: 'var(--accent)', stroke: 'var(--surface)' };
  return { fill: 'var(--surface)', stroke: 'var(--fg-muted)' };
}

type SimNode = (PersonNode | PlaceNode) & { x: number; y: number; vx: number; vy: number; r: number };

function buildConstellationLayout(nodes: OntologyNode[], edges: OntologyEdge[]): SimNode[] {
  const coreNodes = nodes.filter((n): n is PersonNode | PlaceNode => n.kind === 'person' || n.kind === 'place');
  const areas = [...new Set(coreNodes.filter((n): n is PlaceNode => n.kind === 'place').map((p) => p.props.area))].sort();

  // 동네별 클러스터 중심 좌표 계산
  const areaAnchor = new Map<string, { x: number; y: number }>();
  areas.forEach((a, idx) => {
    const angle = -Math.PI / 2 + (idx / Math.max(1, areas.length)) * Math.PI * 2;
    const rx = areas.length <= 2 ? 190 : 255;
    const ry = areas.length <= 2 ? 110 : 168;
    areaAnchor.set(a, { x: CX + Math.cos(angle) * rx, y: CY + Math.sin(angle) * ry });
  });

  const sim: SimNode[] = coreNodes.map((n, idx) => {
    if (n.kind === 'person') {
      if (n.props.isMe) return { ...n, x: CX, y: CY, vx: 0, vy: 0, r: 23 };
      const angle = (idx * 2.1) % (Math.PI * 2);
      return { ...n, x: CX + Math.cos(angle) * 145, y: CY + Math.sin(angle) * 115, vx: 0, vy: 0, r: 18 };
    }
    const anchor = areaAnchor.get(n.props.area) ?? { x: CX, y: CY };
    const isHub = n.props.tier === 'hub' || n.props.tier === 'shared';
    const spreadAngle = (idx * 1.618) % (Math.PI * 2);
    const dist = isHub ? 36 : 74;
    const r = n.props.tier === 'hub' ? 21 : n.props.tier === 'shared' ? 17 : n.props.tier === 'planned' ? 11.5 : 14;
    return {
      ...n,
      x: anchor.x + Math.cos(spreadAngle) * dist,
      y: anchor.y + Math.sin(spreadAngle) * dist,
      vx: 0,
      vy: 0,
      r,
    };
  });

  const byId = new Map(sim.map((n) => [n.id, n]));
  const linkEdges = edges.filter((e) => (e.relation === 'tagged' || e.relation === 'wants_to_go') && byId.has(e.source) && byId.has(e.target));

  // 결정론적 Force 시뮬레이션 (60 스텝)
  for (let step = 0; step < 60; step++) {
    // 1) 반발력
    for (let i = 0; i < sim.length; i++) {
      for (let j = i + 1; j < sim.length; j++) {
        const a = sim[i];
        const b = sim[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy) || 0.1;
        const minDist = a.r + b.r + 48;
        if (d < minDist) {
          const f = ((minDist - d) / d) * 0.24;
          a.vx -= dx * f;
          a.vy -= dy * f;
          b.vx += dx * f;
          b.vy += dy * f;
        }
      }
    }
    // 2) 링크 인력 (사람 ↔ 맛집)
    for (const e of linkEdges) {
      const a = byId.get(e.source)!;
      const b = byId.get(e.target)!;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy) || 0.1;
      const ideal = e.relation === 'tagged' ? 135 : 175;
      const f = ((d - ideal) / d) * 0.045;
      a.vx += dx * f;
      a.vy += dy * f;
      b.vx -= dx * f;
      b.vy -= dy * f;
    }
    // 3) 동네 클러스터 중력 + 허브 중앙 중력
    for (const n of sim) {
      if (n.kind === 'place') {
        const anchor = areaAnchor.get(n.props.area) ?? { x: CX, y: CY };
        const pull = n.props.tier === 'hub' || n.props.tier === 'shared' ? 0.06 : 0.09;
        n.vx += (anchor.x - n.x) * pull;
        n.vy += (anchor.y - n.y) * pull;
        if (n.props.tier === 'hub') {
          n.vx += (CX - n.x) * 0.04;
          n.vy += (CY - n.y) * 0.04;
        }
      } else if (n.props.isMe) {
        n.vx += (CX - n.x) * 0.18;
        n.vy += (CY - n.y) * 0.18;
      } else {
        n.vx += (CX - n.x) * 0.025;
        n.vy += (CY - n.y) * 0.025;
      }
      n.vx *= 0.72;
      n.vy *= 0.72;
      n.x = clamp(n.x + n.vx, 68, W - 68);
      n.y = clamp(n.y + n.vy, 58, H - 64);
    }
  }

  return sim.map((n) => ({ ...n, x: Number(n.x.toFixed(1)), y: Number(n.y.toFixed(1)) }));
}

export function ConstellationGraph({
  graph,
  visibleNodes,
  visibleEdges,
  selectedId,
  onSelect,
}: {
  graph: OntologyGraph;
  visibleNodes: OntologyNode[];
  visibleEdges: OntologyEdge[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  const baseNodes = useMemo(() => buildConstellationLayout(visibleNodes, visibleEdges), [visibleNodes, visibleEdges]);
  const [overrides, setOverrides] = useState<Record<string, { x: number; y: number }>>({});
  const [dragNodeId, setDragNodeId] = useState<string | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  useEffect(() => {
    setOverrides({});
  }, [baseNodes]);

  const nodes = useMemo(
    () =>
      baseNodes.map((n) => {
        const ov = overrides[n.id];
        return ov ? { ...n, x: ov.x, y: ov.y } : n;
      }),
    [baseNodes, overrides],
  );
  const byId = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);

  const linkEdges = useMemo(
    () => visibleEdges.filter((e) => (e.relation === 'tagged' || e.relation === 'wants_to_go') && byId.has(e.source) && byId.has(e.target)),
    [visibleEdges, byId],
  );

  // 동네별 클러스터 영역(Aura) 계산
  const areaHulls = useMemo(() => {
    const groups = new Map<string, { label: string; pts: PlaceNode[] & Array<SimNode> }>();
    for (const n of nodes) {
      if (n.kind !== 'place') continue;
      const g = groups.get(n.props.area) ?? { label: n.props.areaLabel.replace(/^수원\s+/, ''), pts: [] };
      g.pts.push(n as PlaceNode & SimNode);
      groups.set(n.props.area, g);
    }
    return [...groups.entries()].map(([area, g], idx) => {
      let minX = Infinity;
      let maxX = -Infinity;
      let minY = Infinity;
      let maxY = -Infinity;
      for (const p of g.pts) {
        if (p.x < minX) minX = p.x;
        if (p.x > maxX) maxX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.y > maxY) maxY = p.y;
      }
      const padX = 58;
      const padY = 46;
      return {
        area,
        label: g.label,
        x: minX - padX,
        y: minY - padY,
        w: Math.max(120, maxX - minX + padX * 2),
        h: Math.max(96, maxY - minY + padY * 2),
        color: AREA_HULL_COLORS[idx % AREA_HULL_COLORS.length],
      };
    });
  }, [nodes]);

  // 선택 노드 기준 1-hop + 추천 추론 경로(2-hop) 하이라이트
  const { highlightNodes, highlightEdges, inferenceText } = useMemo(() => {
    if (!selectedId || !byId.has(selectedId)) {
      return { highlightNodes: null as Set<string> | null, highlightEdges: new Set<string>(), inferenceText: null as string | null };
    }
    const sel = byId.get(selectedId)!;
    const hNodes = new Set<string>([selectedId]);
    const hEdges = new Set<string>();

    for (const e of linkEdges) {
      if (e.source === selectedId || e.target === selectedId) {
        hEdges.add(e.id);
        hNodes.add(e.source);
        hNodes.add(e.target);
      }
    }

    let text: string | null = null;
    if (sel.kind === 'place') {
      const p = sel.props;
      if (p.tier === 'hub' || p.tier === 'shared') {
        const names = p.friendTaggers.map((f) => f.name).join('·');
        text = `공동 맛집 추론: 나와 ${names} (${p.totalTaggers}명, 총 ${p.totalVisits}회 태깅)이 함께 인정한 ${p.areaLabel} ${p.category} 허브`;
      } else if (p.tier === 'friend' && p.friendTaggers.length > 0) {
        // 2-hop 추론: 가장 입맛 궁합이 높은 친구 → 나와 그 친구가 공유한 맛집까지 경로 강조
        const topFriend = [...p.friendTaggers].sort((a, b) => b.visitCount - a.visitCount)[0];
        const friendNodeId = `person:${topFriend.userId}`;
        const friendNode = byId.get(friendNodeId);
        hNodes.add(graph.meId);
        // 나와 topFriend가 공유한 맛집 찾기
        for (const e of linkEdges) {
          if (e.source === graph.meId) {
            const sharedWithFriend = linkEdges.find((e2) => e2.source === friendNodeId && e2.target === e.target);
            if (sharedWithFriend) {
              hNodes.add(e.target);
              hEdges.add(e.id);
              hEdges.add(sharedWithFriend.id);
            }
          }
        }
        const affPct = friendNode && friendNode.kind === 'person' ? Math.round(friendNode.props.tasteAffinity * 100) : 0;
        text = `추천 경로 추론: 나와 입맛 궁합 ${affPct}%인 ${topFriend.name}님이 ${topFriend.visitCount}회 태깅한 ${p.areaLabel} ${p.category} 맛집`;
      } else if (p.tier === 'solo') {
        text = `나만의 맛집: 지인에게 공유하면 친구 태깅과 연결되어 공동 맛집 허브로 승화돼요`;
      } else {
        text = `방문예정: 다녀온 뒤 태깅하면 내 관계망에 정식으로 연결돼요`;
      }
    } else if (sel.kind === 'person' && !sel.props.isMe) {
      text = `${sel.label}님과의 관계: 나와 공동 맛집 ${sel.props.sharedWithMeCount}곳 공유 · 입맛 궁합 ${Math.round(sel.props.tasteAffinity * 100)}%`;
    }

    return { highlightNodes: hNodes, highlightEdges: hEdges, inferenceText: text };
  }, [selectedId, byId, linkEdges, graph.meId]);

  const toSvgCoords = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return { x: CX, y: CY };
    const rect = svg.getBoundingClientRect();
    const scale = Math.min(rect.width / W, rect.height / H);
    const offX = (rect.width - W * scale) / 2;
    const offY = (rect.height - H * scale) / 2;
    return {
      x: clamp((clientX - rect.left - offX) / scale, 56, W - 56),
      y: clamp((clientY - rect.top - offY) / scale, 48, H - 58),
    };
  };

  return (
    <div className="relative h-[54dvh] min-h-[390px] overflow-hidden rounded-3xl border border-line bg-surface shadow-float lg:h-[calc(100dvh-260px)] lg:min-h-[520px]">
      <svg
        ref={svgRef}
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="xMidYMid meet"
        role="img"
        aria-label="안 A: 중력 클러스터 별자리 지식그래프"
        className="block h-full w-full select-none touch-none"
        onPointerMove={(e) => {
          if (!dragNodeId) return;
          const pt = toSvgCoords(e.clientX, e.clientY);
          setOverrides((prev) => ({ ...prev, [dragNodeId]: pt }));
        }}
        onPointerUp={() => setDragNodeId(null)}
        onPointerCancel={() => setDragNodeId(null)}
      >
        {/* 1) 동네 클러스터 영역(Hull/Aura) — 선 대신 공간 영역으로 범주화 */}
        <g pointerEvents="none">
          {areaHulls.map((h) => (
            <g key={h.area}>
              <rect
                x={h.x}
                y={h.y}
                width={h.w}
                height={h.h}
                rx={36}
                fill={h.color.fill}
                stroke={h.color.stroke}
                strokeWidth={1.2}
                strokeDasharray="5 4"
              />
              <text x={h.x + 18} y={h.y + 20} fontSize={11} fontWeight="700" fill="var(--fg-muted)" opacity={0.85}>
                #{h.label}
              </text>
            </g>
          ))}
        </g>

        {/* 2) 사람 ↔ 맛집 신뢰 관계선 (곡선 베지어) */}
        <g>
          {linkEdges.map((e) => {
            const s = byId.get(e.source);
            const t = byId.get(e.target);
            if (!s || !t) return null;
            const on = !highlightNodes || highlightEdges.has(e.id);
            const mx = (s.x + t.x) / 2 + (t.y - s.y) * 0.08;
            const my = (s.y + t.y) / 2 - (t.x - s.x) * 0.08;
            const stroke = e.relation === 'tagged' ? 'var(--brand)' : 'var(--fg-muted)';
            const width = e.relation === 'tagged' ? clamp(1.3 + (e.props?.visitCount ?? 1) * 0.45, 1.4, 3.4) : 1.1;
            return (
              <path
                key={e.id}
                d={`M ${s.x} ${s.y} Q ${mx} ${my} ${t.x} ${t.y}`}
                fill="none"
                stroke={stroke}
                strokeWidth={on ? width : 1}
                strokeDasharray={e.relation === 'wants_to_go' ? '4 4' : undefined}
                strokeOpacity={on ? 0.78 : 0.11}
              />
            );
          })}
        </g>

        {/* 3) 사람 & 맛집 노드 (드래그 가능) */}
        <g>
          {nodes.map((n) => {
            const isSel = n.id === selectedId;
            const on = !highlightNodes || highlightNodes.has(n.id);
            const c = n.kind === 'place' ? tierColor(n.props.tier) : { fill: n.props.isMe ? 'var(--fg)' : 'var(--surface)', stroke: n.props.isMe ? 'var(--brand)' : 'var(--accent)' };
            return (
              <g
                key={n.id}
                transform={`translate(${n.x}, ${n.y})`}
                opacity={on ? 1 : 0.16}
                className={dragNodeId === n.id ? 'cursor-grabbing' : 'cursor-grab'}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
                  setDragNodeId(n.id);
                  onSelect(n.id);
                }}
              >
                {n.kind === 'place' && (n.props.tier === 'hub' || n.props.tier === 'shared') ? (
                  <circle r={n.r + 7} fill="var(--brand)" fillOpacity={0.14} stroke="var(--accent)" strokeWidth={1.1} strokeOpacity={0.5} />
                ) : null}
                {isSel ? <circle r={n.r + 5} fill="none" stroke="var(--brand)" strokeWidth={2.2} /> : null}
                <circle
                  r={n.r}
                  fill={c.fill}
                  stroke={c.stroke}
                  strokeWidth={n.kind === 'person' && n.props.isMe ? 3 : 1.8}
                  strokeDasharray={n.kind === 'place' && n.props.tier === 'planned' ? '3 2' : undefined}
                />
                <text
                  y={3.5}
                  textAnchor="middle"
                  fontSize={n.kind === 'person' ? 10.5 : 9}
                  fontWeight="700"
                  fill={n.kind === 'person' ? (n.props.isMe ? 'var(--bg)' : 'var(--fg)') : n.props.tier === 'planned' ? 'var(--fg-muted)' : '#ffffff'}
                >
                  {n.kind === 'person' ? n.label.slice(0, 3) : n.props.tier === 'planned' ? '예정' : `${n.props.totalTaggers}명`}
                </text>
                <text
                  y={n.r + 14}
                  textAnchor="middle"
                  fontSize={isSel ? 11.5 : 10.5}
                  fontWeight={isSel ? '700' : '600'}
                  fill="var(--fg)"
                  stroke="var(--surface)"
                  strokeWidth={3}
                  paintOrder="stroke"
                >
                  {n.label}
                </text>
                {n.kind === 'place' && isSel ? (
                  <text y={n.r + 27} textAnchor="middle" fontSize={9.5} fontWeight="600" fill="var(--brand)">
                    {PLACE_TIER_LABELS[n.props.tier]} · {n.props.category}
                  </text>
                ) : null}
              </g>
            );
          })}
        </g>
      </svg>

      {/* 상단 힌트 */}
      <div className="pointer-events-none absolute left-3 top-3 rounded-full border border-line bg-surface/90 px-3 py-1 text-[11px] font-semibold text-ink-muted backdrop-blur">
        안 A · 별자리 클러스터 <span className="text-ink">(노드를 드래그해 볼 수 있어요)</span>
      </div>

      {/* 하단 추론 경로 설명 배너 */}
      {inferenceText ? (
        <div className="pointer-events-none absolute inset-x-3 bottom-3 rounded-2xl border border-brand/35 bg-surface/95 px-3.5 py-2 text-xs font-semibold text-ink shadow-float backdrop-blur">
          <span className="mr-1.5 rounded bg-brand-soft px-1.5 py-0.5 font-mono text-[10px] font-bold text-brand">INFERENCE</span>
          {inferenceText}
        </div>
      ) : null}
    </div>
  );
}
