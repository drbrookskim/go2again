'use client';
// 안 G: 맛의 승화 스토리 & 리플레이 그래프 (Ascension Storyboard)
// - "한 사람의 첫 발견 → 지인 공감 → 우리 네트워크의 전설(단골 허브)"로 승화되는 과정을
//   3단계 스테이지 + 대화형 증명 궤적 + ▶ 리플레이 애니메이션으로 보여준다.
import { useEffect, useMemo, useState } from 'react';
import {
  type OntologyNode,
  type PlaceNode,
} from '@/domain/ontology';
import { buildExternalMapUrl, EXTERNAL_MAP_LABELS, EXTERNAL_MAP_TARGETS } from '@/lib/deeplink';

export function AlchemyStoryGraph({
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
  const [replayStep, setReplayStep] = useState<number>(3); // 1=발견, 2=공유/공감, 3=공동 허브 완성
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    if (!playing) return;
    if (replayStep >= 3) {
      setPlaying(false);
      return;
    }
    const t = setTimeout(() => setReplayStep((s) => s + 1), 1150);
    return () => clearTimeout(t);
  }, [playing, replayStep]);

  const startReplay = () => {
    setReplayStep(1);
    setPlaying(true);
  };

  const places = useMemo(
    () =>
      visibleNodes
        .filter((n): n is PlaceNode => n.kind === 'place')
        .sort((a, b) => b.props.totalTaggers - a.props.totalTaggers || b.props.totalVisits - a.props.totalVisits),
    [visibleNodes],
  );

  // 각 맛집의 현재 리플레이 스테이지 배치
  const stages = useMemo(() => {
    const stage1: PlaceNode[] = []; // 첫 발견 (나만의 맛집 / 방문예정 / 친구 1명)
    const stage2: PlaceNode[] = []; // 지인 공감 (공동 맛집 2명 또는 친구 2명 추천)
    const stage3: PlaceNode[] = []; // 네트워크 전설 (단골 허브 3명+ 또는 5회+)

    for (const p of places) {
      const targetStage =
        p.props.tier === 'hub'
          ? 3
          : p.props.tier === 'shared' || (p.props.tier === 'friend' && p.props.friendTaggers.length >= 2)
            ? 2
            : 1;
      const shownStage = Math.min(targetStage, replayStep);
      if (shownStage === 3) stage3.push(p);
      else if (shownStage === 2) stage2.push(p);
      else stage1.push(p);
    }
    return { stage1, stage2, stage3 };
  }, [places, replayStep]);

  const renderCard = (pl: PlaceNode, stageNum: 1 | 2 | 3) => {
    const p = pl.props;
    const isSel = selectedId === pl.id;
    const isPromotable = !p.myTagged;
    const voices = [
      ...(p.myTagged ? [{ name: '나', visits: Math.max(1, p.myVisitCount), memo: p.myMemo }] : []),
      ...p.friendTaggers.map((f) => ({ name: f.name, visits: f.visitCount, memo: f.memo })),
    ];
    const visibleVoices = voices.slice(0, replayStep === 1 ? 1 : replayStep === 2 ? 2 : 4);

    return (
      <div
        key={pl.id}
        onClick={() => onSelect(pl.id)}
        className={`group relative cursor-pointer rounded-2xl border p-3.5 transition-all duration-500 ${
          stageNum === 3
            ? 'border-brand/60 bg-gradient-to-br from-brand-soft via-surface to-surface shadow-float'
            : stageNum === 2
              ? 'border-accent/40 bg-surface shadow-sm'
              : 'border-line bg-surface/80'
        } ${isSel ? 'ring-2 ring-brand' : 'hover:border-brand/50'}`}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              {stageNum === 3 ? <span className="inline-block h-2 w-2 rounded-full bg-accent amber-dot" /> : null}
              <h4 className="truncate text-sm font-extrabold text-ink">{pl.label}</h4>
            </div>
            <p className="mt-0.5 text-[11px] text-ink-muted">
              {p.areaLabel.replace(/^수원\s+/, '')} · {p.category}
              {p.occasions.length > 0 ? ` · ${p.occasions.map((o) => `#${o}`).join(' ')}` : ''}
            </p>
          </div>
          <span
            className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
              stageNum === 3
                ? 'bg-accent text-accent-ink'
                : stageNum === 2
                  ? 'bg-brand-soft text-brand'
                  : 'bg-surface-2 text-ink-muted'
            }`}
          >
            {p.totalTaggers > 0 ? `${Math.min(p.totalTaggers, visibleVoices.length)}명 인정` : '방문예정'}
          </span>
        </div>

        {/* 관계 증명 궤적 (누구 → 누구로 번졌는가) */}
        {visibleVoices.length > 0 ? (
          <div className="mt-2.5 flex flex-col gap-1.5 border-l-2 border-brand/35 pl-2.5">
            {visibleVoices.map((v, idx) => (
              <div key={`${v.name}-${idx}`} className="text-[11px] leading-snug">
                <span className={`font-bold ${v.name === '나' ? 'text-brand' : 'text-ink'}`}>{v.name}</span>
                <span className="ml-1 text-[10px] font-semibold text-ink-muted">{v.visits}회</span>
                {v.memo ? <span className="ml-1.5 text-ink-muted">“{v.memo}”</span> : null}
              </div>
            ))}
          </div>
        ) : null}

        {/* 하단 원탭 액션: 승격 체험 + 외부 지도 */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-1.5" onClick={(e) => e.stopPropagation()}>
          <div className="flex items-center gap-1">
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
                className="rounded-full border border-line bg-surface-2 px-2 py-0.5 text-[10px] font-bold text-ink transition hover:border-brand hover:text-brand"
              >
                {EXTERNAL_MAP_LABELS[target].replace(' 지도', '').slice(0, 2)}
              </a>
            ))}
          </div>
          {isPromotable ? (
            <button
              type="button"
              onClick={() => onPromotePlace(p.placeId, pl.label)}
              className="rounded-full bg-brand px-2.5 py-1 text-[10.5px] font-bold text-brand-ink transition hover:bg-brand-strong"
            >
              + 나도 태깅해 승격
            </button>
          ) : null}
        </div>
      </div>
    );
  };

  return (
    <div className="flex flex-col overflow-hidden rounded-3xl border border-line bg-surface shadow-float">
      {/* 상단: 승화 스토리 리플레이 컨트롤 */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-surface-2/40 px-4 py-3">
        <div>
          <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-brand">TASTE ALCHEMY STORY</p>
          <p className="text-xs font-semibold text-ink">한 사람의 발견이 지인의 태깅을 만나 ‘공동 맛집’으로 승화되는 3단계</p>
        </div>
        <div className="flex items-center gap-1.5">
          {[1, 2, 3].map((step) => (
            <button
              key={step}
              type="button"
              onClick={() => {
                setPlaying(false);
                setReplayStep(step);
              }}
              className={`rounded-full border px-2.5 py-1 text-[11px] font-bold transition ${
                replayStep === step ? 'border-brand bg-brand-soft text-brand' : 'border-line bg-surface text-ink-muted hover:text-ink'
              }`}
            >
              Stage {step}
            </button>
          ))}
          <button
            type="button"
            onClick={startReplay}
            className="rounded-full bg-brand px-3.5 py-1 text-xs font-bold text-brand-ink shadow-sm transition hover:bg-brand-strong"
          >
            {playing ? '승화 재생 중…' : '▶ 승화 리플레이'}
          </button>
        </div>
      </div>

      {/* 3단계 승화 캔버스 */}
      <div className="grid grid-cols-1 gap-3 p-4 md:grid-cols-3">
        {/* Stage 1 */}
        <div className="flex flex-col gap-2.5 rounded-2xl border border-dashed border-line bg-canvas/50 p-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-extrabold text-ink-muted">1. 첫 발견 · 씨앗</span>
            <span className="rounded-full bg-surface-2 px-2 py-0.5 text-[10px] font-bold text-ink-muted">{stages.stage1.length}곳</span>
          </div>
          <p className="text-[11px] text-ink-muted">나 혼자 알거나 지인 1명이 먼저 발견한 맛집</p>
          <div className="flex flex-col gap-2">{stages.stage1.map((pl) => renderCard(pl, 1))}</div>
        </div>

        {/* Stage 2 */}
        <div className="flex flex-col gap-2.5 rounded-2xl border border-accent/30 bg-accent/[0.03] p-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-extrabold text-accent">2. 지인 공감 · 공동 맛집</span>
            <span className="rounded-full bg-accent/15 px-2 py-0.5 text-[10px] font-bold text-accent">{stages.stage2.length}곳</span>
          </div>
          <p className="text-[11px] text-ink-muted">2명 이상의 취향이 겹치며 검증된 맛집</p>
          <div className="flex flex-col gap-2">
            {stages.stage2.length > 0 ? (
              stages.stage2.map((pl) => renderCard(pl, 2))
            ) : (
              <p className="py-8 text-center text-xs text-ink-muted">Stage 2에서 지인 공감이 쌓여요</p>
            )}
          </div>
        </div>

        {/* Stage 3 */}
        <div className="flex flex-col gap-2.5 rounded-2xl border border-brand/45 bg-brand-soft/45 p-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-extrabold text-brand">3. 우리 네트워크 전설 ★</span>
            <span className="rounded-full bg-brand px-2 py-0.5 text-[10px] font-bold text-brand-ink">{stages.stage3.length}곳</span>
          </div>
          <p className="text-[11px] text-ink-muted">3명 이상 함께 인정한 실패 없는 공동 단골 허브</p>
          <div className="flex flex-col gap-2">
            {stages.stage3.length > 0 ? (
              stages.stage3.map((pl) => renderCard(pl, 3))
            ) : (
              <p className="py-8 text-center text-xs text-ink-muted">Stage 3에서 단골 허브로 승화돼요</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
