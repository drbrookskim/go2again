'use client';
// 안 C: 승화 궤도 그래프 + 온톨로지 트리플 문장 (Ascension Orbit)
// - 중심 코어 = 공동 맛집 허브 / 1궤도 = 지인(입맛 궁합 순) / 2궤도 = 나만의 맛집 & 다음 가볼 곳 / 3궤도 = 방문예정
// - 하단에 선택 개체의 온톨로지 트리플 문장을 자연어로 표시한다.
import { useMemo } from 'react';
import {
  PLACE_TIER_LABELS,
  type OntologyEdge,
  type OntologyNode,
  type PersonNode,
  type PlaceNode,
} from '@/domain/ontology';

const W = 980;
const H = 600;
const CX = W / 2;
const CY = H / 2 - 12;

type OrbitNode = (PersonNode | PlaceNode) & { x: number; y: number; r: number };

export function OrbitGraph({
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
  const { placed, byId, linkEdges } = useMemo(() => {
    const persons = visibleNodes.filter((n): n is PersonNode => n.kind === 'person');
    const places = visibleNodes.filter((n): n is PlaceNode => n.kind === 'place');

    const core = places.filter((p) => p.props.tier === 'hub' || p.props.tier === 'shared');
    const orbit1 = persons.sort((a, b) => (a.props.isMe ? -1 : b.props.isMe ? 1 : b.props.tasteAffinity - a.props.tasteAffinity));
    const orbit2 = places.filter((p) => p.props.tier === 'solo' || p.props.tier === 'friend');
    const orbit3 = places.filter((p) => p.props.tier === 'planned');

    const out: OrbitNode[] = [];

    // Core (공동 맛집 허브)
    core.forEach((n, i) => {
      const rCore = core.length <= 1 ? 0 : 54;
      const a = -Math.PI / 2 + (i / Math.max(1, core.length)) * Math.PI * 2;
      out.push({
        ...n,
        x: CX + Math.cos(a) * rCore,
        y: CY + Math.sin(a) * rCore,
        r: n.props.tier === 'hub' ? 21 : 17,
      });
    });

    // Orbit 1 (나 + 지인 위성, 궁합이 높을수록 코어에 더 가깝게)
    orbit1.forEach((n, i) => {
      const a = -Math.PI / 2 + 0.25 + (i / Math.max(1, orbit1.length)) * Math.PI * 2;
      const dist = n.props.isMe ? 122 : 148 - n.props.tasteAffinity * 28;
      out.push({
        ...n,
        x: CX + Math.cos(a) * dist * 1.18,
        y: CY + Math.sin(a) * dist * 0.92,
        r: n.props.isMe ? 21 : 17,
      });
    });

    // Orbit 2 (나만의 맛집 + 다음 가볼 곳)
    orbit2.forEach((n, i) => {
      const a = -Math.PI / 2 + 0.12 + (i / Math.max(1, orbit2.length)) * Math.PI * 2;
      out.push({
        ...n,
        x: CX + Math.cos(a) * 280,
        y: CY + Math.sin(a) * 195,
        r: 14,
      });
    });

    // Orbit 3 (방문예정)
    orbit3.forEach((n, i) => {
      const a = Math.PI * 0.15 + (i / Math.max(1, orbit3.length)) * Math.PI * 0.7;
      out.push({
        ...n,
        x: CX + Math.cos(a) * 385,
        y: CY + Math.sin(a) * 242,
        r: 12,
      });
    });

    const map = new Map(out.map((n) => [n.id, n]));
    const edges = visibleEdges.filter((e) => (e.relation === 'tagged' || e.relation === 'wants_to_go') && map.has(e.source) && map.has(e.target));
    return { placed: out, byId: map, linkEdges: edges };
  }, [visibleNodes, visibleEdges]);

  const { activeSet, activeEdges, triples } = useMemo(() => {
    if (!selectedId || !byId.has(selectedId)) {
      return { activeSet: null as Set<string> | null, activeEdges: new Set<string>(), triples: [] as string[] };
    }
    const sel = byId.get(selectedId)!;
    const nSet = new Set<string>([selectedId]);
    const eSet = new Set<string>();
    for (const e of linkEdges) {
      if (e.source === selectedId || e.target === selectedId) {
        eSet.add(e.id);
        nSet.add(e.source);
        nSet.add(e.target);
      }
    }

    const lines: string[] = [];
    if (sel.kind === 'place') {
      const p = sel.props;
      if (p.myTagged) lines.push(`(나) —[${Math.max(1, p.myVisitCount)}회 태깅]→ (${sel.label})`);
      for (const f of p.friendTaggers.slice(0, 2)) {
        lines.push(`(${f.name}) —[${f.visitCount}회 태깅]→ (${sel.label})`);
      }
      if (p.myPlanned) lines.push(`(나) —[방문예정]→ (${sel.label})`);
      lines.push(`(${sel.label}) —[범주]→ (${p.areaLabel} · ${p.category} · ${PLACE_TIER_LABELS[p.tier]})`);
    } else {
      lines.push(`(${sel.label}) —[태깅]→ (${sel.props.taggedPlaceCount}곳)`);
      if (!sel.props.isMe) {
        lines.push(`(나) ↔[공동 맛집 ${sel.props.sharedWithMeCount}곳 · 궁합 ${Math.round(sel.props.tasteAffinity * 100)}%]↔ (${sel.label})`);
      }
    }

    return { activeSet: nSet, activeEdges: eSet, triples: lines };
  }, [selectedId, byId, linkEdges]);

  return (
    <div className="relative h-[54dvh] min-h-[390px] overflow-hidden rounded-3xl border border-line bg-surface shadow-float lg:h-[calc(100dvh-260px)] lg:min-h-[520px]">
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid meet" role="img" aria-label="안 C: 승화 궤도 지식그래프" className="block h-full w-full select-none">
        {/* 동심 승화 궤도 가이드 */}
        <g pointerEvents="none" fill="none">
          <ellipse cx={CX} cy={CY} rx={86} ry={76} fill="var(--brand)" fillOpacity={0.07} stroke="var(--brand)" strokeOpacity={0.35} strokeWidth={1.2} />
          <ellipse cx={CX} cy={CY} rx={176} ry={136} stroke="var(--border)" strokeDasharray="4 4" strokeWidth={1.1} />
          <ellipse cx={CX} cy={CY} rx={290} ry={204} stroke="var(--border)" strokeDasharray="4 4" strokeWidth={1.1} />
          <ellipse cx={CX} cy={CY} rx={400} ry={252} stroke="var(--border)" strokeDasharray="2 5" strokeWidth={1} />
          <text x={CX} y={CY - 82} textAnchor="middle" fontSize={9.5} fontWeight="700" fill="var(--brand)">
            CORE · 공동 맛집 허브
          </text>
          <text x={CX} y={CY - 142} textAnchor="middle" fontSize={9.5} fontWeight="600" fill="var(--fg-muted)">
            ORBIT 1 · 연결된 지인
          </text>
          <text x={CX} y={CY - 210} textAnchor="middle" fontSize={9.5} fontWeight="600" fill="var(--fg-muted)">
            ORBIT 2 · 나만의 맛집 &amp; 다음 가볼 곳
          </text>
        </g>

        {/* 연결선 */}
        <g>
          {linkEdges.map((e) => {
            const s = byId.get(e.source);
            const t = byId.get(e.target);
            if (!s || !t) return null;
            const on = !activeSet || activeEdges.has(e.id);
            return (
              <line
                key={e.id}
                x1={s.x}
                y1={s.y}
                x2={t.x}
                y2={t.y}
                stroke={e.relation === 'tagged' ? 'var(--brand)' : 'var(--fg-muted)'}
                strokeWidth={on ? 1.8 : 1}
                strokeDasharray={e.relation === 'wants_to_go' ? '4 4' : undefined}
                strokeOpacity={on ? 0.72 : 0.1}
              />
            );
          })}
        </g>

        {/* 노드 */}
        <g>
          {placed.map((n) => {
            const isSel = n.id === selectedId;
            const on = !activeSet || activeSet.has(n.id);
            const isPerson = n.kind === 'person';
            const fill = isPerson
              ? n.props.isMe
                ? 'var(--fg)'
                : 'var(--surface)'
              : n.props.tier === 'hub'
                ? 'var(--accent)'
                : n.props.tier === 'planned'
                  ? 'var(--surface)'
                  : 'var(--brand)';
            const stroke = isPerson ? (n.props.isMe ? 'var(--brand)' : 'var(--accent)') : n.props.tier === 'planned' ? 'var(--fg-muted)' : 'var(--surface)';
            return (
              <g
                key={n.id}
                transform={`translate(${n.x}, ${n.y})`}
                opacity={on ? 1 : 0.16}
                className="cursor-pointer"
                onClick={() => onSelect(n.id)}
              >
                {isSel ? <circle r={n.r + 5} fill="none" stroke="var(--brand)" strokeWidth={2.2} /> : null}
                <circle
                  r={n.r}
                  fill={fill}
                  stroke={stroke}
                  strokeWidth={2}
                  strokeDasharray={!isPerson && n.props.tier === 'planned' ? '3 2' : undefined}
                />
                <text
                  y={3.5}
                  textAnchor="middle"
                  fontSize={isPerson ? 10 : 9}
                  fontWeight="700"
                  fill={isPerson ? (n.props.isMe ? 'var(--bg)' : 'var(--fg)') : n.props.tier === 'planned' ? 'var(--fg-muted)' : '#ffffff'}
                >
                  {isPerson ? n.label.slice(0, 3) : n.props.tier === 'planned' ? '예정' : `${n.props.totalTaggers}명`}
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
              </g>
            );
          })}
        </g>
      </svg>

      {/* 하단 온톨로지 트리플 문장 바 */}
      {triples.length > 0 ? (
        <div className="pointer-events-none absolute inset-x-3 bottom-3 flex flex-wrap items-center gap-1.5 rounded-2xl border border-line bg-surface/95 px-3.5 py-2 text-[11px] font-medium text-ink shadow-float backdrop-blur">
          <span className="rounded bg-surface-2 px-1.5 py-0.5 font-mono text-[10px] font-bold text-brand">TRIPLE</span>
          {triples.map((t, i) => (
            <span key={i} className="rounded-full border border-line bg-canvas px-2.5 py-0.5 text-ink">
              {t}
            </span>
          ))}
        </div>
      ) : null}
    </div>
  );
}
