'use client';
// 안 K: 미식 지하철 노선도 (Taste Metro Map)
// - 각 지인은 하나의 지하철 노선(Line)이고, 여러 노선이 교차하는 '환승역'이 곧 우리 네트워크의 공동 맛집이다.
// - 내 노선(골드선)이 아직 안 지나는 지인 환승역을 누르면 '+ 내 노선 연장(태깅)'으로 노선을 실제로 연결할 수 있다.
import { useMemo, useState } from 'react';
import {
  PLACE_TIER_LABELS,
  type OntologyNode,
  type PersonNode,
  type PlaceNode,
} from '@/domain/ontology';

const W = 1020;
const H = 600;

const LINE_COLORS = [
  '#f2b84b', // 나 (골드선)
  '#ff6b4a', // 친구1 (코랄선)
  '#38bdf8', // 친구2 (스카이선)
  '#4ade80', // 친구3 (에메랄드선)
  '#c084fc', // 친구4 (바이올렛선)
  '#f472b6', // 친구5 (로즈선)
];

type Station = {
  node: PlaceNode;
  x: number;
  y: number;
  lineIndices: number[];
};

export function TasteSubwayMap({
  visibleNodes,
  selectedId,
  onSelect,
  onPromotePlace,
}: {
  visibleNodes: OntologyNode[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onPromotePlace: (placeId: string, placeName: string) => void;
}) {
  const persons = useMemo(
    () =>
      visibleNodes
        .filter((n): n is PersonNode => n.kind === 'person')
        .sort((a, b) => (a.props.isMe ? -1 : b.props.isMe ? 1 : b.props.tasteAffinity - a.props.tasteAffinity)),
    [visibleNodes],
  );

  const places = useMemo(
    () => visibleNodes.filter((n): n is PlaceNode => n.kind === 'place'),
    [visibleNodes],
  );

  const [focusedLineIdx, setFocusedLineIdx] = useState<number | null>(null);

  // 지하철 격자(45°/90° Octilinear) 좌표에 환승역 중심 배치
  const { stations, lines } = useMemo(() => {
    const sorted = [...places].sort(
      (a, b) =>
        b.props.totalTaggers - a.props.totalTaggers ||
        (a.props.area.localeCompare(b.props.area)) ||
        b.props.totalVisits - a.props.totalVisits,
    );

    // 환승역(2명+)은 중앙 가로 축(y=260~320), 일반역은 상단/하단 지선 격자에 깔끔하게 배치
    const transfers = sorted.filter((p) => p.props.totalTaggers >= 2);
    const singles = sorted.filter((p) => p.props.totalTaggers < 2);

    const stList: Station[] = [];

    const lineIndicesFor = (pl: PlaceNode): number[] => {
      const idxs: number[] = [];
      persons.forEach((person, i) => {
        if (person.props.isMe) {
          if (pl.props.myTagged) idxs.push(i);
        } else if (pl.props.friendTaggers.some((f) => f.userId === person.props.userId)) {
          idxs.push(i);
        }
      });
      return idxs;
    };

    // 중앙 환승 간선 배치
    transfers.forEach((pl, i) => {
      const count = transfers.length;
      const span = Math.min(720, Math.max(260, (count - 1) * 165));
      const x = W / 2 - span / 2 + (count === 1 ? 0 : (i / (count - 1)) * span);
      const y = i % 2 === 0 ? 275 : 335;
      stList.push({ node: pl, x: Math.round(x), y, lineIndices: lineIndicesFor(pl) });
    });

    // 상단·하단 지선 역 배치
    singles.forEach((pl, i) => {
      const isTop = i % 2 === 0;
      const rowIdx = Math.floor(i / 2);
      const rowTotal = Math.ceil(singles.length / 2);
      const span = Math.min(780, Math.max(240, (rowTotal - 1) * 170));
      const x = W / 2 - span / 2 + (rowTotal <= 1 ? 0 : (rowIdx / (rowTotal - 1)) * span);
      const y = isTop ? (rowIdx % 2 === 0 ? 125 : 170) : rowIdx % 2 === 0 ? 450 : 492;
      stList.push({ node: pl, x: Math.round(x), y, lineIndices: lineIndicesFor(pl) });
    });

    // 각 사람별 노선(Line) 경로를 좌→우 순으로 연결 (지하철 특유의 45도 꺾임 경로)
    const builtLines = persons.map((person, lineIdx) => {
      const stops = stList
        .filter((s) => s.lineIndices.includes(lineIdx))
        .sort((a, b) => a.x - b.x || a.y - b.y);

      const offset = (lineIdx - (persons.length - 1) / 2) * 5.5;
      let d = '';
      for (let i = 0; i < stops.length; i++) {
        const cur = { x: stops[i].x, y: stops[i].y + offset };
        if (i === 0) {
          d = `M ${cur.x} ${cur.y}`;
        } else {
          const prev = { x: stops[i - 1].x, y: stops[i - 1].y + offset };
          const dx = cur.x - prev.x;
          const dy = cur.y - prev.y;
          const step = Math.min(Math.abs(dx) * 0.45, Math.abs(dy));
          // 45° 대각선 꺾임 + 직선 연결 (실제 지하철 노선도 스타일)
          if (Math.abs(dy) < 4) {
            d += ` L ${cur.x} ${cur.y}`;
          } else {
            const bendX = prev.x + (dx >= 0 ? step : -step);
            const bendY = cur.y;
            d += ` L ${bendX} ${bendY} L ${cur.x} ${cur.y}`;
          }
        }
      }
      return {
        lineIdx,
        person,
        color: LINE_COLORS[lineIdx % LINE_COLORS.length],
        stops,
        d,
      };
    });

    return { stations: stList, lines: builtLines };
  }, [persons, places]);

  const selectedStation = stations.find((s) => s.node.id === selectedId) ?? null;

  return (
    <div className="relative flex h-[62dvh] min-h-[480px] flex-col overflow-hidden rounded-3xl border border-line bg-surface shadow-float lg:h-[calc(100dvh-250px)] lg:min-h-[580px]">
      {/* 상단 지하철 노선(지인) 범례 & 토글 */}
      <div className="z-10 flex flex-wrap items-center justify-between gap-2 border-b border-line/70 bg-surface/95 px-4 py-2.5 backdrop-blur">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-mono text-[10px] font-extrabold uppercase tracking-wider text-brand">TASTE METRO</span>
          {lines.map((ln) => {
            const on = focusedLineIdx === ln.lineIdx;
            return (
              <button
                key={ln.person.id}
                type="button"
                onClick={() => {
                  setFocusedLineIdx(on ? null : ln.lineIdx);
                  onSelect(ln.person.id);
                }}
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-bold transition ${
                  on ? 'border-ink bg-surface-2 text-ink shadow-sm' : 'border-line bg-surface text-ink-muted hover:text-ink'
                }`}
              >
                <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: ln.color }} />
                <span>
                  {ln.lineIdx + 1}호선 {ln.person.label}
                </span>
                <span className="text-[10px] opacity-75">({ln.stops.length}역)</span>
              </button>
            );
          })}
        </div>
        <span className="text-[11px] font-semibold text-ink-muted">이중 원 = 공동 맛집 환승역</span>
      </div>

      {/* 메인 노선도 SVG */}
      <div className="relative flex-1 overflow-hidden">
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid meet" role="img" aria-label="안 K: 미식 지하철 환승 노선도" className="block h-full w-full select-none">
          {/* 미세한 격자 배경 */}
          <defs>
            <pattern id="metro-grid" width="40" height="40" patternUnits="userSpaceOnUse">
              <path d="M 40 0 L 0 0 0 40" fill="none" stroke="var(--border)" strokeWidth="0.6" strokeOpacity="0.4" />
            </pattern>
          </defs>
          <rect width={W} height={H} fill="url(#metro-grid)" />

          {/* 노선(Lines) */}
          <g>
            {lines.map((ln) => {
              if (!ln.d) return null;
              const dimmed = focusedLineIdx !== null && focusedLineIdx !== ln.lineIdx;
              return (
                <path
                  key={ln.person.id}
                  d={ln.d}
                  fill="none"
                  stroke={ln.color}
                  strokeWidth={ln.lineIdx === 0 ? 6 : 4.5}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeOpacity={dimmed ? 0.14 : 0.88}
                  className="cursor-pointer transition-opacity"
                  onClick={() => {
                    setFocusedLineIdx(focusedLineIdx === ln.lineIdx ? null : ln.lineIdx);
                    onSelect(ln.person.id);
                  }}
                />
              );
            })}
          </g>

          {/* 역(Stations) */}
          <g>
            {stations.map((st) => {
              const p = st.node.props;
              const isSel = st.node.id === selectedId;
              const isTransfer = st.lineIndices.length >= 2;
              const isHub = st.lineIndices.length >= 3;
              const dimmed = focusedLineIdx !== null && !st.lineIndices.includes(focusedLineIdx);
              const primaryColor = st.lineIndices.length > 0 ? LINE_COLORS[st.lineIndices[0] % LINE_COLORS.length] : 'var(--fg-muted)';
              const labelAbove = st.y < 290;

              return (
                <g
                  key={st.node.id}
                  transform={`translate(${st.x}, ${st.y})`}
                  opacity={dimmed ? 0.18 : 1}
                  className="cursor-pointer transition-opacity"
                  onClick={() => onSelect(st.node.id)}
                >
                  {isSel ? <circle r={isTransfer ? 22 : 15} fill="none" stroke="var(--brand)" strokeWidth={2.5} strokeDasharray="4 3" /> : null}

                  {isTransfer ? (
                    <>
                      {/* 환승역: 굵은 외곽 이중 원 + 노선 색 점들 */}
                      <circle r={isHub ? 17 : 14} fill="var(--surface)" stroke="var(--fg)" strokeWidth={3} />
                      <circle r={isHub ? 12 : 9.5} fill={p.myTagged ? 'var(--brand)' : 'var(--accent)'} />
                      <text y={3.5} textAnchor="middle" fontSize={9.5} fontWeight="900" fill="#ffffff">
                        {st.lineIndices.length}환
                      </text>
                    </>
                  ) : (
                    <>
                      {/* 일반역 */}
                      <circle
                        r={8.5}
                        fill="var(--surface)"
                        stroke={primaryColor}
                        strokeWidth={3}
                        strokeDasharray={st.lineIndices.length === 0 ? '3 2' : undefined}
                      />
                    </>
                  )}

                  {/* 역명판 */}
                  <g transform={`translate(0, ${labelAbove ? -(isTransfer ? 26 : 18) : isTransfer ? 28 : 20})`}>
                    <text
                      textAnchor="middle"
                      fontSize={isTransfer || isSel ? 12 : 10.5}
                      fontWeight={isTransfer || isSel ? '800' : '600'}
                      fill="var(--fg)"
                      stroke="var(--surface)"
                      strokeWidth={3.5}
                      paintOrder="stroke"
                    >
                      {st.node.label}
                    </text>
                    <text
                      y={12}
                      textAnchor="middle"
                      fontSize={9}
                      fontWeight="700"
                      fill={isTransfer ? 'var(--brand)' : 'var(--fg-muted)'}
                    >
                      {p.areaLabel.replace(/^수원\s+/, '')} · {p.category}
                    </text>
                  </g>
                </g>
              );
            })}
          </g>
        </svg>

        {/* 하단 노선 안내 및 '내 노선 연장' 바 */}
        <div className="absolute inset-x-3 bottom-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-line bg-surface/95 px-4 py-2.5 text-xs shadow-float backdrop-blur">
          {selectedStation ? (
            <>
              <div className="min-w-0 flex-1">
                <span className="font-extrabold text-ink">{selectedStation.node.label}역</span>
                <span className="ml-2 text-ink-muted">
                  {selectedStation.lineIndices.length >= 2
                    ? `${selectedStation.lineIndices.map((i) => `${i + 1}호선(${lines[i]?.person.label})`).join(' · ')} 환승역`
                    : PLACE_TIER_LABELS[selectedStation.node.props.tier]}
                </span>
              </div>
              {!selectedStation.node.props.myTagged ? (
                <button
                  type="button"
                  onClick={() => onPromotePlace(selectedStation.node.props.placeId, selectedStation.node.label)}
                  className="shrink-0 rounded-full bg-brand px-3.5 py-1.5 text-xs font-bold text-brand-ink transition hover:bg-brand-strong"
                >
                  + 1호선(내 노선) 여기까지 연장하기!
                </button>
              ) : (
                <span className="text-[11px] font-semibold text-brand">내 골드 노선 연결됨 ✓</span>
              )}
            </>
          ) : (
            <p className="text-ink-muted">상단 노선(지인)을 눌러 경로를 보거나, 지인 환승역을 눌러 내 노선을 연장해 보세요.</p>
          )}
        </div>
      </div>
    </div>
  );
}
