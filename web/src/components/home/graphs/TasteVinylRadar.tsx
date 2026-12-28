'use client';
// 안 J: 미드나잇 LP 바이닐 레코드 지식그래프 (Taste Vinyl Turntable)
// - 우리 네트워크의 취향을 한 장의 LP 레코드로 시각화:
//   안쪽 골든 라벨 = 공동 맛집 허브 / 중간 그루브 = 지인 추천 / 바깥 그루브 = 나만의 씨앗·예정
// - 섹터는 음식 범주, 톤암(바늘)이 선택한 맛집을 연주하며 하단 NOW PLAYING에 지인의 한줄평과 사운드바를 표시한다.
import { useEffect, useMemo, useState } from 'react';
import {
  PLACE_TIER_LABELS,
  type OntologyNode,
  type PlaceNode,
} from '@/domain/ontology';

const W = 980;
const H = 600;
const CX = 430;
const CY = 300;
const DISC_R = 248;

export function TasteVinylRadar({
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
  const [spinning, setSpinning] = useState(false);
  const [spinAngle, setSpinAngle] = useState(0);

  useEffect(() => {
    if (!spinning) return;
    let raf = 0;
    const step = () => {
      setSpinAngle((a) => (a + 0.18) % 360);
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [spinning]);

  const places = useMemo(
    () => visibleNodes.filter((n): n is PlaceNode => n.kind === 'place'),
    [visibleNodes],
  );

  // 음식 범주별 섹터 분할 + 승화 단계별 그루브 반경 배치
  const { sectors, tracks } = useMemo(() => {
    const cats = [...new Set(places.map((p) => p.props.category))].sort();
    const sliceDeg = 360 / Math.max(1, cats.length);

    const secList = cats.map((cat, idx) => {
      const startDeg = -90 + idx * sliceDeg;
      const midRad = ((startDeg + sliceDeg / 2) * Math.PI) / 180;
      const startRad = (startDeg * Math.PI) / 180;
      return {
        cat,
        startDeg,
        endDeg: startDeg + sliceDeg,
        lineX: CX + Math.cos(startRad) * DISC_R,
        lineY: CY + Math.sin(startRad) * DISC_R,
        labelX: CX + Math.cos(midRad) * (DISC_R + 22),
        labelY: CY + Math.sin(midRad) * (DISC_R + 22),
      };
    });

    const catCount = new Map<string, number>();
    const trkList = places.map((pl) => {
      const p = pl.props;
      const secIdx = Math.max(0, cats.indexOf(p.category));
      const slotInCat = catCount.get(p.category) ?? 0;
      catCount.set(p.category, slotInCat + 1);
      const totalInCat = places.filter((x) => x.props.category === p.category).length;

      const startDeg = -90 + secIdx * sliceDeg;
      const angleDeg = startDeg + ((slotInCat + 0.5) / Math.max(1, totalInCat)) * sliceDeg;
      const rad = (angleDeg * Math.PI) / 180;

      // 그루브 반경: 단골 허브(가장 안쪽 골드) → 공동 맛집 → 친구 추천 → 나만의 맛집 → 방문예정(가장 바깥)
      const radius =
        p.tier === 'hub'
          ? 74
          : p.tier === 'shared'
            ? 116
            : p.tier === 'friend'
              ? 162
              : p.tier === 'solo'
                ? 200
                : 226;

      return {
        node: pl,
        radius,
        angleDeg,
        x: CX + Math.cos(rad) * radius,
        y: CY + Math.sin(rad) * radius,
      };
    });

    return { sectors: secList, tracks: trkList };
  }, [places]);

  const activeTrack = tracks.find((t) => t.node.id === selectedId) ?? tracks[0] ?? null;

  // 톤암(바늘) 각도를 선택된 트랙 반경에 맞춰 부드럽게 이동
  const needleAngle = activeTrack ? 12 + (activeTrack.radius / DISC_R) * 26 : 20;

  return (
    <div className="relative flex h-[62dvh] min-h-[480px] flex-col overflow-hidden rounded-3xl border border-line bg-[#141418] text-[#f5f2eb] shadow-float lg:h-[calc(100dvh-250px)] lg:min-h-[580px]">
      {/* 상단 턴테이블 컨트롤 */}
      <div className="z-10 flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-black/35 px-4 py-2.5 backdrop-blur">
        <div className="flex items-center gap-2">
          <span className="rounded bg-[#f2b84b] px-1.5 py-0.5 font-mono text-[10px] font-extrabold text-[#121316]">TASTE LP</span>
          <span className="text-xs font-semibold text-white/80">안쪽 골든 트랙일수록 우리 네트워크의 핵심 공동 맛집</span>
        </div>
        <button
          type="button"
          onClick={() => setSpinning((v) => !v)}
          className={`rounded-full border px-3 py-1 text-xs font-bold transition ${
            spinning ? 'border-[#ff6b4a] bg-[#ff6b4a]/20 text-[#ff8b70]' : 'border-white/20 bg-white/5 text-white hover:border-[#f2b84b]'
          }`}
        >
          {spinning ? '❚❚ 턴테이블 멈춤' : '▶ LP 돌리기'}
        </button>
      </div>

      {/* LP 레코드 + 톤암 SVG */}
      <div className="relative flex-1 overflow-hidden">
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid meet" role="img" aria-label="안 J: 미드나잇 LP 바이닐 지식그래프" className="block h-full w-full select-none">
          <defs>
            <radialGradient id="vinyl-disc" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#262420" />
              <stop offset="34%" stopColor="#1b1a1e" />
              <stop offset="100%" stopColor="#0f1014" />
            </radialGradient>
            <radialGradient id="gold-label" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#f2b84b" stopOpacity="0.92" />
              <stop offset="100%" stopColor="#c47d1e" stopOpacity="0.88" />
            </radialGradient>
          </defs>

          {/* 회전하는 LP 판 그룹 */}
          <g transform={`rotate(${spinAngle} ${CX} ${CY})`}>
            {/* LP 외판 */}
            <circle cx={CX} cy={CY} r={DISC_R} fill="url(#vinyl-disc)" stroke="rgba(255,255,255,0.12)" strokeWidth={2} />

            {/* 동심원 바이닐 그루브 */}
            {[82, 102, 122, 144, 166, 188, 210, 232].map((gr) => (
              <circle key={gr} cx={CX} cy={CY} r={gr} fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth={1} />
            ))}

            {/* 중앙 골든 레코드 라벨 */}
            <circle cx={CX} cy={CY} r={52} fill="url(#gold-label)" />
            <circle cx={CX} cy={CY} r={7} fill="#141418" />
            <text x={CX} y={CY - 22} textAnchor="middle" fontSize={8} fontWeight="800" fill="#141418" letterSpacing="0.14em">
              GO2AGAIN
            </text>
            <text x={CX} y={CY + 28} textAnchor="middle" fontSize={7.5} fontWeight="700" fill="#141418">
              SHARED LP
            </text>

            {/* 음식 범주 섹터 구분선 */}
            {sectors.map((s) => (
              <g key={s.cat}>
                <line x1={CX} y1={CY} x2={s.lineX} y2={s.lineY} stroke="rgba(242,184,75,0.16)" strokeDasharray="3 4" />
                <text x={s.labelX} y={s.labelY} textAnchor="middle" fontSize={11} fontWeight="700" fill="rgba(245,242,235,0.72)">
                  {s.cat}
                </text>
              </g>
            ))}

            {/* 트랙(맛집) 핀 */}
            {tracks.map((trk) => {
              const p = trk.node.props;
              const isSel = activeTrack?.node.id === trk.node.id;
              const isHub = p.tier === 'hub' || p.tier === 'shared';
              const isDisc = p.tier === 'friend';
              const dotR = p.tier === 'hub' ? 12 : isHub ? 10 : 8;
              return (
                <g
                  key={trk.node.id}
                  transform={`translate(${trk.x}, ${trk.y}) rotate(${-spinAngle})`}
                  className="cursor-pointer"
                  onClick={() => onSelect(trk.node.id)}
                >
                  {isSel ? <circle r={dotR + 6} fill="none" stroke="#ffd57a" strokeWidth={2} /> : null}
                  <circle
                    r={dotR}
                    fill={p.tier === 'hub' ? '#ff6b4a' : isHub ? '#f2b84b' : isDisc ? '#1b1d24' : '#3a3e4d'}
                    stroke={isDisc ? '#ff6b4a' : '#fff7e6'}
                    strokeWidth={isDisc ? 2 : 1.4}
                  />
                  <text y={3} textAnchor="middle" fontSize={8.5} fontWeight="800" fill={isDisc ? '#ff8b70' : '#121316'}>
                    {p.totalTaggers > 0 ? p.totalTaggers : '·'}
                  </text>
                  <text
                    y={dotR + 12}
                    textAnchor="middle"
                    fontSize={isSel || isHub ? 10.5 : 9.5}
                    fontWeight={isSel || isHub ? '800' : '600'}
                    fill="#f5f2eb"
                    stroke="#141418"
                    strokeWidth={3}
                    paintOrder="stroke"
                  >
                    {trk.node.label}
                  </text>
                </g>
              );
            })}
          </g>

          {/* 우측 턴테이블 톤암(바늘) + 트랙 이퀄라이저 */}
          <g transform="translate(765, 115)">
            <circle cx={0} cy={0} r={28} fill="#23252f" stroke="rgba(255,255,255,0.2)" strokeWidth={2} />
            <circle cx={0} cy={0} r={10} fill="#f2b84b" />
            <g transform={`rotate(${needleAngle})`} style={{ transition: 'transform 450ms cubic-bezier(0.22,1,0.36,1)' }}>
              <path d="M 0 0 L -22 185 L -58 238" fill="none" stroke="#d4d4d8" strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" />
              <rect x={-70} y={230} width={22} height={14} rx={3} fill="#ff6b4a" transform="rotate(-32 -58 238)" />
            </g>
          </g>

          {/* 우측 하단 트랙 사운드바 (인정 인원 × 방문 수) */}
          {activeTrack ? (
            <g transform="translate(730, 395)">
              <text x={0} y={0} fontSize={10} fontWeight="800" fill="#f2b84b" letterSpacing="0.1em">
                TASTE EQUALIZER
              </text>
              {[
                { label: '인정 인원', val: Math.min(1, activeTrack.node.props.totalTaggers / 4) },
                { label: '총 재방문', val: Math.min(1, activeTrack.node.props.totalVisits / 10) },
                { label: '추천 지수', val: Math.min(1, (activeTrack.node.props.nextGoToScore || activeTrack.node.props.totalTaggers) / 4) },
              ].map((bar, i) => (
                <g key={bar.label} transform={`translate(0, ${18 + i * 24})`}>
                  <text x={0} y={10} fontSize={10} fontWeight="600" fill="rgba(245,242,235,0.72)">
                    {bar.label}
                  </text>
                  <rect x={64} y={2} width={140} height={9} rx={4.5} fill="rgba(255,255,255,0.1)" />
                  <rect
                    x={64}
                    y={2}
                    width={Math.max(12, Math.round(140 * bar.val))}
                    height={9}
                    rx={4.5}
                    fill={i === 0 ? '#ff6b4a' : '#f2b84b'}
                    style={{ transition: 'width 350ms ease' }}
                  />
                </g>
              ))}
            </g>
          ) : null}
        </svg>

        {/* 하단 NOW PLAYING 바 */}
        {activeTrack ? (
          <div className="absolute inset-x-3 bottom-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/15 bg-black/75 px-4 py-2.5 text-xs backdrop-blur">
            <div className="min-w-0 flex-1">
              <span className="mr-2 rounded bg-[#ff6b4a] px-1.5 py-0.5 font-mono text-[9.5px] font-extrabold text-white">NOW PLAYING</span>
              <span className="font-extrabold text-[#f2b84b]">{activeTrack.node.label}</span>
              <span className="ml-2 text-white/75">
                {PLACE_TIER_LABELS[activeTrack.node.props.tier]}
                {activeTrack.node.props.myMemo
                  ? ` · “${activeTrack.node.props.myMemo}”`
                  : activeTrack.node.props.friendTaggers[0]?.memo
                    ? ` · ${activeTrack.node.props.friendTaggers[0].name}: “${activeTrack.node.props.friendTaggers[0].memo}”`
                    : ''}
              </span>
            </div>
            {!activeTrack.node.props.myTagged ? (
              <button
                type="button"
                onClick={() => onPromotePlace(activeTrack.node.props.placeId, activeTrack.node.label)}
                className="shrink-0 rounded-full bg-[#f2b84b] px-3.5 py-1.5 text-xs font-extrabold text-[#121316] transition hover:bg-[#ffd57a]"
              >
                + 이 트랙 골든 라벨로 승격!
              </button>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}
