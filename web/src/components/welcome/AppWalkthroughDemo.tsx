'use client';
// 구현된 고고맛집 기능(북마크 기록 · MY 공유 범위/3D 플립 · 친구 한줄 메모/아바타 그룹/지도 앱 연동)을
// 직접 눌러 체험해 볼 수 있는 경량 인터랙티브 데모.
import { useState } from 'react';
import { AvatarGroup, type AvatarGroupItem } from '@/components/ui/AvatarGroup';
import { LinkButton } from '@/components/ui/Button';
import { SketchCategoryIcon } from '@/components/ui/SketchCategoryIcon';
import { VISIBILITY_ICONS } from '@/components/ui/SketchIcons';
import { buildExternalMapUrl, EXTERNAL_MAP_LABELS, EXTERNAL_MAP_TARGETS } from '@/lib/deeplink';
import type { Visibility } from '@/types/api';

type DemoStep = 0 | 1 | 2;

const STEPS: ReadonlyArray<{ no: string; label: string; title: string }> = [
  { no: '01', label: '북마크', title: '다녀온 곳 기록하기' },
  { no: '02', label: 'MY', title: '공유 범위 · 카드 뒤집기' },
  { no: '03', label: '친구', title: '한줄 메모 · 지도 이동' },
];

const PLACE_PRESETS = [
  { name: '한정선', region: '서울 성수', category: '디저트카페', area: 'seongsu' as const, defaultMemo: '생과일 찹쌀떡 줄 서서 사 먹어도 안 아까움' },
  { name: '명동교자', region: '서울 명동', category: '국수', area: 'euljiro' as const, defaultMemo: '진한 닭육수 칼국수에 마늘김치 조합 최고' },
  { name: '진미통닭', region: '수원 팔달', category: '치킨', area: 'suwon' as const, defaultMemo: '갓 튀긴 바삭한 옛날통닭 원조' },
] as const;

const VIS_OPTIONS: ReadonlyArray<{ value: Visibility; label: string; desc: string }> = [
  { value: 'private', label: '나만 보기', desc: '나만 볼 수 있어요' },
  { value: 'friends', label: '친구 공개', desc: '맞팔 친구에게 공개돼요' },
  { value: 'link', label: '전체공개', desc: '누구나 볼 수 있어요' },
];

const FRIEND_MEMOS = [
  { id: 'f1', name: '민준', memo: '주말엔 오픈런 추천해요!' },
  { id: 'f2', name: '서연', memo: '여기 진짜 두 번 넘게 갔어요' },
  { id: 'f3', name: '지훈', memo: '포장해서 먹어도 맛있음' },
] as const;

export function AppWalkthroughDemo({ ctaHref }: { ctaHref: string }) {
  const [step, setStep] = useState<DemoStep>(0);
  const [presetIdx, setPresetIdx] = useState(0);
  const [myMemo, setMyMemo] = useState<string>(PLACE_PRESETS[0].defaultMemo);
  const [visibility, setVisibility] = useState<Visibility>('friends');
  const [flipped, setFlipped] = useState(false);
  const [activeFriendIds, setActiveFriendIds] = useState<string[]>(['f1']);

  const place = PLACE_PRESETS[presetIdx];
  const currentVis = VIS_OPTIONS.find((v) => v.value === visibility) ?? VIS_OPTIONS[1];
  const selectedFriends = FRIEND_MEMOS.filter((f) => activeFriendIds.includes(f.id));

  const avatars: AvatarGroupItem[] = [
    ...selectedFriends.map((f) => ({ id: f.id, name: f.name, highlight: false })),
    { id: 'me', name: '나', highlight: true },
  ];
  const latestMemo = selectedFriends[0]?.memo ?? (myMemo.trim() || place.defaultMemo);

  function selectPreset(idx: number) {
    setPresetIdx(idx);
    setMyMemo(PLACE_PRESETS[idx].defaultMemo);
  }

  function toggleFriend(id: string) {
    setActiveFriendIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [id, ...prev],
    );
  }

  return (
    <div className="flex flex-col gap-[var(--spacing-04)]">
      {/* 3단계 스텝퍼 */}
      <ol aria-label="체험 단계" className="grid grid-cols-3 gap-[var(--spacing-02)]">
        {STEPS.map((s, idx) => {
          const i = idx as DemoStep;
          const active = step === i;
          return (
            <li key={s.no}>
              <button
                type="button"
                onClick={() => setStep(i)}
                aria-current={active ? 'step' : undefined}
                className={`flex min-h-11 w-full cursor-pointer flex-col items-center justify-center rounded-[var(--radius-control)] border px-2 py-1.5 text-center transition active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand ${
                  active
                    ? 'border-brand/70 bg-brand-soft text-ink'
                    : 'border-line bg-surface-2/50 text-ink-muted hover:text-ink'
                }`}
              >
                <span className={`font-mono text-[10px] font-bold leading-none ${active ? 'text-brand' : 'text-ink-muted'}`}>
                  {s.no}
                </span>
                <span className="mt-0.5 text-xs font-bold leading-tight">{s.label}</span>
              </button>
            </li>
          );
        })}
      </ol>

      {/* 라이브 미리보기 카드 (MY 카드와 동일한 구조 + 3D 플립) */}
      <div className="mx-auto w-full max-w-[260px] [perspective:1000px]">
        <div
          style={{
            transformStyle: 'preserve-3d',
            WebkitTransformStyle: 'preserve-3d',
            transform: flipped ? 'rotateY(180deg)' : 'rotateY(0deg)',
          }}
          className="relative min-h-[160px] w-full transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
        >
          {/* 앞면 */}
          <div
            aria-hidden={flipped}
            style={{
              transform: 'rotateY(0deg) translateZ(1px)',
              backfaceVisibility: 'hidden',
              WebkitBackfaceVisibility: 'hidden',
            }}
            className={`flex min-h-[160px] flex-col justify-between rounded-[var(--radius-control)] border transition-opacity duration-200 ${
              visibility !== 'private' && selectedFriends.length > 0
                ? 'border-brand/55 bg-brand-soft/45'
                : 'border-line bg-surface'
            } ${flipped ? 'pointer-events-none opacity-0' : 'opacity-100'}`}
          >
            <div className="flex h-[52px] items-center justify-between gap-2 rounded-t-[calc(var(--radius-control)-1px)] border-b border-line/50 bg-surface-2/60 px-3">
              <span className="place-medallion flex h-8 w-8 items-center justify-center rounded-full">
                <SketchCategoryIcon category={place.category} size={16} className="place-medallion-icon" />
              </span>
              <button
                type="button"
                onClick={() => setFlipped(true)}
                className={`inline-flex cursor-pointer items-center gap-1 rounded-[var(--radius-nested)] border px-2 py-0.5 text-[10px] font-bold ${
                  visibility === 'private'
                    ? 'border-line bg-surface text-ink-muted'
                    : 'border-brand/40 bg-brand-soft text-brand'
                }`}
              >
                <span>{currentVis.label}</span>
                <span aria-hidden="true">↻</span>
              </button>
            </div>
            <div className="px-3 py-2.5">
              <p className="truncate text-sm font-bold text-ink">{place.name}</p>
              <p className="mt-0.5 truncate text-[11px] font-medium text-ink-muted">
                {place.region} · {place.category}
              </p>
            </div>
            <div className="flex items-center gap-2 rounded-b-[calc(var(--radius-control)-1px)] border-t border-line/60 bg-surface-2/40 px-3 py-2">
              <AvatarGroup items={avatars} max={3} size="sm" reverseOrder label="체험 참여자" />
              <span className="min-w-0 flex-1 truncate text-[11px] font-medium text-ink/90">
                {latestMemo}
              </span>
            </div>
          </div>

          {/* 뒷면 */}
          <div
            aria-hidden={!flipped}
            onClick={() => setFlipped(false)}
            style={{
              transform: 'rotateY(180deg) translateZ(1px)',
              backfaceVisibility: 'hidden',
              WebkitBackfaceVisibility: 'hidden',
            }}
            className={`absolute inset-0 flex cursor-pointer flex-col justify-between rounded-[var(--radius-control)] border border-brand/55 bg-surface p-3 shadow-md transition-opacity duration-200 ${
              flipped ? 'opacity-100' : 'pointer-events-none opacity-0'
            }`}
          >
            <div className="flex items-center justify-between border-b border-line/60 pb-2">
              <span className="truncate text-xs font-bold text-ink">{place.name}</span>
              <span className="text-xs font-bold text-ink-muted">↻ 앞면</span>
            </div>
            <dl className="space-y-2 py-2 text-[11px]">
              <div className="flex items-center justify-between">
                <dt className="font-semibold text-ink-muted">MY 등록</dt>
                <dd className="rounded-full bg-brand-soft px-2 py-0.5 text-[10px] font-bold text-brand">
                  ✓ MY 등록됨
                </dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="font-semibold text-ink-muted">공개 범위</dt>
                <dd className="font-bold text-ink">{currentVis.label}</dd>
              </div>
              <p className="text-right text-[10px] text-ink-muted">{currentVis.desc}</p>
            </dl>
            <span className="text-center text-[10px] font-semibold text-brand">탭하면 앞면으로 돌아가요</span>
          </div>
        </div>
      </div>

      {/* 단계별 조작 패널 */}
      <div className="rounded-[var(--radius-control)] border border-line bg-surface-2/40 p-[var(--spacing-04)]">
        {step === 0 ? (
          <div className="space-y-3">
            <p className="text-xs font-bold text-ink">1. 맛집을 고르고 한줄 메모를 적어 보세요</p>
            <div className="flex flex-wrap gap-1.5">
              {PLACE_PRESETS.map((p, idx) => (
                <button
                  key={p.name}
                  type="button"
                  onClick={() => selectPreset(idx)}
                  className={`cursor-pointer rounded-full border px-3 py-1 text-xs font-semibold transition ${
                    presetIdx === idx
                      ? 'border-brand bg-brand-soft text-brand'
                      : 'border-line bg-surface text-ink-muted hover:text-ink'
                  }`}
                >
                  {p.name}
                </button>
              ))}
            </div>
            <input
              type="text"
              maxLength={40}
              value={myMemo}
              onChange={(e) => setMyMemo(e.target.value)}
              aria-label="체험 한줄 메모"
              placeholder="한줄 메모 입력 (최대 40자)"
              className="min-h-10 w-full rounded-[var(--radius-control)] border border-line bg-surface px-3 text-xs font-medium text-ink focus:border-brand focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setStep(1)}
              className="inline-flex min-h-9 w-full cursor-pointer items-center justify-center rounded-full bg-brand text-xs font-bold text-brand-ink transition hover:bg-brand-strong"
            >
              다음: MY 공유 범위 설정 →
            </button>
          </div>
        ) : null}

        {step === 1 ? (
          <div className="space-y-3">
            <p className="text-xs font-bold text-ink">2. 장소별 공유 범위를 바꾸고 카드를 뒤집어 보세요</p>
            <div className="grid grid-cols-3 gap-1.5">
              {VIS_OPTIONS.map((opt) => {
                const VisIcon = VISIBILITY_ICONS[opt.value];
                return (
                  <button
                    key={opt.value}
                    type="button"
                    aria-pressed={visibility === opt.value}
                    onClick={() => setVisibility(opt.value)}
                    className={`inline-flex min-h-9 cursor-pointer items-center justify-center gap-1 rounded-full border px-2 text-xs font-bold transition ${
                      visibility === opt.value
                        ? 'border-brand bg-brand-soft text-brand'
                        : 'border-line bg-surface text-ink-muted hover:text-ink'
                    }`}
                  >
                    <VisIcon size={13} />
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setFlipped((f) => !f)}
                className="inline-flex min-h-9 flex-1 cursor-pointer items-center justify-center rounded-full border border-line bg-surface text-xs font-bold text-ink hover:border-brand/50"
              >
                {flipped ? '앞면 보기 ↻' : '카드 뒤집기 ↻'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setFlipped(false);
                  setStep(2);
                }}
                className="inline-flex min-h-9 flex-1 cursor-pointer items-center justify-center rounded-full bg-brand text-xs font-bold text-brand-ink hover:bg-brand-strong"
              >
                다음: 친구 메모 →
              </button>
            </div>
          </div>
        ) : null}

        {step === 2 ? (
          <div className="space-y-3">
            <p className="text-xs font-bold text-ink">3. 친구 한줄 메모를 더해 보고 지도 앱으로 열어 보세요</p>
            <div className="flex flex-wrap gap-1.5">
              {FRIEND_MEMOS.map((f) => {
                const on = activeFriendIds.includes(f.id);
                return (
                  <button
                    key={f.id}
                    type="button"
                    aria-pressed={on}
                    onClick={() => toggleFriend(f.id)}
                    className={`cursor-pointer rounded-full border px-3 py-1 text-xs font-bold transition ${
                      on
                        ? 'border-brand bg-brand-soft text-brand'
                        : 'border-line bg-surface text-ink-muted hover:text-ink'
                    }`}
                  >
                    {f.name} {on ? '✓' : '+'}
                  </button>
                );
              })}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {EXTERNAL_MAP_TARGETS.map((target) => (
                <a
                  key={target}
                  href={buildExternalMapUrl(target, { name: place.name, area: place.area })}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-8 flex-1 items-center justify-center whitespace-nowrap rounded-full border border-line bg-surface px-2.5 text-[11px] font-semibold text-ink transition hover:border-brand/50 hover:text-brand"
                >
                  {EXTERNAL_MAP_LABELS[target]}
                </a>
              ))}
            </div>
            <LinkButton href={ctaHref} variant="primary" className="min-h-10 w-full text-xs font-bold">
              지금 바로 시작하기
            </LinkButton>
          </div>
        ) : null}
      </div>
    </div>
  );
}
