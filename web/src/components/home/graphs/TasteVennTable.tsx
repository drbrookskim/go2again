'use client';
// 안 F: 취향 교집합 식탁 — 인터랙티브 멀티-지인 벤다이어그램 지식그래프 (Taste Venn Table)
// - "오늘 민수랑 지은이랑 만나는데 어디 가지?" → 만날 멤버를 켜면
//   각자의 취향 렌즈(원)가 겹쳐지고, 모든 맛집 코스터가 교집합·발견·영업 영역으로 부드럽게 이동한다.
import { useMemo, useState } from 'react';
import {
  PLACE_TIER_LABELS,
  type OntologyNode,
  type PersonNode,
  type PlaceNode,
} from '@/domain/ontology';
import { SketchCategoryIcon } from '@/components/ui/SketchCategoryIcon';

const W = 980;
const H = 610;

const LENS_PALETTE = [
  { fill: 'rgba(242, 184, 75, 0.14)', stroke: 'rgba(242, 184, 75, 0.65)', text: 'var(--brand)', chip: 'border-brand bg-brand text-brand-ink' },
  { fill: 'rgba(255, 107, 74, 0.13)', stroke: 'rgba(255, 107, 74, 0.65)', text: 'var(--accent)', chip: 'border-accent bg-accent text-accent-ink' },
  { fill: 'rgba(96, 165, 250, 0.13)', stroke: 'rgba(96, 165, 250, 0.65)', text: '#60a5fa', chip: 'border-[#60a5fa] bg-[#60a5fa] text-white' },
];

type LensCircle = {
  person: PersonNode;
  cx: number;
  cy: number;
  r: number;
  paletteIdx: number;
};

export function TasteVennTable({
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

  const meNode = persons.find((p) => p.props.isMe) ?? persons[0];
  const friends = useMemo(() => persons.filter((p) => !p.props.isMe), [persons]);

  // 기본으로 '나 + 가장 궁합 높은 친구 2명'을 식탁에 초대 (최대 3명 교집합 렌즈)
  const [selectedFriends, setSelectedFriends] = useState<string[]>(() =>
    friends.slice(0, 2).map((f) => f.props.userId),
  );
  const [occasionFilter, setOccasionFilter] = useState<string | null>(null);

  // 현재 데이터셋에 존재하는 친구만 유지
  const activeFriendIds = useMemo(() => {
    const valid = new Set(friends.map((f) => f.props.userId));
    const kept = selectedFriends.filter((id) => valid.has(id));
    if (kept.length > 0) return kept.slice(0, 2);
    return friends.slice(0, 2).map((f) => f.props.userId);
  }, [friends, selectedFriends]);

  const toggleFriend = (uid: string) => {
    setSelectedFriends((prev) => {
      if (prev.includes(uid)) {
        return prev.length > 1 ? prev.filter((x) => x !== uid) : prev;
      }
      // 최대 2명 친구(+ 나 = 총 3원 벤다이어그램)
      return prev.length >= 2 ? [prev[1], uid] : [...prev, uid];
    });
  };

  const allOccasions = useMemo(() => {
    const set = new Set<string>();
    for (const p of places) p.props.occasions.forEach((o) => set.add(o));
    return [...set];
  }, [places]);

  // 벤다이어그램 원 배치 (1명 = 1원, 2명 = 2원 교집합, 3명 = 3원 트라이포스 교집합)
  const lenses: LensCircle[] = useMemo(() => {
    const members: PersonNode[] = [
      ...(meNode ? [meNode] : []),
      ...activeFriendIds
        .map((uid) => friends.find((f) => f.props.userId === uid))
        .filter((f): f is PersonNode => Boolean(f)),
    ];
    if (members.length === 1) {
      return [{ person: members[0], cx: W / 2, cy: H / 2 + 10, r: 215, paletteIdx: 0 }];
    }
    if (members.length === 2) {
      return [
        { person: members[0], cx: W / 2 - 125, cy: H / 2 + 12, r: 205, paletteIdx: 0 },
        { person: members[1], cx: W / 2 + 125, cy: H / 2 + 12, r: 205, paletteIdx: 1 },
      ];
    }
    return [
      { person: members[0], cx: W / 2, cy: H / 2 - 72, r: 182, paletteIdx: 0 },
      { person: members[1], cx: W / 2 - 122, cy: H / 2 + 96, r: 182, paletteIdx: 1 },
      { person: members[2], cx: W / 2 + 122, cy: H / 2 + 96, r: 182, paletteIdx: 2 },
    ];
  }, [meNode, friends, activeFriendIds]);

  // 각 맛집 코스터가 어느 벤 영역(비트마스크)에 속하는지 계산하고 부드럽게 배치
  const coasters = useMemo(() => {
    const filtered = places.filter((p) => !occasionFilter || p.props.occasions.includes(occasionFilter));
    const bucketMap = new Map<string, { places: PlaceNode[]; members: LensCircle[] }>();

    for (const pl of filtered) {
      const matched: LensCircle[] = [];
      for (const lens of lenses) {
        const uid = lens.person.props.userId;
        const hasTag = lens.person.props.isMe
          ? pl.props.myTagged
          : pl.props.friendTaggers.some((f) => f.userId === uid);
        if (hasTag) matched.push(lens);
      }
      const key = matched.length > 0 ? matched.map((m) => m.person.props.userId).join('|') : '__outside__';
      const entry = bucketMap.get(key) ?? { places: [], members: matched };
      entry.places.push(pl);
      bucketMap.set(key, entry);
    }

    const out: Array<{
      node: PlaceNode;
      x: number;
      y: number;
      zone: 'all_shared' | 'shared' | 'friend_discovery' | 'solo' | 'outside';
      matchedCount: number;
    }> = [];

    const tableCx = W / 2;
    const tableCy = H / 2 + 18;

    for (const [key, bucket] of bucketMap.entries()) {
      const m = bucket.members;
      let anchorX = tableCx;
      let anchorY = tableCy;
      let zone: 'all_shared' | 'shared' | 'friend_discovery' | 'solo' | 'outside' = 'outside';

      if (key === '__outside__') {
        // 식탁 바깥쪽 가장자리(방문예정 / 선택 외 친구 맛집)
        bucket.places.forEach((node, idx) => {
          const angle = Math.PI * 0.85 + ((idx + 0.5) / Math.max(1, bucket.places.length)) * Math.PI * 0.3;
          const x = W / 2 + Math.cos(angle) * 425;
          const y = H / 2 + 10 + Math.sin(angle) * 235;
          out.push({ node, x: Number(x.toFixed(1)), y: Number(y.toFixed(1)), zone: 'outside', matchedCount: 0 });
        });
        continue;
      }

      const includesMe = m.some((x) => x.person.props.isMe);
      if (m.length === lenses.length && lenses.length >= 2) {
        zone = 'all_shared';
        anchorX = m.reduce((s, l) => s + l.cx, 0) / m.length;
        anchorY = m.reduce((s, l) => s + l.cy, 0) / m.length;
      } else if (m.length >= 2 && includesMe) {
        zone = 'shared';
        anchorX = m.reduce((s, l) => s + l.cx, 0) / m.length;
        anchorY = m.reduce((s, l) => s + l.cy, 0) / m.length;
      } else if (!includesMe) {
        zone = 'friend_discovery';
        if (m.length === 1) {
          const l = m[0];
          anchorX = l.cx + (l.cx - tableCx) * 0.42;
          anchorY = l.cy + (l.cy - tableCy) * 0.38;
        } else {
          anchorX = m.reduce((s, l) => s + l.cx, 0) / m.length;
          anchorY = m.reduce((s, l) => s + l.cy, 0) / m.length + 22;
        }
      } else {
        zone = 'solo';
        const l = m[0];
        anchorX = l.cx + (l.cx - tableCx) * 0.38;
        anchorY = l.cy + (l.cy - tableCy) * 0.48 - 18;
      }

      // 같은 영역 내 여러 코스터를 겹치지 않게 부채꼴/격자 배치
      const count = bucket.places.length;
      bucket.places.forEach((node, idx) => {
        const offsetX = count === 1 ? 0 : (idx - (count - 1) / 2) * (count >= 3 ? 86 : 96);
        const offsetY = count === 1 ? 0 : count >= 3 ? (idx % 2 === 0 ? -24 : 26) : (idx % 2 === 0 ? -12 : 16);
        out.push({
          node,
          x: Number(Math.max(82, Math.min(W - 82, anchorX + offsetX)).toFixed(1)),
          y: Number(Math.max(66, Math.min(H - 68, anchorY + offsetY)).toFixed(1)),
          zone,
          matchedCount: m.length,
        });
      });
    }

    return out;
  }, [places, lenses, occasionFilter]);

  const sharedNow = coasters.filter((c) => c.zone === 'all_shared' || c.zone === 'shared');
  const discoveryNow = coasters.filter((c) => c.zone === 'friend_discovery');
  const selectedPlace = coasters.find((c) => c.node.id === selectedId);

  return (
    <div className="relative flex h-[62dvh] min-h-[480px] flex-col overflow-hidden rounded-3xl border border-line bg-surface shadow-float lg:h-[calc(100dvh-250px)] lg:min-h-[580px]">
      {/* 상단: "오늘 누구와 식탁에 앉을까?" 멤버 토글 + 상황 필터 */}
      <div className="z-10 flex flex-wrap items-center justify-between gap-2 border-b border-line/70 bg-surface/95 px-4 py-2.5 backdrop-blur">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-brand">DINING VENN</span>
          <span className="text-xs font-semibold text-ink-muted">오늘 함께할 지인(최대 2명):</span>
          {meNode ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-brand bg-brand px-2.5 py-0.5 text-[11px] font-bold text-brand-ink">
              {meNode.label} (기준)
            </span>
          ) : null}
          {friends.map((f) => {
            const idx = activeFriendIds.indexOf(f.props.userId);
            const on = idx >= 0;
            const pal = on ? LENS_PALETTE[idx + 1] : null;
            return (
              <button
                key={f.id}
                type="button"
                aria-pressed={on}
                onClick={() => toggleFriend(f.props.userId)}
                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold transition ${
                  on && pal ? pal.chip : 'border-line bg-surface-2/60 text-ink-muted hover:border-brand/50 hover:text-ink'
                }`}
              >
                <span>{f.label}</span>
                <span className="opacity-80">{Math.round(f.props.tasteAffinity * 100)}%</span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-1">
          {allOccasions.slice(0, 5).map((occ) => {
            const on = occasionFilter === occ;
            return (
              <button
                key={occ}
                type="button"
                onClick={() => setOccasionFilter(on ? null : occ)}
                className={`rounded-full border px-2 py-0.5 text-[10.5px] font-bold transition ${
                  on ? 'border-brand bg-brand-soft text-brand' : 'border-line bg-surface text-ink-muted hover:text-ink'
                }`}
              >
                #{occ}
              </button>
            );
          })}
        </div>
      </div>

      {/* 메인 취향 벤 자석판 SVG */}
      <div className="relative flex-1 overflow-hidden">
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid meet" role="img" aria-label="안 F: 취향 교집합 식탁 벤다이어그램" className="block h-full w-full select-none">
          <defs>
            <radialGradient id="venn-core-glow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#f2b84b" stopOpacity="0.28" />
              <stop offset="70%" stopColor="#ff6b4a" stopOpacity="0.06" />
              <stop offset="100%" stopColor="#ff6b4a" stopOpacity="0" />
            </radialGradient>
          </defs>

          {/* 중앙 황금 교집합 글로우 */}
          {lenses.length >= 2 ? <circle cx={W / 2} cy={H / 2 + 24} r={120} fill="url(#venn-core-glow)" pointerEvents="none" /> : null}

          {/* 각 멤버의 취향 렌즈 원 */}
          {lenses.map((lens) => {
            const pal = LENS_PALETTE[lens.paletteIdx];
            const isTop = lens.cy < H / 2;
            const labelX = lens.cx + (lens.cx < W / 2 - 40 ? -lens.r * 0.56 : lens.cx > W / 2 + 40 ? lens.r * 0.56 : 0);
            const labelY = isTop ? lens.cy - lens.r + 24 : lens.cy + lens.r - 16;
            return (
              <g key={lens.person.id} className="cursor-pointer" onClick={() => onSelect(lens.person.id)}>
                <circle
                  cx={lens.cx}
                  cy={lens.cy}
                  r={lens.r}
                  fill={pal.fill}
                  stroke={pal.stroke}
                  strokeWidth={2}
                  strokeDasharray={lens.person.props.isMe ? undefined : '6 4'}
                  style={{ transition: 'all 420ms cubic-bezier(0.22, 1, 0.36, 1)' }}
                />
                <text x={labelX} y={labelY} textAnchor="middle" fontSize={12.5} fontWeight="800" fill={pal.text}>
                  {lens.person.label}의 취향 {lens.person.props.circle ? `(${lens.person.props.circle})` : ''}
                </text>
              </g>
            );
          })}

          {/* 영역 의미 힌트 라벨 */}
          {lenses.length >= 2 ? (
            <text x={W / 2} y={H / 2 + 12} textAnchor="middle" fontSize={10} fontWeight="800" letterSpacing="0.1em" fill="var(--brand)" opacity={0.65} pointerEvents="none">
              OUR SHARED TABLE
            </text>
          ) : null}

          {/* 맛집 코스터(Coaster Token) — 멤버 선택 시 자기 교집합 자리로 부드럽게 미끄러짐 */}
          {coasters.map(({ node, x, y, zone }) => {
            const p = node.props;
            const isSel = node.id === selectedId;
            const isShared = zone === 'all_shared' || zone === 'shared';
            const isDisc = zone === 'friend_discovery';
            const cardW = isShared ? 148 : 134;
            const cardH = isShared ? 52 : 44;
            return (
              <g
                key={node.id}
                transform={`translate(${x}, ${y})`}
                style={{ transition: 'transform 520ms cubic-bezier(0.22, 1, 0.36, 1), opacity 300ms ease' }}
                opacity={zone === 'outside' ? 0.55 : 1}
                className="cursor-pointer"
                onClick={() => onSelect(node.id)}
              >
                {/* 공동 맛집 광채 테두리 */}
                {isShared ? (
                  <rect
                    x={-cardW / 2 - 4}
                    y={-cardH / 2 - 4}
                    width={cardW + 8}
                    height={cardH + 8}
                    rx={18}
                    fill="var(--brand)"
                    fillOpacity={0.14}
                    stroke="var(--brand)"
                    strokeOpacity={0.4}
                    strokeWidth={1}
                  />
                ) : null}
                <rect
                  x={-cardW / 2}
                  y={-cardH / 2}
                  width={cardW}
                  height={cardH}
                  rx={14}
                  fill={isShared ? 'var(--surface)' : isDisc ? 'var(--surface)' : 'var(--surface-2)'}
                  stroke={isSel ? 'var(--brand)' : isShared ? 'var(--brand)' : isDisc ? 'var(--accent)' : 'var(--border)'}
                  strokeWidth={isSel ? 2.4 : isShared || isDisc ? 1.6 : 1.1}
                  strokeDasharray={isDisc ? '4 2.5' : undefined}
                />
                {/* 좌측 카테고리 스탬프 원 */}
                <circle
                  cx={-cardW / 2 + 20}
                  cy={0}
                  r={12}
                  fill={isShared ? 'var(--brand)' : isDisc ? 'var(--accent)' : 'var(--surface)'}
                  stroke={isShared || isDisc ? 'none' : 'var(--border)'}
                />
                <text
                  x={-cardW / 2 + 20}
                  y={3.5}
                  textAnchor="middle"
                  fontSize={9}
                  fontWeight="800"
                  fill={isShared || isDisc ? '#ffffff' : 'var(--fg-muted)'}
                >
                  {isShared ? '★' : isDisc ? '!' : p.category.slice(0, 1)}
                </text>
                {/* 상호명 */}
                <text x={-cardW / 2 + 38} y={-3} fontSize={11} fontWeight="800" fill="var(--fg)">
                  {node.label.length > 9 ? `${node.label.slice(0, 8)}…` : node.label}
                </text>
                {/* 하단 메타 */}
                <text x={-cardW / 2 + 38} y={11} fontSize={9} fontWeight="700" fill={isShared ? 'var(--brand)' : isDisc ? 'var(--accent)' : 'var(--fg-muted)'}>
                  {isShared
                    ? `공동 ${p.totalTaggers}명 · ${p.totalVisits}회`
                    : isDisc
                      ? `지인 추천 · 나만 미방문`
                      : `${PLACE_TIER_LABELS[p.tier]} · ${p.category}`}
                </text>
              </g>
            );
          })}
        </svg>

        {/* 하단 요약 액션 바 */}
        <div className="absolute inset-x-3 bottom-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-line bg-surface/95 px-4 py-2.5 text-xs shadow-float backdrop-blur">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 font-bold text-brand">
              ★ 지금 멤버 공동 맛집 {sharedNow.length}곳
            </span>
            <span className="text-line">|</span>
            <span className="inline-flex items-center gap-1 font-bold text-accent">
              ! 친구가 먼저 발견한 곳 {discoveryNow.length}곳
            </span>
          </div>
          {selectedPlace && (selectedPlace.zone === 'friend_discovery' || selectedPlace.zone === 'outside') && !selectedPlace.node.props.myTagged ? (
            <button
              type="button"
              onClick={() => onPromotePlace(selectedPlace.node.props.placeId, selectedPlace.node.label)}
              className="inline-flex items-center gap-1.5 rounded-full bg-brand px-3.5 py-1.5 text-xs font-bold text-brand-ink transition hover:bg-brand-strong"
            >
              <SketchCategoryIcon category={selectedPlace.node.props.category} size={14} />
              ‘{selectedPlace.node.label}’ 나도 태깅 → 중앙 식탁으로 이동!
            </button>
          ) : (
            <span className="text-[11px] text-ink-muted">상단 지인 칩을 바꿔가며 우리 모임의 교집합 맛집을 찾아보세요</span>
          )}
        </div>
      </div>
    </div>
  );
}
