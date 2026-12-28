'use client';
// 안 I: 맛의 원소 주기율표 & 실시간 만남 화학 반응기 (Taste Chemistry Lab)
// - 상단 반응기: [누구랑?] + [어디서?] + [무슨 기분?]을 조합하면 온톨로지 추론이 최적의 공동 맛집 '화합물'을 즉석 도출한다.
// - 하단 주기율표: 모든 맛집을 원자번호(신뢰도)·원자량(방문 수)·승화 주기로 배열해,
//   반응에 참여하는 맛집 원소들만 네온처럼 점등된다.
import { useMemo, useState } from 'react';
import {
  PLACE_TIER_LABELS,
  type OntologyNode,
  type PersonNode,
  type PlaceNode,
  type PlaceTier,
} from '@/domain/ontology';
import { buildExternalMapUrl, EXTERNAL_MAP_LABELS, EXTERNAL_MAP_TARGETS } from '@/lib/deeplink';

const TIER_PERIOD: Record<PlaceTier, { num: number; label: string; accent: string }> = {
  hub: { num: 1, label: '1주기 · 전설 허브', accent: 'border-accent/60 bg-accent/15 text-accent' },
  shared: { num: 2, label: '2주기 · 공동 맛집', accent: 'border-brand/60 bg-brand-soft text-brand' },
  friend: { num: 3, label: '3주기 · 지인 추천', accent: 'border-accent/40 bg-surface text-accent' },
  solo: { num: 4, label: '4주기 · 나만의 원소', accent: 'border-brand/35 bg-surface text-brand' },
  planned: { num: 5, label: '5주기 · 미탐색 예정', accent: 'border-line bg-surface-2/60 text-ink-muted' },
};

function makeSymbol(name: string): string {
  const clean = name.replace(/^(수원역|행궁|인계|망포|영통|수원)\s+/, '').trim();
  return clean.slice(0, 2) || name.slice(0, 2);
}

export function TasteChemistryDeck({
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
  const friends = useMemo(
    () =>
      visibleNodes
        .filter((n): n is PersonNode => n.kind === 'person' && !n.props.isMe)
        .sort((a, b) => b.props.tasteAffinity - a.props.tasteAffinity),
    [visibleNodes],
  );

  const places = useMemo(
    () =>
      visibleNodes
        .filter((n): n is PlaceNode => n.kind === 'place')
        .sort(
          (a, b) =>
            TIER_PERIOD[a.props.tier].num - TIER_PERIOD[b.props.tier].num ||
            b.props.totalTaggers - a.props.totalTaggers ||
            b.props.totalVisits - a.props.totalVisits,
        ),
    [visibleNodes],
  );

  const allAreas = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of places) map.set(p.props.area, p.props.areaLabel.replace(/^수원\s+/, ''));
    return [...map.entries()];
  }, [places]);

  const allOccasions = useMemo(() => {
    const set = new Set<string>();
    for (const p of places) p.props.occasions.forEach((o) => set.add(o));
    return [...set];
  }, [places]);

  const [withFriendId, setWithFriendId] = useState<string | null>(null);
  const [inArea, setInArea] = useState<string | null>(null);
  const [forOccasion, setForOccasion] = useState<string | null>(null);

  // 각 원소(맛집)의 현재 반응 적합도 점수 계산
  const scored = useMemo(() => {
    const hasQuery = Boolean(withFriendId || inArea || forOccasion);
    return places.map((pl, idx) => {
      const p = pl.props;
      let match = true;
      let synergy = p.totalTaggers * 20 + p.totalVisits * 5;
      const reasons: string[] = [];

      if (withFriendId) {
        const f = p.friendTaggers.find((ft) => ft.userId === withFriendId);
        if (!f) {
          match = false;
        } else {
          synergy += f.visitCount * 18 + (p.myTagged ? 35 : 20);
          reasons.push(p.myTagged ? `${f.name}님과 공동 인정` : `${f.name}님 ${f.visitCount}회 강추`);
        }
      }
      if (inArea) {
        if (p.area !== inArea) match = false;
        else reasons.push(p.areaLabel.replace(/^수원\s+/, ''));
      }
      if (forOccasion) {
        if (!p.occasions.includes(forOccasion)) match = false;
        else reasons.push(`#${forOccasion}`);
      }

      return {
        node: pl,
        atomicNo: idx + 1,
        symbol: makeSymbol(pl.label),
        match: hasQuery ? match : true,
        hasQuery,
        synergy: Math.min(99, synergy),
        reasons,
      };
    });
  }, [places, withFriendId, inArea, forOccasion]);

  const topCompounds = useMemo(
    () =>
      scored
        .filter((s) => s.match)
        .sort((a, b) => b.synergy - a.synergy)
        .slice(0, 3),
    [scored],
  );

  const selectedFriend = friends.find((f) => f.props.userId === withFriendId);

  return (
    <div className="flex flex-col gap-3 rounded-3xl border border-line bg-surface p-4 shadow-float">
      {/* 1) 상단: 실시간 만남 화학 반응기 (Who + Where + Mood → Optimal Shared Place) */}
      <div className="rounded-2xl border border-brand/35 bg-gradient-to-br from-brand-soft/60 via-surface to-surface p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="rounded bg-brand px-1.5 py-0.5 font-mono text-[10px] font-extrabold text-brand-ink">REACTION LAB</span>
            <p className="text-xs font-bold text-ink">오늘의 조합으로 최적의 공동 맛집 반응식 만들기</p>
          </div>
          {withFriendId || inArea || forOccasion ? (
            <button
              type="button"
              onClick={() => {
                setWithFriendId(null);
                setInArea(null);
                setForOccasion(null);
              }}
              className="text-[11px] font-bold text-ink-muted underline-offset-2 hover:text-ink hover:underline"
            >
              조합 초기화
            </button>
          ) : null}
        </div>

        {/* 3개 반응 슬롯 */}
        <div className="mt-3 grid grid-cols-1 gap-2 md:grid-cols-3">
          {/* 누구랑? */}
          <div className="rounded-xl border border-line bg-surface/90 p-2.5">
            <p className="font-mono text-[10px] font-bold text-ink-muted">01 · 누구랑?</p>
            <div className="mt-1.5 flex flex-wrap gap-1">
              {friends.map((f) => {
                const on = withFriendId === f.props.userId;
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setWithFriendId(on ? null : f.props.userId)}
                    className={`rounded-full border px-2 py-0.5 text-[11px] font-bold transition ${
                      on ? 'border-accent bg-accent text-accent-ink' : 'border-line bg-surface-2 text-ink-muted hover:text-ink'
                    }`}
                  >
                    {f.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 어디서? */}
          <div className="rounded-xl border border-line bg-surface/90 p-2.5">
            <p className="font-mono text-[10px] font-bold text-ink-muted">02 · 어디서?</p>
            <div className="mt-1.5 flex flex-wrap gap-1">
              {allAreas.map(([code, label]) => {
                const on = inArea === code;
                return (
                  <button
                    key={code}
                    type="button"
                    onClick={() => setInArea(on ? null : code)}
                    className={`rounded-full border px-2 py-0.5 text-[11px] font-bold transition ${
                      on ? 'border-brand bg-brand text-brand-ink' : 'border-line bg-surface-2 text-ink-muted hover:text-ink'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 무슨 기분? */}
          <div className="rounded-xl border border-line bg-surface/90 p-2.5">
            <p className="font-mono text-[10px] font-bold text-ink-muted">03 · 무슨 기분?</p>
            <div className="mt-1.5 flex flex-wrap gap-1">
              {allOccasions.map((occ) => {
                const on = forOccasion === occ;
                return (
                  <button
                    key={occ}
                    type="button"
                    onClick={() => setForOccasion(on ? null : occ)}
                    className={`rounded-full border px-2 py-0.5 text-[11px] font-bold transition ${
                      on ? 'border-brand bg-brand text-brand-ink' : 'border-line bg-surface-2 text-ink-muted hover:text-ink'
                    }`}
                  >
                    #{occ}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* 반응식 결과 */}
        <div className="mt-3 rounded-xl border border-line/80 bg-surface px-3 py-2.5">
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold text-ink-muted">
            <span className="text-ink">나</span>
            {selectedFriend ? (
              <>
                <span>+</span>
                <span className="text-accent">{selectedFriend.label}</span>
              </>
            ) : null}
            {inArea ? (
              <>
                <span>+</span>
                <span className="text-brand">{allAreas.find(([c]) => c === inArea)?.[1]}</span>
              </>
            ) : null}
            {forOccasion ? (
              <>
                <span>+</span>
                <span className="text-brand">#{forOccasion}</span>
              </>
            ) : null}
            <span className="mx-1 text-brand">⟹</span>
            <span className="text-ink">추천 반응 결과 {topCompounds.length}곳</span>
          </div>

          {topCompounds.length === 0 ? (
            <p className="mt-1.5 text-xs text-ink-muted">이 조합에 딱 맞는 원소가 아직 없어요. 조건을 하나 빼거나 새 맛집을 태깅해 보세요!</p>
          ) : (
            <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
              {topCompounds.map((c) => (
                <div
                  key={c.node.id}
                  onClick={() => onSelect(c.node.id)}
                  className="flex cursor-pointer flex-col justify-between gap-1.5 rounded-xl border border-brand/35 bg-brand-soft/35 p-2.5 transition hover:border-brand"
                >
                  <div className="flex items-start justify-between gap-1">
                    <div className="min-w-0">
                      <p className="truncate text-xs font-extrabold text-ink">{c.node.label}</p>
                      <p className="truncate text-[10px] text-ink-muted">
                        {PLACE_TIER_LABELS[c.node.props.tier]} · {c.reasons.join(' · ') || c.node.props.category}
                      </p>
                    </div>
                    <span className="shrink-0 font-mono text-[11px] font-extrabold text-brand">{c.synergy}%</span>
                  </div>
                  <div className="flex items-center justify-between gap-1" onClick={(e) => e.stopPropagation()}>
                    <div className="flex gap-1">
                      {EXTERNAL_MAP_TARGETS.map((target) => (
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
                          className="rounded-full border border-line bg-surface px-1.5 py-0.5 text-[9.5px] font-bold text-ink hover:border-brand hover:text-brand"
                        >
                          {EXTERNAL_MAP_LABELS[target].replace(' 지도', '').slice(0, 2)}
                        </a>
                      ))}
                    </div>
                    {!c.node.props.myTagged ? (
                      <button
                        type="button"
                        onClick={() => onPromotePlace(c.node.props.placeId, c.node.label)}
                        className="rounded-full bg-brand px-2 py-0.5 text-[9.5px] font-bold text-brand-ink"
                      >
                        +태깅
                      </button>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* 2) 하단: 우리 네트워크 맛집 원소 주기율표 */}
      <div>
        <div className="mb-2 flex items-center justify-between">
          <p className="font-mono text-[10.5px] font-bold uppercase tracking-wider text-ink-muted">
            PERIODIC TABLE OF OUR TASTE ({scored.filter((s) => s.match).length}/{scored.length} 활성 원소)
          </p>
          <span className="text-[11px] text-ink-muted">원자번호=신뢰 순위 · 우상단=총 방문 수</span>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
          {scored.map((el) => {
            const p = el.node.props;
            const period = TIER_PERIOD[p.tier];
            const isSel = selectedId === el.node.id;
            return (
              <button
                key={el.node.id}
                type="button"
                onClick={() => onSelect(el.node.id)}
                className={`relative flex flex-col justify-between rounded-2xl border p-3 text-left transition-all duration-300 ${period.accent} ${
                  isSel ? 'ring-2 ring-brand' : 'hover:-translate-y-0.5 hover:border-brand'
                } ${el.hasQuery && !el.match ? 'scale-[0.97] opacity-20' : 'opacity-100'}`}
              >
                <div className="flex items-center justify-between font-mono text-[10px] font-bold opacity-80">
                  <span>{String(el.atomicNo).padStart(2, '0')}</span>
                  <span>{p.totalVisits > 0 ? `${p.totalVisits}v` : 'plan'}</span>
                </div>
                <div className="my-1.5">
                  <p className="font-display text-2xl font-extrabold leading-none tracking-tight text-ink">{el.symbol}</p>
                  <p className="mt-1 truncate text-xs font-bold text-ink">{el.node.label}</p>
                </div>
                <div className="flex items-center justify-between gap-1 text-[10px]">
                  <span className="truncate text-ink-muted">{p.category}</span>
                  {/* 인정 인원 도트 미터 */}
                  <span className="inline-flex items-center gap-0.5">
                    {Array.from({ length: Math.max(1, Math.min(4, p.totalTaggers || 1)) }).map((_, i) => (
                      <span
                        key={i}
                        className={`h-1.5 w-1.5 rounded-full ${
                          p.totalTaggers === 0 ? 'border border-ink-muted' : p.tier === 'hub' ? 'bg-accent' : 'bg-brand'
                        }`}
                      />
                    ))}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
