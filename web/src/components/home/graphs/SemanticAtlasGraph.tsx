'use client';
// 안 D: 시맨틱 아틀라스 — 취향 중력장 & 실시간 승화 시뮬레이터 (Semantic Atlas)
// - 동네 클러스터를 딱딱한 사각형 대신 부드러운 유기적 그라데이션 성운(Nebula)으로 표현한다.
// - 지인 노드는 입맛 궁합 DNA 링 + 관계 범주(직장동료/대학동기/동네친구)를,
//   맛집 노드는 인정한 지인 이니셜 배지 + 승화 허브 광채를 표시한다.
// - 상황 범주(#해장/#회식/#데이트/#혼밥/#2차) 필터와 '실시간 공동 맛집 승격 체험'을 지원한다.
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  PLACE_TIER_LABELS,
  type OntologyEdge,
  type OntologyGraph,
  type OntologyNode,
  type PersonNode,
  type PlaceNode,
} from '@/domain/ontology';

const W = 1040;
const H = 640;
const CX = W / 2;
const CY = H / 2;

const NEBULA_STOPS = [
  { id: 'neb-0', color: '#f2b84b', stroke: 'rgba(242,184,75,0.28)' },
  { id: 'neb-1', color: '#ff6b4a', stroke: 'rgba(255,107,74,0.26)' },
  { id: 'neb-2', color: '#60a5fa', stroke: 'rgba(96,165,250,0.26)' },
  { id: 'neb-3', color: '#4ade80', stroke: 'rgba(74,222,128,0.25)' },
  { id: 'neb-4', color: '#c084fc', stroke: 'rgba(192,132,252,0.25)' },
];

function clamp(v: number, min: number, max: number) {
  return Math.min(max, Math.max(min, v));
}

type AtlasNode = (PersonNode | PlaceNode) & { x: number; y: number; vx: number; vy: number; r: number };

function computeAtlasLayout(nodes: OntologyNode[], edges: OntologyEdge[]): AtlasNode[] {
  const core = nodes.filter((n): n is PersonNode | PlaceNode => n.kind === 'person' || n.kind === 'place');
  const areas = [...new Set(core.filter((n): n is PlaceNode => n.kind === 'place').map((p) => p.props.area))].sort();

  const areaAnchor = new Map<string, { x: number; y: number }>();
  areas.forEach((a, i) => {
    const angle = -Math.PI * 0.78 + (i / Math.max(1, areas.length)) * Math.PI * 2;
    const rx = areas.length <= 2 ? 210 : 295;
    const ry = areas.length <= 2 ? 125 : 182;
    areaAnchor.set(a, { x: CX + Math.cos(angle) * rx, y: CY + Math.sin(angle) * ry });
  });

  const sim: AtlasNode[] = core.map((n, idx) => {
    if (n.kind === 'person') {
      if (n.props.isMe) return { ...n, x: CX, y: CY, vx: 0, vy: 0, r: 26 };
      const a = -Math.PI / 2 + ((idx + 0.5) / 5) * Math.PI * 2;
      const dist = 165 - n.props.tasteAffinity * 42;
      return { ...n, x: CX + Math.cos(a) * dist, y: CY + Math.sin(a) * dist * 0.85, vx: 0, vy: 0, r: 21 };
    }
    const anchor = areaAnchor.get(n.props.area) ?? { x: CX, y: CY };
    const a = (idx * 2.399) % (Math.PI * 2);
    const isHub = n.props.tier === 'hub' || n.props.tier === 'shared';
    const spread = isHub ? 38 : 78;
    const r = n.props.tier === 'hub' ? 24 : n.props.tier === 'shared' ? 20 : n.props.tier === 'planned' ? 13 : 16;
    return { ...n, x: anchor.x + Math.cos(a) * spread, y: anchor.y + Math.sin(a) * spread, vx: 0, vy: 0, r };
  });

  const byId = new Map(sim.map((n) => [n.id, n]));
  const linkEdges = edges.filter((e) => (e.relation === 'tagged' || e.relation === 'wants_to_go') && byId.has(e.source) && byId.has(e.target));

  for (let step = 0; step < 72; step++) {
    for (let i = 0; i < sim.length; i++) {
      for (let j = i + 1; j < sim.length; j++) {
        const a = sim[i];
        const b = sim[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy) || 0.1;
        const minDist = a.r + b.r + 58;
        if (d < minDist) {
          const f = ((minDist - d) / d) * 0.25;
          a.vx -= dx * f;
          a.vy -= dy * f;
          b.vx += dx * f;
          b.vy += dy * f;
        }
      }
    }
    for (const e of linkEdges) {
      const a = byId.get(e.source)!;
      const b = byId.get(e.target)!;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy) || 0.1;
      const ideal = e.relation === 'tagged' ? 145 : 190;
      const f = ((d - ideal) / d) * 0.04;
      a.vx += dx * f;
      a.vy += dy * f;
      b.vx -= dx * f;
      b.vy -= dy * f;
    }
    for (const n of sim) {
      if (n.kind === 'place') {
        const anchor = areaAnchor.get(n.props.area) ?? { x: CX, y: CY };
        n.vx += (anchor.x - n.x) * (n.props.tier === 'hub' ? 0.055 : 0.095);
        n.vy += (anchor.y - n.y) * (n.props.tier === 'hub' ? 0.055 : 0.095);
        if (n.props.tier === 'hub') {
          n.vx += (CX - n.x) * 0.045;
          n.vy += (CY - n.y) * 0.045;
        }
      } else if (n.props.isMe) {
        n.vx += (CX - n.x) * 0.22;
        n.vy += (CY - n.y) * 0.22;
      } else {
        n.vx += (CX - n.x) * 0.03;
        n.vy += (CY - n.y) * 0.03;
      }
      n.vx *= 0.72;
      n.vy *= 0.72;
      n.x = clamp(n.x + n.vx, 78, W - 78);
      n.y = clamp(n.y + n.vy, 72, H - 86);
    }
  }

  return sim.map((n) => ({ ...n, x: Number(n.x.toFixed(1)), y: Number(n.y.toFixed(1)) }));
}

export function SemanticAtlasGraph({
  graph,
  visibleNodes,
  visibleEdges,
  selectedId,
  onSelect,
  onPromotePlace,
}: {
  graph: OntologyGraph;
  visibleNodes: OntologyNode[];
  visibleEdges: OntologyEdge[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onPromotePlace: (placeId: string, placeName: string) => void;
}) {
  const [occasionFilter, setOccasionFilter] = useState<string | null>(null);
  const [circleFilter, setCircleFilter] = useState<string | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [overrides, setOverrides] = useState<Record<string, { x: number; y: number }>>({});
  const [dragNodeId, setDragNodeId] = useState<string | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const baseNodes = useMemo(() => computeAtlasLayout(visibleNodes, visibleEdges), [visibleNodes, visibleEdges]);
  useEffect(() => {
    setOverrides({});
  }, [baseNodes]);

  const nodes = useMemo(
    () => baseNodes.map((n) => (overrides[n.id] ? { ...n, ...overrides[n.id] } : n)),
    [baseNodes, overrides],
  );
  const byId = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);
  const linkEdges = useMemo(
    () => visibleEdges.filter((e) => (e.relation === 'tagged' || e.relation === 'wants_to_go') && byId.has(e.source) && byId.has(e.target)),
    [visibleEdges, byId],
  );

  // 사용 가능한 상황 범주 & 관계 범주 추출
  const allOccasions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const n of nodes) {
      if (n.kind !== 'place') continue;
      for (const o of n.props.occasions) counts.set(o, (counts.get(o) ?? 0) + 1);
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([k]) => k);
  }, [nodes]);

  const allCircles = useMemo(() => {
    const set = new Set<string>();
    for (const n of nodes) {
      if (n.kind === 'person' && !n.props.isMe && n.props.circle) set.add(n.props.circle);
    }
    return [...set];
  }, [nodes]);

  // 유기적 동네 성운(Nebula) 중심·반경 계산
  const nebulae = useMemo(() => {
    const groups = new Map<string, { label: string; pts: Array<{ x: number; y: number }> }>();
    for (const n of nodes) {
      if (n.kind !== 'place') continue;
      const g = groups.get(n.props.area) ?? { label: n.props.areaLabel.replace(/^수원\s+/, ''), pts: [] };
      g.pts.push({ x: n.x, y: n.y });
      groups.set(n.props.area, g);
    }
    return [...groups.entries()].map(([area, g], idx) => {
      const cx = g.pts.reduce((s, p) => s + p.x, 0) / g.pts.length;
      const cy = g.pts.reduce((s, p) => s + p.y, 0) / g.pts.length;
      let maxDx = 70;
      let maxDy = 56;
      for (const p of g.pts) {
        maxDx = Math.max(maxDx, Math.abs(p.x - cx) + 64);
        maxDy = Math.max(maxDy, Math.abs(p.y - cy) + 54);
      }
      return {
        area,
        label: g.label,
        cx,
        cy,
        rx: maxDx,
        ry: maxDy,
        style: NEBULA_STOPS[idx % NEBULA_STOPS.length],
      };
    });
  }, [nodes]);

  // 시맨틱 필터 + 포커스(호버 우선, 없으면 선택) 기반 하이라이트 계산
  const focusId = hoveredId ?? selectedId;
  const { activeNodeSet, activeEdgeSet, proofChain, promotableTarget } = useMemo(() => {
    const hasFilter = Boolean(occasionFilter || circleFilter);
    const matchingNodes = new Set<string>();
    const matchingEdges = new Set<string>();

    if (hasFilter) {
      const matchedPersons = new Set<string>([graph.meId]);
      if (circleFilter) {
        for (const n of nodes) {
          if (n.kind === 'person' && n.props.circle === circleFilter) matchedPersons.add(n.id);
        }
      }
      for (const n of nodes) {
        if (n.kind !== 'place') continue;
        const okOcc = !occasionFilter || n.props.occasions.includes(occasionFilter);
        const okCircle =
          !circleFilter ||
          linkEdges.some((e) => e.target === n.id && e.relation === 'tagged' && matchedPersons.has(e.source) && e.source !== graph.meId);
        if (okOcc && okCircle) {
          matchingNodes.add(n.id);
          for (const e of linkEdges) {
            if (e.target === n.id && (!circleFilter || matchedPersons.has(e.source))) {
              matchingEdges.add(e.id);
              matchingNodes.add(e.source);
            }
          }
        }
      }
    }

    let proof: { title: string; body: string; badges: string[] } | null = null;
    let promote: { placeId: string; name: string } | null = null;

    if (focusId && byId.has(focusId)) {
      const sel = byId.get(focusId)!;
      if (!hasFilter) {
        matchingNodes.add(focusId);
        for (const e of linkEdges) {
          if (e.source === focusId || e.target === focusId) {
            matchingEdges.add(e.id);
            matchingNodes.add(e.source);
            matchingNodes.add(e.target);
          }
        }
      }

      if (sel.kind === 'place') {
        const p = sel.props;
        if (p.tier === 'hub' || p.tier === 'shared') {
          const believers = ['나', ...p.friendTaggers.map((f) => f.name)].join(' · ');
          proof = {
            title: `공동 맛집 승화 완료 (${p.totalTaggers}명 인정 · 총 ${p.totalVisits}회)`,
            body: `${believers}의 태깅이 모여 ${p.areaLabel} 대표 ${p.category} 허브가 되었어요.`,
            badges: p.occasions.map((o) => `#${o}`),
          };
        } else if (p.tier === 'friend' && p.friendTaggers.length > 0) {
          const top = [...p.friendTaggers].sort((a, b) => b.visitCount - a.visitCount)[0];
          const fNodeId = `person:${top.userId}`;
          const fNode = byId.get(fNodeId);
          // 2-hop 입맛 궁합 증명 경로 하이라이트
          if (!hasFilter) {
            matchingNodes.add(graph.meId);
            for (const e of linkEdges) {
              if (e.source === graph.meId) {
                const pair = linkEdges.find((e2) => e2.source === fNodeId && e2.target === e.target);
                if (pair) {
                  matchingNodes.add(e.target);
                  matchingEdges.add(e.id);
                  matchingEdges.add(pair.id);
                }
              }
            }
          }
          const aff = fNode && fNode.kind === 'person' ? Math.round(fNode.props.tasteAffinity * 100) : 0;
          const quote = top.memo ? ` “${top.memo}”` : '';
          proof = {
            title: `입맛 궁합 ${aff}% ${top.name}님 외 ${p.friendTaggers.length - 1}명 추천`,
            body: `나와 취향이 겹치는 지인이 ${top.visitCount}회 인정한 집이에요.${quote}`,
            badges: p.occasions.map((o) => `#${o}`),
          };
          promote = { placeId: p.placeId, name: sel.label };
        } else if (p.tier === 'solo') {
          proof = {
            title: `나만의 숨은 맛집 (${Math.max(1, p.myVisitCount)}회 태깅)`,
            body: `지인에게 공유해 친구도 태깅하면 우리 네트워크의 공동 맛집 허브로 승격돼요.`,
            badges: p.occasions.map((o) => `#${o}`),
          };
        } else {
          proof = {
            title: `방문예정 리스트`,
            body: `실제로 방문하고 태깅하면 내 관계망에 연결돼요.`,
            badges: p.occasions.map((o) => `#${o}`),
          };
          promote = { placeId: p.placeId, name: sel.label };
        }
      } else if (sel.kind === 'person' && !sel.props.isMe) {
        const aff = Math.round(sel.props.tasteAffinity * 100);
        const hiddenCount = linkEdges.filter(
          (e) =>
            e.source === sel.id &&
            e.relation === 'tagged' &&
            !linkEdges.some((me) => me.source === graph.meId && me.target === e.target && me.relation === 'tagged'),
        ).length;
        proof = {
          title: `${sel.label} (${sel.props.circle ?? '지인'}) · 입맛 궁합 ${aff}%`,
          body: `나와 공동 맛집 ${sel.props.sharedWithMeCount}곳이 겹쳐요. 이 친구만 아는 미방문 맛집이 ${hiddenCount}곳 있어요.`,
          badges: [`공동 ${sel.props.sharedWithMeCount}곳`, `발견 ${hiddenCount}곳`],
        };
      }
    }

    return {
      activeNodeSet: hasFilter || focusId ? matchingNodes : null,
      activeEdgeSet: matchingEdges,
      proofChain: proof,
      promotableTarget: promote,
    };
  }, [occasionFilter, circleFilter, focusId, nodes, byId, linkEdges, graph.meId]);

  const toSvgCoords = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return { x: CX, y: CY };
    const rect = svg.getBoundingClientRect();
    const scale = Math.min(rect.width / W, rect.height / H);
    const offX = (rect.width - W * scale) / 2;
    const offY = (rect.height - H * scale) / 2;
    return {
      x: clamp((clientX - rect.left - offX) / scale, 64, W - 64),
      y: clamp((clientY - rect.top - offY) / scale, 64, H - 80),
    };
  };

  return (
    <div className="relative flex h-[60dvh] min-h-[460px] flex-col overflow-hidden rounded-3xl border border-line bg-surface shadow-float lg:h-[calc(100dvh-250px)] lg:min-h-[560px]">
      {/* 상단 시맨틱 멀티-축 필터 바 (상황 범주 × 관계 범주) */}
      <div className="z-10 flex flex-wrap items-center justify-between gap-2 border-b border-line/70 bg-surface/90 px-3.5 py-2 backdrop-blur">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-ink-muted">상황</span>
          {allOccasions.map((occ) => {
            const on = occasionFilter === occ;
            return (
              <button
                key={occ}
                type="button"
                onClick={() => setOccasionFilter(on ? null : occ)}
                className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold transition ${
                  on ? 'border-brand bg-brand text-brand-ink' : 'border-line bg-surface-2/70 text-ink-muted hover:border-brand/50 hover:text-ink'
                }`}
              >
                #{occ}
              </button>
            );
          })}
        </div>
        {allCircles.length > 0 ? (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-ink-muted">관계</span>
            {allCircles.map((c) => {
              const on = circleFilter === c;
              return (
                <button
                  key={c}
                  type="button"
                  onClick={() => setCircleFilter(on ? null : c)}
                  className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold transition ${
                    on ? 'border-accent bg-accent text-accent-ink' : 'border-line bg-surface-2/70 text-ink-muted hover:border-accent/50 hover:text-ink'
                  }`}
                >
                  {c}
                </button>
              );
            })}
          </div>
        ) : null}
      </div>

      {/* 메인 유기적 아틀라스 SVG */}
      <div className="relative flex-1 overflow-hidden">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${W} ${H}`}
          preserveAspectRatio="xMidYMid meet"
          role="img"
          aria-label="안 D: 시맨틱 아틀라스 지식그래프"
          className="block h-full w-full select-none touch-none"
          onPointerMove={(e) => {
            if (!dragNodeId) return;
            const pt = toSvgCoords(e.clientX, e.clientY);
            setOverrides((prev) => ({ ...prev, [dragNodeId]: pt }));
          }}
          onPointerUp={() => setDragNodeId(null)}
          onPointerCancel={() => setDragNodeId(null)}
        >
          <defs>
            {NEBULA_STOPS.map((st) => (
              <radialGradient key={st.id} id={st.id} cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor={st.color} stopOpacity="0.16" />
                <stop offset="68%" stopColor={st.color} stopOpacity="0.06" />
                <stop offset="100%" stopColor={st.color} stopOpacity="0" />
              </radialGradient>
            ))}
            <radialGradient id="hub-beacon" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#f2b84b" stopOpacity="0.34" />
              <stop offset="65%" stopColor="#ff6b4a" stopOpacity="0.12" />
              <stop offset="100%" stopColor="#ff6b4a" stopOpacity="0" />
            </radialGradient>
          </defs>

          {/* 1) 유기적 동네 성운(Nebula) */}
          <g pointerEvents="none">
            {nebulae.map((nb) => (
              <g key={nb.area}>
                <ellipse cx={nb.cx} cy={nb.cy} rx={nb.rx * 1.12} ry={nb.ry * 1.12} fill={`url(#${nb.style.id})`} />
                <ellipse
                  cx={nb.cx}
                  cy={nb.cy}
                  rx={nb.rx * 0.92}
                  ry={nb.ry * 0.92}
                  fill="none"
                  stroke={nb.style.stroke}
                  strokeWidth={1}
                  strokeDasharray="3 5"
                />
                <text
                  x={nb.cx}
                  y={nb.cy - nb.ry * 0.82}
                  textAnchor="middle"
                  fontSize={10.5}
                  fontWeight="700"
                  letterSpacing="0.06em"
                  fill="var(--fg-muted)"
                  opacity={0.78}
                >
                  {nb.label}
                </text>
              </g>
            ))}
          </g>

          {/* 2) 실크 곡선 관계선 (공동=골드 실선, 미방문 추천=코랄 점선) */}
          <g>
            {linkEdges.map((e) => {
              const s = byId.get(e.source);
              const t = byId.get(e.target);
              if (!s || !t) return null;
              const on = !activeNodeSet || activeEdgeSet.has(e.id);
              const targetPlace = t.kind === 'place' ? t : null;
              const isDiscovery = targetPlace && targetPlace.props.tier === 'friend';
              const isHubLink = targetPlace && (targetPlace.props.tier === 'hub' || targetPlace.props.tier === 'shared');
              const dx = t.x - s.x;
              const dy = t.y - s.y;
              const cx1 = (s.x + t.x) / 2 + dy * 0.11;
              const cy1 = (s.y + t.y) / 2 - dx * 0.11;
              const stroke = isDiscovery ? 'var(--accent)' : e.relation === 'wants_to_go' ? 'var(--fg-muted)' : 'var(--brand)';
              const width = isHubLink ? clamp(1.8 + (e.props?.visitCount ?? 1) * 0.45, 2, 3.8) : isDiscovery ? 1.8 : 1.3;
              return (
                <path
                  key={e.id}
                  d={`M ${s.x} ${s.y} Q ${cx1} ${cy1} ${t.x} ${t.y}`}
                  fill="none"
                  stroke={stroke}
                  strokeWidth={on ? width : 0.9}
                  strokeDasharray={isDiscovery ? '6 4' : e.relation === 'wants_to_go' ? '3 4' : undefined}
                  strokeLinecap="round"
                  strokeOpacity={on ? (isHubLink ? 0.85 : 0.72) : 0.08}
                />
              );
            })}
          </g>

          {/* 3) 리치 시맨틱 노드 (지인 Taste-DNA 링 / 맛집 허브 비컨 + 이니셜 스택) */}
          <g>
            {nodes.map((n) => {
              const isSel = n.id === selectedId;
              const on = !activeNodeSet || activeNodeSet.has(n.id);

              if (n.kind === 'person') {
                const isMe = n.props.isMe;
                const arcR = n.r + 5;
                const circ = 2 * Math.PI * arcR;
                const dashLen = circ * clamp(n.props.tasteAffinity, 0.08, 1);
                return (
                  <g
                    key={n.id}
                    transform={`translate(${n.x}, ${n.y})`}
                    opacity={on ? 1 : 0.14}
                    className={dragNodeId === n.id ? 'cursor-grabbing' : 'cursor-grab'}
                    onMouseEnter={() => setHoveredId(n.id)}
                    onMouseLeave={() => setHoveredId(null)}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
                      setDragNodeId(n.id);
                      onSelect(n.id);
                    }}
                  >
                    {/* 입맛 궁합 DNA 링 */}
                    {!isMe ? (
                      <>
                        <circle r={arcR} fill="none" stroke="var(--border)" strokeWidth={2.5} />
                        <circle
                          r={arcR}
                          fill="none"
                          stroke="var(--accent)"
                          strokeWidth={2.5}
                          strokeLinecap="round"
                          strokeDasharray={`${dashLen} ${circ}`}
                          transform="rotate(-90)"
                        />
                      </>
                    ) : (
                      <circle r={n.r + 7} fill="none" stroke="var(--brand)" strokeWidth={1.4} strokeDasharray="3 3" strokeOpacity={0.7} />
                    )}
                    {isSel ? <circle r={n.r + 10} fill="none" stroke="var(--brand)" strokeWidth={2} /> : null}
                    <circle r={n.r} fill={isMe ? 'var(--fg)' : 'var(--surface)'} stroke={isMe ? 'var(--brand)' : 'var(--fg-muted)'} strokeWidth={isMe ? 2.5 : 1.4} />
                    <text y={3.5} textAnchor="middle" fontSize={isMe ? 12 : 11} fontWeight="800" fill={isMe ? 'var(--bg)' : 'var(--fg)'}>
                      {n.label}
                    </text>
                    <text y={n.r + 18} textAnchor="middle" fontSize={9.5} fontWeight="700" fill={isMe ? 'var(--brand)' : 'var(--accent)'}>
                      {isMe ? 'MY HUB' : `${n.props.circle ?? '지인'} · ${Math.round(n.props.tasteAffinity * 100)}%`}
                    </text>
                  </g>
                );
              }

              // 맛집 노드
              const p = n.props;
              const isHub = p.tier === 'hub' || p.tier === 'shared';
              const isFriendOnly = p.tier === 'friend';
              const isPlanned = p.tier === 'planned';
              const fill = p.tier === 'hub' ? 'var(--accent)' : isHub || p.tier === 'solo' ? 'var(--brand)' : isFriendOnly ? 'var(--surface)' : 'var(--surface)';
              const stroke = isFriendOnly ? 'var(--accent)' : isPlanned ? 'var(--fg-muted)' : 'var(--surface)';
              const believers = [
                ...(p.myTagged ? ['나'] : []),
                ...p.friendTaggers.map((f) => f.name.slice(0, 1)),
              ].slice(0, 4);

              return (
                <g
                  key={n.id}
                  transform={`translate(${n.x}, ${n.y})`}
                  opacity={on ? 1 : 0.14}
                  className={dragNodeId === n.id ? 'cursor-grabbing' : 'cursor-grab'}
                  onMouseEnter={() => setHoveredId(n.id)}
                  onMouseLeave={() => setHoveredId(null)}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
                    setDragNodeId(n.id);
                    onSelect(n.id);
                  }}
                >
                  {/* 공동 맛집 허브 광채 비컨 */}
                  {isHub ? <circle r={n.r * 2.15} fill="url(#hub-beacon)" pointerEvents="none" /> : null}
                  {isSel ? <circle r={n.r + 6} fill="none" stroke="var(--brand)" strokeWidth={2.3} /> : null}
                  <circle
                    r={n.r}
                    fill={fill}
                    stroke={stroke}
                    strokeWidth={isFriendOnly ? 2.4 : 1.8}
                    strokeDasharray={isPlanned ? '3 2.5' : isFriendOnly ? '4 2' : undefined}
                  />
                  {/* 내부 카운트 / 상태 */}
                  <text
                    y={3.5}
                    textAnchor="middle"
                    fontSize={isHub ? 11 : 9.5}
                    fontWeight="800"
                    fill={isFriendOnly ? 'var(--accent)' : isPlanned ? 'var(--fg-muted)' : '#ffffff'}
                  >
                    {isPlanned ? '예정' : isFriendOnly ? '추천' : `${p.totalTaggers}명`}
                  </text>

                  {/* 노드에 도킹된 지인 이니셜 미니 아바타 (공동 맛집 승화 시각화) */}
                  {believers.length >= 2 ? (
                    <g transform={`translate(0, ${-n.r - 4})`}>
                      {believers.map((ch, idx) => {
                        const bx = (idx - (believers.length - 1) / 2) * 13;
                        return (
                          <g key={`${ch}-${idx}`} transform={`translate(${bx}, 0)`}>
                            <circle r={6.5} fill={ch === '나' ? 'var(--fg)' : 'var(--surface)'} stroke="var(--brand)" strokeWidth={1.1} />
                            <text y={2.5} textAnchor="middle" fontSize={7.5} fontWeight="700" fill={ch === '나' ? 'var(--bg)' : 'var(--fg)'}>
                              {ch}
                            </text>
                          </g>
                        );
                      })}
                    </g>
                  ) : null}

                  {/* 상호명 + 범주 태그 */}
                  <text
                    y={n.r + 14}
                    textAnchor="middle"
                    fontSize={isSel || isHub ? 11.5 : 10.5}
                    fontWeight={isSel || isHub ? '700' : '600'}
                    fill="var(--fg)"
                    stroke="var(--surface)"
                    strokeWidth={3.2}
                    paintOrder="stroke"
                  >
                    {n.label}
                  </text>
                  {isSel ? (
                    <text y={n.r + 27} textAnchor="middle" fontSize={9.5} fontWeight="700" fill="var(--brand)">
                      {PLACE_TIER_LABELS[p.tier]} · {p.category}
                    </text>
                  ) : null}
                </g>
              );
            })}
          </g>
        </svg>

        {/* 하단 추론 카드 + 원클릭 공동 맛집 승격 체험 버튼 */}
        {proofChain ? (
          <div className="absolute inset-x-3 bottom-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-brand/35 bg-surface/95 px-4 py-2.5 shadow-float backdrop-blur">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="rounded bg-brand-soft px-1.5 py-0.5 font-mono text-[10px] font-bold text-brand">REASONING</span>
                <span className="text-xs font-bold text-ink">{proofChain.title}</span>
                {proofChain.badges.map((b) => (
                  <span key={b} className="rounded-full bg-surface-2 px-2 py-0.5 text-[10px] font-semibold text-ink-muted">
                    {b}
                  </span>
                ))}
              </div>
              <p className="mt-0.5 truncate text-xs text-ink-muted">{proofChain.body}</p>
            </div>
            {promotableTarget ? (
              <button
                type="button"
                onClick={() => onPromotePlace(promotableTarget.placeId, promotableTarget.name)}
                className="shrink-0 rounded-full bg-brand px-3.5 py-1.5 text-xs font-bold text-brand-ink shadow-sm transition hover:bg-brand-strong"
              >
                + 나도 태깅해 공동 맛집 승격
              </button>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}
