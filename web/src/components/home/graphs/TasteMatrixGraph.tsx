'use client';
// 안 E: 입맛 교집합 매트릭스 × 온톨로지 (Taste Intersection Matrix)
// - 노드 50~100개, 지인 15명 이상으로 커져도 선이 엉키지 않는(Zero Spaghetti) 관계망 시각화.
// - 가로: 몇 명이 함께 인정한 '공동 맛집'인지 즉시 파악 / 세로: 지인별 입맛 궁합과 내가 아직 안 간 빈 칸(추천)이 바로 드러난다.
import { useMemo, useState } from 'react';
import {
  PLACE_TIER_LABELS,
  type OntologyNode,
  type PersonNode,
  type PlaceNode,
  type PlaceTier,
} from '@/domain/ontology';
import { buildExternalMapUrl, EXTERNAL_MAP_LABELS, EXTERNAL_MAP_TARGETS } from '@/lib/deeplink';

const TIER_RANK: Record<PlaceTier, number> = { hub: 0, shared: 1, friend: 2, solo: 3, planned: 4 };

const TIER_PILL: Record<PlaceTier, string> = {
  hub: 'border-accent/50 bg-accent/15 text-accent',
  shared: 'border-brand/50 bg-brand-soft text-brand',
  friend: 'border-accent/40 bg-accent/10 text-accent',
  solo: 'border-brand/35 bg-brand-soft/70 text-brand',
  planned: 'border-line bg-surface-2 text-ink-muted',
};

export function TasteMatrixGraph({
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
  const [occasionFilter, setOccasionFilter] = useState<string | null>(null);
  const [hoveredMemo, setHoveredMemo] = useState<{ who: string; place: string; memo: string } | null>(null);

  const persons = useMemo(
    () =>
      visibleNodes
        .filter((n): n is PersonNode => n.kind === 'person')
        .sort((a, b) => (a.props.isMe ? -1 : b.props.isMe ? 1 : b.props.tasteAffinity - a.props.tasteAffinity)),
    [visibleNodes],
  );

  const allOccasions = useMemo(() => {
    const set = new Set<string>();
    for (const n of visibleNodes) {
      if (n.kind === 'place') n.props.occasions.forEach((o) => set.add(o));
    }
    return [...set];
  }, [visibleNodes]);

  const places = useMemo(
    () =>
      visibleNodes
        .filter((n): n is PlaceNode => n.kind === 'place')
        .filter((p) => !occasionFilter || p.props.occasions.includes(occasionFilter))
        .sort(
          (a, b) =>
            TIER_RANK[a.props.tier] - TIER_RANK[b.props.tier] ||
            b.props.totalTaggers - a.props.totalTaggers ||
            b.props.nextGoToScore - a.props.nextGoToScore ||
            b.props.totalVisits - a.props.totalVisits,
        ),
    [visibleNodes, occasionFilter],
  );

  return (
    <div className="flex flex-col overflow-hidden rounded-3xl border border-line bg-surface shadow-float">
      {/* 상단 상황 필터 + 설명 */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-surface-2/40 px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-brand">TASTE MATRIX</span>
          <span className="text-xs text-ink-muted">가로 = 공동 맛집 밀도 · 빈 칸(+태깅) = 지인 추천 다음 가볼 곳</span>
        </div>
        {allOccasions.length > 0 ? (
          <div className="flex flex-wrap gap-1">
            {allOccasions.map((occ) => {
              const on = occasionFilter === occ;
              return (
                <button
                  key={occ}
                  type="button"
                  onClick={() => setOccasionFilter(on ? null : occ)}
                  className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold transition ${
                    on ? 'border-brand bg-brand text-brand-ink' : 'border-line bg-surface text-ink-muted hover:border-brand/50'
                  }`}
                >
                  #{occ}
                </button>
              );
            })}
          </div>
        ) : null}
      </div>

      {/* 매트릭스 테이블 */}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[680px] border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-line bg-surface-2/30">
              <th className="sticky left-0 z-10 bg-surface px-4 py-3 font-bold text-ink-muted">맛집 · 동네 · 상황</th>
              {persons.map((person) => {
                const aff = Math.round(person.props.tasteAffinity * 100);
                return (
                  <th key={person.id} className="px-2 py-2.5 text-center">
                    <button
                      type="button"
                      onClick={() => onSelect(person.id)}
                      className={`inline-flex flex-col items-center gap-0.5 rounded-xl px-2.5 py-1 transition hover:bg-surface-2 ${
                        selectedId === person.id ? 'ring-2 ring-brand' : ''
                      }`}
                    >
                      <span className={`font-bold ${person.props.isMe ? 'text-brand' : 'text-ink'}`}>{person.label}</span>
                      <span className="text-[10px] font-semibold text-ink-muted">
                        {person.props.isMe ? '기준(나)' : `${person.props.circle ?? '지인'} ${aff}%`}
                      </span>
                    </button>
                  </th>
                );
              })}
              <th className="px-3 py-3 text-right font-bold text-ink-muted">외부 지도</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line/60">
            {places.map((pl) => {
              const p = pl.props;
              const isSelected = selectedId === pl.id;
              const isDiscoveryRow = p.tier === 'friend';
              return (
                <tr
                  key={pl.id}
                  onClick={() => onSelect(pl.id)}
                  className={`cursor-pointer transition ${
                    isSelected ? 'bg-brand-soft/60' : isDiscoveryRow ? 'bg-accent/[0.03] hover:bg-accent/[0.07]' : 'hover:bg-surface-2/50'
                  }`}
                >
                  {/* 행 헤더: 맛집 개체 + 승화 등급 + 동네/상황 */}
                  <td className="sticky left-0 z-10 bg-inherit px-4 py-2.5">
                    <div className="flex items-center gap-2">
                      <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-bold ${TIER_PILL[p.tier]}`}>
                        {PLACE_TIER_LABELS[p.tier]}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate font-bold text-ink">{pl.label}</p>
                        <p className="truncate text-[10.5px] text-ink-muted">
                          {p.areaLabel.replace(/^수원\s+/, '')} · {p.category}
                          {p.occasions.length > 0 ? ` · ${p.occasions.map((o) => `#${o}`).join(' ')}` : ''}
                        </p>
                      </div>
                    </div>
                  </td>

                  {/* 교차 셀: 각 사람 × 이 맛집 */}
                  {persons.map((person) => {
                    if (person.props.isMe) {
                      if (p.myTagged) {
                        return (
                          <td
                            key={person.id}
                            className="px-2 py-2 text-center"
                            onMouseEnter={() =>
                              p.myMemo ? setHoveredMemo({ who: person.label, place: pl.label, memo: p.myMemo }) : setHoveredMemo(null)
                            }
                            onMouseLeave={() => setHoveredMemo(null)}
                          >
                            <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-brand font-bold text-brand-ink shadow-sm">
                              {Math.max(1, p.myVisitCount)}회
                            </span>
                          </td>
                        );
                      }
                      // 지인이 인정한 집인데 나만 빈 칸 → 원클릭 승격 버튼!
                      return (
                        <td key={person.id} className="px-2 py-2 text-center">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onPromotePlace(p.placeId, pl.label);
                            }}
                            title="나도 태깅해서 공동 맛집으로 승격하기"
                            className={`inline-flex h-8 items-center justify-center rounded-full border border-dashed px-2 text-[10.5px] font-bold transition ${
                              isDiscoveryRow
                                ? 'border-accent text-accent hover:bg-accent hover:text-accent-ink'
                                : 'border-line text-ink-muted hover:border-brand hover:text-brand'
                            }`}
                          >
                            {p.myPlanned ? '예정+' : '+태깅'}
                          </button>
                        </td>
                      );
                    }

                    const fTag = p.friendTaggers.find((f) => f.userId === person.props.userId);
                    if (!fTag) {
                      return (
                        <td key={person.id} className="px-2 py-2 text-center">
                          <span className="inline-block h-1.5 w-1.5 rounded-full bg-line" />
                        </td>
                      );
                    }
                    const intensity = fTag.visitCount >= 3 ? 'bg-accent text-accent-ink' : 'bg-accent/20 text-accent';
                    return (
                      <td
                        key={person.id}
                        className="px-2 py-2 text-center"
                        onMouseEnter={() =>
                          fTag.memo ? setHoveredMemo({ who: fTag.name, place: pl.label, memo: fTag.memo }) : setHoveredMemo(null)
                        }
                        onMouseLeave={() => setHoveredMemo(null)}
                      >
                        <span className={`inline-flex h-8 w-8 items-center justify-center rounded-full font-bold ${intensity}`}>
                          {fTag.visitCount}회
                        </span>
                      </td>
                    );
                  })}

                  {/* 우측 외부 지도 바로가기 */}
                  <td className="px-3 py-2 text-right" onClick={(e) => e.stopPropagation()}>
                    <div className="inline-flex items-center gap-1">
                      {EXTERNAL_MAP_TARGETS.map((target) => (
                        <a
                          key={target}
                          href={buildExternalMapUrl(target, {
                            name: pl.label,
                            area: p.area,
                            lat: p.lat,
                            lng: p.lng,
                            address: p.address,
                          })}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="rounded-full border border-line bg-surface-2 px-2 py-1 text-[10px] font-bold text-ink transition hover:border-brand hover:text-brand"
                        >
                          {EXTERNAL_MAP_LABELS[target].replace(' 지도', '').slice(0, 2)}
                        </a>
                      ))}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* 하단 메모 프리뷰 바 */}
      <div className="flex min-h-[38px] items-center justify-between border-t border-line bg-surface-2/30 px-4 py-1.5 text-xs text-ink-muted">
        {hoveredMemo ? (
          <p className="truncate text-ink">
            <strong className="text-brand">{hoveredMemo.who}</strong> @ {hoveredMemo.place}: “{hoveredMemo.memo}”
          </p>
        ) : (
          <p>방문 횟수 버블 위에 마우스를 올리면 지인의 한줄 메모가 보여요. 빈 칸의 ‘+태깅’을 눌러 공동 맛집 승격을 체험해 보세요.</p>
        )}
      </div>
    </div>
  );
}
