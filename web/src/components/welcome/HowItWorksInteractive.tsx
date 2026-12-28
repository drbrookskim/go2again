'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { LinkButton } from '@/components/ui/Button';
import {
  buildExternalMapUrl,
  EXTERNAL_MAP_LABELS,
  EXTERNAL_MAP_TARGETS,
} from '@/lib/deeplink';
import type { Area } from '@/types/api';

type StepIndex = 0 | 1 | 2 | 3;

type DemoFriend = {
  id: string;
  name: string;
  color: string;
  selected: boolean;
  tagged: boolean;
};

type AreaOption = {
  id: Extract<Area, 'seongsu' | 'suwon_ingye' | 'euljiro' | 'yeonnam'>;
  label: string;
};

const AREA_OPTIONS: AreaOption[] = [
  { id: 'seongsu', label: '성수' },
  { id: 'suwon_ingye', label: '수원 인계' },
  { id: 'euljiro', label: '을지로' },
  { id: 'yeonnam', label: '연남' },
];

const OCCASION_OPTIONS = ['해장', '회식', '데이트', '혼밥', '2차'] as const;

const PLACE_PRESETS: Array<{
  name: string;
  area: AreaOption['id'];
  occasion: (typeof OCCASION_OPTIONS)[number];
}> = [
  { name: '성수 골목국수', area: 'seongsu', occasion: '해장' },
  { name: '수원 진미갈비', area: 'suwon_ingye', occasion: '회식' },
  { name: '을지로 노포포차', area: 'euljiro', occasion: '2차' },
  { name: '연남 심야우동', area: 'yeonnam', occasion: '데이트' },
];

const FRIEND_PALETTE = ['#ff6b4a', '#38bdf8', '#a78bfa', '#34d399', '#fb7185', '#fbbf24'];

const INITIAL_FRIENDS: DemoFriend[] = [
  { id: 'minsu', name: '민수', color: FRIEND_PALETTE[0], selected: true, tagged: false },
  { id: 'jieun', name: '지은', color: FRIEND_PALETTE[1], selected: true, tagged: false },
  { id: 'taeho', name: '태호', color: FRIEND_PALETTE[2], selected: true, tagged: false },
  { id: 'seoyeon', name: '서연', color: FRIEND_PALETTE[3], selected: false, tagged: false },
];

const STEPS: Array<{ no: string; tag: string; title: string; shortLabel: string; short: string }> = [
  { no: '01', tag: 'VISIT & TAG', title: '내 맛집 등록', shortLabel: '등록', short: '가서 맛있으면 태깅' },
  { no: '02', tag: 'SHARE', title: '지인에게 공유', shortLabel: '공유', short: '링크 하나로 연결' },
  { no: '03', tag: 'FRIEND TAGS', title: '친구도 태깅', shortLabel: '맞태깅', short: '함께 인정하면 승격' },
  { no: '04', tag: 'ELEVATE', title: '공동 맛집 승화', shortLabel: '승격', short: '네트워크 허브 완성' },
];

const AUTO_DURATIONS_MS = [2800, 2900, 3800, 3800] as const;

// 모바일 화면(약 326px 너비)에서도 글자·노드가 또렷하게 보이도록 420×330 뷰박스 사용
const VIEWBOX_W = 420;
const VIEWBOX_H = 330;
const CENTER_X = 210;
const CENTER_Y = 165;
const ME_POS = { x: 60, y: 102 };
const AREA_POS = { x: 210, y: 32 };
const OCCASION_POS = { x: 210, y: 298 };

const FRIEND_SLOTS = [
  { x: 356, y: 80 },
  { x: 368, y: 172 },
  { x: 348, y: 264 },
  { x: 66, y: 238 },
  { x: 118, y: 50 },
  { x: 302, y: 50 },
];

const SPARK_VECTORS = [
  { tx: 0, ty: -48 },
  { tx: 36, ty: -34 },
  { tx: 50, ty: 0 },
  { tx: 36, ty: 34 },
  { tx: 0, ty: 48 },
  { tx: -36, ty: 34 },
  { tx: -50, ty: 0 },
  { tx: -36, ty: -34 },
];

function computeTier(myTagged: boolean, taggedFriendCount: number) {
  const total = (myTagged ? 1 : 0) + taggedFriendCount;
  if (total === 0) {
    return {
      key: 'draft' as const,
      label: '태깅 대기',
      sub: '맛있음 태깅으로 시작해 보세요',
      radius: 42,
      stroke: 'var(--border)',
      badgeClass: 'border-line bg-surface-2 text-ink-muted',
    };
  }
  if (total === 1) {
    return {
      key: 'solo' as const,
      label: '나만의 맛집',
      sub: 'SOLO · 나만 아는 보석',
      radius: 46,
      stroke: 'var(--brand)',
      badgeClass: 'border-brand/50 bg-brand-soft text-brand',
    };
  }
  if (total === 2) {
    return {
      key: 'shared' as const,
      label: '공동 맛집',
      sub: 'SHARED · 둘이 함께 인정!',
      radius: 52,
      stroke: 'var(--accent)',
      badgeClass: 'border-accent/60 bg-accent/15 text-accent',
    };
  }
  return {
    key: 'hub' as const,
    label: '공동 허브',
    sub: `HUB · ${total}명이 함께 인정!`,
    radius: 58,
    stroke: 'var(--brand)',
    badgeClass: 'border-brand bg-brand text-brand-ink',
  };
}

function makeSlug(name: string) {
  const trimmed = name.trim();
  if (!trimmed) return 'my-place';
  return encodeURIComponent(trimmed.replace(/\s+/g, '-')).slice(0, 18);
}

export function HowItWorksInteractive({ ctaHref }: { ctaHref: string }) {
  const sectionRef = useRef<HTMLDivElement | null>(null);
  const autoTimersRef = useRef<number[]>([]);
  const [inView, setInView] = useState(true);
  const [isAutoPlaying, setIsAutoPlaying] = useState(true);
  const [hasInteracted, setHasInteracted] = useState(false);

  const [step, setStep] = useState<StepIndex>(0);
  const [placeName, setPlaceName] = useState(PLACE_PRESETS[0].name);
  const [area, setArea] = useState<AreaOption['id']>(PLACE_PRESETS[0].area);
  const [occasion, setOccasion] = useState<(typeof OCCASION_OPTIONS)[number]>(PLACE_PRESETS[0].occasion);
  const [myTagged, setMyTagged] = useState(true);
  const [shareSent, setShareSent] = useState(false);
  const [friends, setFriends] = useState<DemoFriend[]>(INITIAL_FRIENDS);
  const [newFriendName, setNewFriendName] = useState('');
  const [friendError, setFriendError] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [burstSeq, setBurstSeq] = useState(1);
  const [burstTone, setBurstTone] = useState<'brand' | 'accent'>('brand');
  const [ticker, setTicker] = useState<string>(
    `나 —[태깅]→ ${PLACE_PRESETS[0].name} · 나만의 맛집으로 등록됐어요`
  );

  const displayPlace = placeName.trim() || '우리 동네 맛집';
  const areaLabel = AREA_OPTIONS.find((a) => a.id === area)?.label ?? '성수';
  const selectedFriends = useMemo(() => friends.filter((f) => f.selected), [friends]);
  const taggedFriends = useMemo(() => friends.filter((f) => f.selected && f.tagged), [friends]);
  const tier = useMemo(() => computeTier(myTagged, taggedFriends.length), [myTagged, taggedFriends.length]);

  const mapPlace = useMemo(() => ({ name: displayPlace, area }), [displayPlace, area]);

  function clearPendingAutoTimers() {
    for (const id of autoTimersRef.current) window.clearTimeout(id);
    autoTimersRef.current = [];
  }

  function triggerBurst(tone: 'brand' | 'accent') {
    setBurstTone(tone);
    setBurstSeq((s) => s + 1);
  }

  function pauseAutoForUser() {
    if (!hasInteracted) setHasInteracted(true);
    if (isAutoPlaying) setIsAutoPlaying(false);
    clearPendingAutoTimers();
  }

  // 뷰포트 안에서만 자동 재생 실행
  useEffect(() => {
    const el = sectionRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        setInView(Boolean(entries[0]?.isIntersecting));
      },
      { threshold: 0.25 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // 자동 재생 안무 (사용자가 입력/조작하기 전까지만 부드럽게 순환)
  useEffect(() => {
    if (!isAutoPlaying || !inView) return;
    clearPendingAutoTimers();

    if (step === 0) {
      setMyTagged(true);
      setShareSent(false);
      setFriends((prev) => prev.map((f) => ({ ...f, tagged: false })));
      setTicker(`나 —[태깅]→ ${displayPlace} · 나만의 맛집 등록!`);
      triggerBurst('brand');
    } else if (step === 1) {
      setMyTagged(true);
      setShareSent(true);
      const names = selectedFriends.map((f) => f.name).join('·') || '지인';
      setTicker(`공유 링크 전송 → ${names} 님에게 ${displayPlace} 연결됨`);
      triggerBurst('brand');
    } else if (step === 2) {
      setMyTagged(true);
      setShareSent(true);
      const targets = selectedFriends.slice(0, 3);
      targets.forEach((target, idx) => {
        const t = window.setTimeout(() => {
          setFriends((prev) =>
            prev.map((f) => (f.id === target.id ? { ...f, tagged: true } : f))
          );
          if (idx === 0) {
            setTicker(`${target.name} 님도 맛있음 태깅 → 공동 맛집 승격!`);
            triggerBurst('accent');
          } else {
            setTicker(`${target.name} 님 합류! → 네트워크 공동 허브로 성장`);
            triggerBurst('brand');
          }
        }, 550 + idx * 950);
        autoTimersRef.current.push(t);
      });
    } else if (step === 3) {
      setTicker(`완성! ${displayPlace} · ${1 + taggedFriends.length}명이 인정한 ${tier.label}`);
      triggerBurst('brand');
    }

    const nextTimer = window.setTimeout(() => {
      setStep((prev) => (((prev + 1) % 4) as StepIndex));
    }, AUTO_DURATIONS_MS[step]);
    autoTimersRef.current.push(nextTimer);

    return () => clearPendingAutoTimers();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAutoPlaying, inView, step]);

  // Step 01 액션
  function handleTagMyPlace() {
    pauseAutoForUser();
    setMyTagged(true);
    triggerBurst('brand');
    setTicker(`나 —[태깅]→ ${displayPlace} · 나만의 맛집으로 등록했어요`);
    setStep(1);
  }

  // Step 02 친구 토글
  function handleToggleFriendSelect(id: string) {
    pauseAutoForUser();
    setFriends((prev) =>
      prev.map((f) => {
        if (f.id !== id) return f;
        const nextSelected = !f.selected;
        return { ...f, selected: nextSelected, tagged: nextSelected ? f.tagged : false };
      })
    );
  }

  function handleAddFriend() {
    pauseAutoForUser();
    const trimmed = newFriendName.trim();
    if (!trimmed) {
      setFriendError('지인 이름을 입력해 주세요');
      return;
    }
    if (trimmed.length > 8) {
      setFriendError('이름은 8자 이내로 적어 주세요');
      return;
    }
    if (friends.some((f) => f.name === trimmed)) {
      setFriendError('이미 목록에 있는 이름이에요');
      return;
    }
    if (friends.length >= FRIEND_SLOTS.length) {
      setFriendError('데모에서는 최대 6명까지 추가할 수 있어요');
      return;
    }
    const id = `custom-${Date.now()}`;
    const color = FRIEND_PALETTE[friends.length % FRIEND_PALETTE.length];
    setFriends((prev) => [...prev, { id, name: trimmed, color, selected: true, tagged: false }]);
    setNewFriendName('');
    setFriendError(null);
    setTicker(`${trimmed} 님을 공유 대상에 추가했어요`);
  }

  function handleShareToFriends() {
    pauseAutoForUser();
    if (selectedFriends.length === 0) {
      setFriendError('최소 1명의 지인을 선택해 주세요');
      return;
    }
    setFriendError(null);
    setMyTagged(true);
    setShareSent(true);
    triggerBurst('brand');
    setTicker(
      `공유 완료 → ${selectedFriends.map((f) => f.name).join(', ')} 님과 '${displayPlace}' 연결됨`
    );
    setStep(2);
  }

  // Step 03 친구 맞태깅
  function handleToggleFriendTag(id: string) {
    pauseAutoForUser();
    setShareSent(true);
    setMyTagged(true);
    setFriends((prev) => {
      const target = prev.find((f) => f.id === id);
      if (!target || !target.selected) return prev;
      const nextTagged = !target.tagged;
      const updated = prev.map((f) => (f.id === id ? { ...f, tagged: nextTagged } : f));
      const newCount = updated.filter((f) => f.selected && f.tagged).length;
      if (nextTagged) {
        triggerBurst(newCount >= 2 ? 'brand' : 'accent');
        const nextTier = computeTier(true, newCount);
        setTicker(`${target.name} 님도 맛있음 태깅! → ${nextTier.label} (${1 + newCount}명 인정)`);
      } else {
        setTicker(`${target.name} 님의 태깅을 취소했어요`);
      }
      return updated;
    });
  }

  function handleSimulateAllFriendTags() {
    pauseAutoForUser();
    setShareSent(true);
    setMyTagged(true);
    clearPendingAutoTimers();
    const pending = selectedFriends.filter((f) => !f.tagged);
    const targets = pending.length > 0 ? pending : selectedFriends;
    if (pending.length === 0) {
      setFriends((prev) => prev.map((f) => ({ ...f, tagged: false })));
    }
    targets.forEach((target, idx) => {
      const t = window.setTimeout(() => {
        setFriends((prev) => {
          const updated = prev.map((f) => (f.id === target.id ? { ...f, tagged: true } : f));
          const cnt = updated.filter((f) => f.selected && f.tagged).length;
          const nextTier = computeTier(true, cnt);
          setTicker(`${target.name} 님 맞태깅 → ${nextTier.label} 승격! (${1 + cnt}명 인정)`);
          return updated;
        });
        triggerBurst(idx === targets.length - 1 ? 'brand' : 'accent');
      }, idx * 420);
      autoTimersRef.current.push(t);
    });
  }

  function handleCopyMockLink() {
    pauseAutoForUser();
    setCopiedLink(true);
    setTicker(`공유 링크를 복사했어요 · go2again.app/m/me?p=${makeSlug(displayPlace)}`);
    window.setTimeout(() => setCopiedLink(false), 1800);
  }

  function handleReset() {
    clearPendingAutoTimers();
    setStep(0);
    setMyTagged(true);
    setShareSent(false);
    setFriends(INITIAL_FRIENDS);
    setNewFriendName('');
    setFriendError(null);
    setIsAutoPlaying(false);
    setHasInteracted(true);
    triggerBurst('brand');
    setTicker(`초기화 완료! 원하는 맛집 이름을 입력하고 다시 시작해 보세요`);
  }

  function handleNodeClickFriend(friend: DemoFriend) {
    pauseAutoForUser();
    if (step === 0 || step === 1) {
      handleToggleFriendSelect(friend.id);
      return;
    }
    if (!friend.selected) {
      setFriends((prev) =>
        prev.map((f) => (f.id === friend.id ? { ...f, selected: true, tagged: true } : f))
      );
      setShareSent(true);
      triggerBurst('accent');
      setTicker(`${friend.name} 님 연결 + 맛있음 태깅 완료!`);
      return;
    }
    handleToggleFriendTag(friend.id);
  }

  const totalAgreed = (myTagged ? 1 : 0) + taggedFriends.length;
  const progressPct = Math.min(100, Math.round((totalAgreed / 3) * 100));

  return (
    <div ref={sectionRef} className="relative flex flex-col gap-[var(--spacing-04)]">
      {/* 상단 헤더 (모바일 단일 컬럼, 한 화면 내 스텝·그래프가 함께 들어오도록 컴팩트 구성) */}
      <div className="flex flex-col gap-[var(--spacing-03)]">
        <div className="flex items-center justify-between gap-[var(--spacing-02)]">
          <p className="min-w-0 truncate font-mono text-[11px] font-bold uppercase tracking-[0.12em] text-brand">
            How it works · Demo
          </p>
          <div className="flex shrink-0 items-center gap-[var(--spacing-02)]">
            <button
              type="button"
              onClick={() => {
                if (isAutoPlaying) {
                  setIsAutoPlaying(false);
                  clearPendingAutoTimers();
                } else {
                  setHasInteracted(false);
                  setIsAutoPlaying(true);
                }
              }}
              aria-pressed={isAutoPlaying}
              className="inline-flex min-h-8 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border border-line bg-surface-2 px-3 text-[11px] font-bold text-ink transition hover:border-brand/50 hover:bg-brand-soft hover:text-brand active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
            >
              <span
                aria-hidden="true"
                className={`inline-block h-1.5 w-1.5 rounded-full ${
                  isAutoPlaying ? 'bg-accent animate-pulse' : 'bg-ink-muted/60'
                }`}
              />
              {isAutoPlaying ? '자동 재생 중' : '자동 재생'}
            </button>
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex min-h-8 cursor-pointer items-center whitespace-nowrap rounded-full border border-line bg-surface-2/70 px-3 text-[11px] font-semibold text-ink-muted transition hover:bg-surface-2 hover:text-ink active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
            >
              초기화
            </button>
          </div>
        </div>
        <div>
          <h2 className="text-lg font-bold leading-[1.3] tracking-[-0.015em] text-ink">
            내 맛집이 <em className="font-serif italic text-brand">공동 맛집</em>으로 자라는 과정
          </h2>
          <p className="mt-[var(--spacing-01)] text-xs font-medium leading-[1.45] text-ink-muted">
            맛집·지인을 직접 넣어 보면 관계 네트워크가 실시간으로 반응하며 승격돼요.
          </p>
        </div>
      </div>

      {/* 4단계 진행 레일 — 모바일 1행 4열 컴팩트 스텝퍼 (그래프와 함께 첫 뷰에 노출) */}
      <ol
        aria-label="작동 단계"
        className="grid grid-cols-4 gap-[var(--spacing-02)]"
      >
        {STEPS.map((s, idx) => {
          const i = idx as StepIndex;
          const active = step === i;
          const passed = step > i;
          return (
            <li key={s.no} className="min-w-0">
              <button
                type="button"
                onClick={() => {
                  pauseAutoForUser();
                  setStep(i);
                  if (i >= 1) setShareSent(true);
                  if (i >= 0) setMyTagged(true);
                }}
                aria-current={active ? 'step' : undefined}
                aria-label={`${s.no} ${s.title}`}
                className={`relative flex min-h-[54px] w-full cursor-pointer flex-col items-center justify-center gap-0.5 overflow-hidden rounded-[var(--radius-control)] border px-1 py-[var(--spacing-02)] text-center transition active:scale-[0.97] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand ${
                  active
                    ? 'border-brand/70 bg-brand-soft shadow-sm'
                    : passed
                      ? 'border-line bg-surface-2/75 hover:bg-surface-2'
                      : 'border-line/70 bg-canvas/70 hover:bg-surface-2/60'
                }`}
              >
                <span
                  className={`flex items-center gap-1 font-mono text-[11px] font-bold leading-none ${
                    active ? 'text-brand' : passed ? 'text-ink' : 'text-ink-muted'
                  }`}
                >
                  <span>{s.no}</span>
                  {passed ? (
                    <span aria-hidden="true" className="text-[10px] text-brand">
                      ✓
                    </span>
                  ) : null}
                </span>
                <span
                  className={`whitespace-nowrap text-xs font-bold leading-tight ${
                    active ? 'text-ink' : 'text-ink-muted'
                  }`}
                >
                  {s.shortLabel}
                </span>
                {active && isAutoPlaying && inView ? (
                  <span
                    key={`prog-${step}`}
                    aria-hidden="true"
                    className="hiw-progress-bar absolute bottom-0 left-0 right-0 h-0.5 bg-brand"
                    style={{ animationDuration: `${AUTO_DURATIONS_MS[step]}ms` }}
                  />
                ) : null}
              </button>
            </li>
          );
        })}
      </ol>

      {/* 메인 무대: 모바일 단일 컬럼 (위: 라이브 네트워크, 아래: 단계별 터치 컨트롤 패널) */}
      <div className="flex flex-col gap-[var(--spacing-04)]">
        {/* 하단: 사용자 입력 패널 */}
        <div className="order-last flex flex-col justify-between rounded-[var(--radius-panel)] border border-line bg-surface-2/55 p-[var(--spacing-04)]">
          {step === 0 ? (
            <div className="space-y-4">
              <div>
                <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-brand">
                  Step 01 · Input
                </p>
                <h3 className="mt-1 text-xl font-bold text-ink">최근 맛있게 간 곳을 적어 보세요</h3>
                <p className="mt-1 text-xs text-ink-muted">
                  별점·리뷰 0자! 이름만 적고 태깅하면 내 맛집 노드가 생겨요.
                </p>
              </div>

              <div>
                <label htmlFor="hiw-place-input" className="block text-xs font-bold text-ink">
                  맛집 이름
                </label>
                <input
                  id="hiw-place-input"
                  type="text"
                  maxLength={20}
                  value={placeName}
                  onFocus={pauseAutoForUser}
                  onChange={(e) => {
                    pauseAutoForUser();
                    setPlaceName(e.target.value);
                  }}
                  placeholder="예: 인계동 진미갈비"
                  className="mt-1.5 w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 text-sm font-medium text-ink placeholder:text-ink-muted/70 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/25"
                />
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {PLACE_PRESETS.map((preset) => (
                    <button
                      key={preset.name}
                      type="button"
                      onClick={() => {
                        pauseAutoForUser();
                        setPlaceName(preset.name);
                        setArea(preset.area);
                        setOccasion(preset.occasion);
                        setMyTagged(true);
                        triggerBurst('brand');
                        setTicker(`예시 선택: '${preset.name}' (${preset.occasion})`);
                      }}
                      className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold transition ${
                        placeName === preset.name
                          ? 'border-brand bg-brand-soft text-brand'
                          : 'border-line bg-surface text-ink-muted hover:border-brand/50 hover:text-ink'
                      }`}
                    >
                      {preset.name}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-[var(--spacing-04)]">
                <div>
                  <span className="block text-xs font-bold text-ink">동네</span>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {AREA_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          pauseAutoForUser();
                          setArea(opt.id);
                        }}
                        className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold transition ${
                          area === opt.id
                            ? 'border-brand bg-brand text-brand-ink'
                            : 'border-line bg-surface text-ink-muted hover:text-ink'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <span className="block text-xs font-bold text-ink">어떤 기분/상황?</span>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {OCCASION_OPTIONS.map((occ) => (
                      <button
                        key={occ}
                        type="button"
                        onClick={() => {
                          pauseAutoForUser();
                          setOccasion(occ);
                        }}
                        className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold transition ${
                          occasion === occ
                            ? 'border-accent bg-accent text-accent-ink'
                            : 'border-line bg-surface text-ink-muted hover:text-ink'
                        }`}
                      >
                        #{occ}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={handleTagMyPlace}
                className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-full bg-brand px-5 py-2.5 text-sm font-extrabold text-brand-ink transition hover:bg-brand-strong"
              >
                맛있음 태깅하고 지인에게 공유하기 →
              </button>
            </div>
          ) : null}

          {step === 1 ? (
            <div className="space-y-4">
              <div>
                <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-brand">
                  Step 02 · Share
                </p>
                <h3 className="mt-1 text-xl font-bold text-ink">
                  <span className="text-brand">{displayPlace}</span>을 누구와 공유할까요?
                </h3>
                <p className="mt-1 text-xs text-ink-muted">
                  친구를 고르거나 직접 이름을 추가해 보세요. 오른쪽 그래프에 즉시 이어져요.
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                {friends.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => handleToggleFriendSelect(f.id)}
                    aria-pressed={f.selected}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-bold transition ${
                      f.selected
                        ? 'border-brand bg-brand-soft text-ink shadow-sm'
                        : 'border-line bg-surface text-ink-muted hover:border-brand/40'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className="inline-block h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: f.selected ? f.color : 'var(--border)' }}
                    />
                    {f.name}
                    <span className="text-[10px] opacity-80">{f.selected ? '✓' : '+'}</span>
                  </button>
                ))}
              </div>

              <div>
                <label htmlFor="hiw-friend-input" className="block text-xs font-bold text-ink">
                  내 지인 이름 직접 추가
                </label>
                <div className="mt-1.5 flex gap-2">
                  <input
                    id="hiw-friend-input"
                    type="text"
                    maxLength={8}
                    value={newFriendName}
                    onFocus={pauseAutoForUser}
                    onChange={(e) => {
                      pauseAutoForUser();
                      setNewFriendName(e.target.value);
                      if (friendError) setFriendError(null);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddFriend();
                      }
                    }}
                    placeholder="예: 현우, 유진"
                    className="min-w-0 flex-1 rounded-xl border border-line bg-surface px-3 py-2 text-sm text-ink placeholder:text-ink-muted/70 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/25"
                  />
                  <button
                    type="button"
                    onClick={handleAddFriend}
                    className="shrink-0 rounded-xl border border-line bg-surface-2 px-3.5 py-2 text-xs font-bold text-ink transition hover:border-brand/60"
                  >
                    + 추가
                  </button>
                </div>
                {friendError ? (
                  <p role="alert" className="mt-1 text-[11px] font-semibold text-accent">
                    {friendError}
                  </p>
                ) : null}
              </div>

              <div className="flex items-center justify-between gap-2 rounded-xl border border-dashed border-brand/40 bg-surface px-3 py-2">
                <span className="truncate font-mono text-[11px] text-ink-muted">
                  go2again.app/m/me?p={makeSlug(displayPlace)}
                </span>
                <button
                  type="button"
                  onClick={handleCopyMockLink}
                  className="shrink-0 rounded-full bg-surface-2 px-2.5 py-1 text-[11px] font-bold text-brand hover:bg-brand-soft"
                >
                  {copiedLink ? '복사됨 ✓' : '링크 체험'}
                </button>
              </div>

              <button
                type="button"
                onClick={handleShareToFriends}
                className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-full bg-accent px-5 py-2.5 text-sm font-extrabold text-accent-ink transition hover:bg-accent-strong"
              >
                선택한 {selectedFriends.length}명에게 공유하기 →
              </button>
            </div>
          ) : null}

          {step === 2 ? (
            <div className="space-y-4">
              <div>
                <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-accent">
                  Step 03 · Co-Tag
                </p>
                <h3 className="mt-1 text-xl font-bold text-ink">공유받은 친구도 맛있다고 태깅하면?</h3>
                <p className="mt-1 text-xs text-ink-muted">
                  아래 친구 버튼을 눌러 <strong className="text-ink">맞태깅</strong>을 직접 발생시켜 보세요!
                </p>
              </div>

              {/* 승격 게이지 (레퍼런스 프로그레스 바 카드 스타일) */}
              <div className="soft-card rounded-[var(--radius-panel)] p-[var(--spacing-04)]">
                <div className="flex items-center justify-between gap-[var(--spacing-03)]">
                  <span className="min-w-0 truncate text-xs font-bold text-ink">공동 맛집 승격 게이지</span>
                  <span className="shrink-0 font-mono text-xs font-bold tabular-nums text-ink">
                    {progressPct}%
                  </span>
                </div>
                <div className="mt-[var(--spacing-03)] h-2.5 w-full overflow-hidden rounded-full bg-surface-2">
                  <div
                    className="h-full rounded-full bg-ink transition-all duration-500"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
                <div className="mt-[var(--spacing-03)] flex items-center justify-between gap-[var(--spacing-02)]">
                  <p className="min-w-0 truncate text-[11px] font-medium text-ink-muted">
                    {totalAgreed}명 인정 · 2명 공동 맛집 · 3명+ 허브
                  </p>
                  <span className={`shrink-0 whitespace-nowrap rounded-full border px-2 py-0.5 text-[10px] font-bold ${tier.badgeClass}`}>
                    {tier.label}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-[var(--spacing-02)]">
                {selectedFriends.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => handleToggleFriendTag(f.id)}
                    aria-pressed={f.tagged}
                    className={`flex min-h-11 w-full min-w-0 cursor-pointer items-center justify-between gap-[var(--spacing-02)] rounded-[var(--radius-control)] border px-[var(--spacing-03)] py-[var(--spacing-02)] text-left text-xs font-bold transition active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand ${
                      f.tagged
                        ? 'border-accent/60 bg-accent/15 text-ink shadow-sm'
                        : 'border-line bg-surface text-ink-muted hover:border-brand/60 hover:text-ink'
                    }`}
                  >
                    <span className="inline-flex min-w-0 items-center gap-[var(--spacing-02)]">
                      <span
                        aria-hidden="true"
                        className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-extrabold text-white"
                        style={{ backgroundColor: f.color }}
                      >
                        {f.name.slice(0, 1)}
                      </span>
                      <span className="truncate">{f.name}</span>
                    </span>
                    <span className={`shrink-0 whitespace-nowrap text-[11px] ${f.tagged ? 'text-accent' : 'text-brand'}`}>
                      {f.tagged ? '✓' : '+'}
                    </span>
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-[var(--spacing-02)]">
                <button
                  type="button"
                  onClick={handleSimulateAllFriendTags}
                  className="inline-flex min-h-11 w-full cursor-pointer items-center justify-center whitespace-nowrap rounded-full border border-brand/50 bg-brand-soft px-2 text-xs font-bold text-brand transition hover:bg-brand/20 active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
                >
                  모두 함께 태깅 보기
                </button>
                <button
                  type="button"
                  onClick={() => {
                    pauseAutoForUser();
                    setStep(3);
                    triggerBurst('brand');
                  }}
                  className="inline-flex min-h-11 w-full cursor-pointer items-center justify-center whitespace-nowrap rounded-full bg-brand px-2 text-xs font-extrabold text-brand-ink transition hover:bg-brand-strong active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
                >
                  승격 결과 보기 →
                </button>
              </div>
            </div>
          ) : null}

          {step === 3 ? (
            <div className="space-y-4">
              <div>
                <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-brand">
                  Step 04 · Result
                </p>
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  <h3 className="text-xl font-bold text-ink">{displayPlace}</h3>
                  <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-extrabold ${tier.badgeClass}`}>
                    {tier.label}
                  </span>
                </div>
                <p className="mt-1 text-xs text-ink-muted">
                  방금 입력하신 내용으로 완성된 온톨로지 관계예요.
                </p>
              </div>

              {/* 온톨로지 연결 경로 카드 (레퍼런스 노선 카드 스타일) */}
              <div className="soft-card rounded-[var(--radius-panel)] p-[var(--spacing-04)]">
                <div className="flex items-center gap-[var(--spacing-03)]">
                  <div className="shrink-0">
                    <p className="text-sm font-bold leading-none text-ink">나</p>
                    <p className="mt-1 text-[11px] font-medium text-ink-muted">
                      {taggedFriends.length > 0 ? `+${taggedFriends.map((f) => f.name).join('·')}` : '단독 태깅'}
                    </p>
                  </div>
                  <div className="flex min-w-0 flex-1 flex-col items-center">
                    <span className="font-mono text-[10px] font-semibold text-ink-muted">
                      {taggedFriends.length > 0 ? '맞태깅 연결' : '태깅 연결'}
                    </span>
                    <div className="mt-1 flex w-full items-center">
                      <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full border-2 border-ink bg-surface" />
                      <span aria-hidden="true" className="h-[2px] flex-1 bg-gradient-to-r from-brand to-accent" />
                      <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full bg-brand" />
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-sm font-bold leading-none text-ink">{tier.label}</p>
                    <p className="mt-1 font-mono text-[11px] font-semibold text-brand">
                      {totalAgreed}명 인정
                    </p>
                  </div>
                </div>
                <div className="mt-[var(--spacing-03)] flex flex-wrap items-center gap-1.5 border-t border-line/60 pt-[var(--spacing-03)] text-[11px]">
                  <span className="rounded-full bg-surface-2 px-2.5 py-0.5 font-semibold text-ink">
                    {areaLabel}
                  </span>
                  <span className="rounded-full bg-surface-2 px-2.5 py-0.5 font-semibold text-ink">
                    #{occasion}
                  </span>
                  {taggedFriends.length === 0 ? (
                    <span className="text-ink-muted">Step 03에서 친구 맞태깅 체험</span>
                  ) : null}
                </div>
              </div>

              {/* 외부 지도 바로가기 — 모바일 3열 균등 1줄 정렬 */}
              <div>
                <p className="text-[11px] font-bold text-ink-muted">
                  위치·길찾기는 쓰던 지도 앱으로 바로 열어요
                </p>
                <div className="mt-[var(--spacing-02)] grid grid-cols-3 gap-[var(--spacing-02)]">
                  {EXTERNAL_MAP_TARGETS.map((target) => (
                    <a
                      key={target}
                      href={buildExternalMapUrl(target, mapPlace)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-10 min-w-0 cursor-pointer items-center justify-center whitespace-nowrap rounded-full border border-line bg-surface px-1.5 text-[11px] font-bold text-ink transition hover:border-brand/60 hover:text-brand active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
                    >
                      {EXTERNAL_MAP_LABELS[target]} ↗
                    </a>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-[var(--spacing-02)] pt-1">
                <button
                  type="button"
                  onClick={handleReset}
                  className="inline-flex min-h-11 cursor-pointer items-center justify-center whitespace-nowrap rounded-full border border-line bg-surface px-2 text-xs font-bold text-ink transition hover:border-brand/60 active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
                >
                  다른 맛집 해보기
                </button>
                <button
                  type="button"
                  onClick={() => {
                    pauseAutoForUser();
                    setStep(2);
                  }}
                  className="inline-flex min-h-11 cursor-pointer items-center justify-center whitespace-nowrap rounded-full border border-brand/50 bg-brand-soft px-2 text-xs font-bold text-brand transition hover:bg-brand/20 active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
                >
                  친구 반응 바꾸기
                </button>
              </div>
            </div>
          ) : null}

          <div className="mt-4 flex items-center justify-between border-t border-line/70 pt-3 text-[11px] text-ink-muted">
            <span>{hasInteracted ? '직접 체험 모드' : '자동 시연 중 · 입력하면 바로 전환돼요'}</span>
            <span className="font-mono font-bold text-brand">
              {step + 1} / 4
            </span>
          </div>
        </div>

        {/* 상단: 라이브 애니메이션 관계 네트워크 무대 */}
        <div className="order-first relative flex flex-col overflow-hidden rounded-[var(--radius-panel)] border border-line bg-canvas p-[var(--spacing-04)]">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-70"
            style={{
              background:
                tier.key === 'hub'
                  ? 'radial-gradient(circle at 50% 50%, var(--diner-glow-1) 0%, var(--diner-glow-2) 48%, transparent 74%)'
                  : 'radial-gradient(circle at 50% 50%, var(--diner-glow-2) 0%, transparent 70%)',
            }}
          />

          <div className="relative flex items-center justify-between gap-[var(--spacing-03)] px-[var(--spacing-02)] pb-[var(--spacing-02)] text-[11px]">
            <span className="inline-flex min-w-0 items-center gap-[var(--spacing-02)] truncate font-mono font-bold uppercase tracking-[0.12em] text-ink-muted">
              <span
                aria-hidden="true"
                className="inline-block h-2 w-2 shrink-0 rounded-full bg-brand"
              />
              <span className="truncate">Live Ontology Network</span>
            </span>
            <span
              className={`shrink-0 whitespace-nowrap rounded-full border px-[var(--spacing-03)] py-[var(--spacing-01)] text-[11px] font-bold transition-all ${tier.badgeClass}`}
            >
              {tier.label}
            </span>
          </div>

          <svg
            viewBox={`0 0 ${VIEWBOX_W} ${VIEWBOX_H}`}
            role="img"
            aria-label={`${displayPlace} 관계 네트워크 시뮬레이션: ${tier.label}, 함께 인정 ${totalAgreed}명`}
            className="relative mx-auto my-auto h-auto w-full select-none"
          >
            <defs>
              <linearGradient id="hiw-edge-shared" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="var(--brand)" />
                <stop offset="100%" stopColor="var(--accent)" />
              </linearGradient>
              <radialGradient id="hiw-core-glow" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor={tier.key === 'shared' ? 'var(--accent)' : 'var(--brand)'} stopOpacity="0.32" />
                <stop offset="100%" stopColor="var(--brand)" stopOpacity="0" />
              </radialGradient>
            </defs>

            {/* 은은한 레이더 동심원 */}
            <g fill="none" stroke="var(--border)" strokeDasharray="4 6" opacity="0.55">
              <circle cx={CENTER_X} cy={CENTER_Y} r="84" />
              <circle cx={CENTER_X} cy={CENTER_Y} r="134" />
            </g>

            {/* 속성 엣지 (동네 · 상황) */}
            <line
              x1={CENTER_X}
              y1={CENTER_Y - tier.radius}
              x2={AREA_POS.x}
              y2={AREA_POS.y + 15}
              stroke="var(--border)"
              strokeWidth="1.5"
              strokeDasharray="4 4"
            />
            <line
              x1={CENTER_X}
              y1={CENTER_Y + tier.radius}
              x2={OCCASION_POS.x}
              y2={OCCASION_POS.y - 15}
              stroke="var(--border)"
              strokeWidth="1.5"
              strokeDasharray="4 4"
            />

            {/* 나 → 맛집 엣지 */}
            <line
              x1={ME_POS.x}
              y1={ME_POS.y}
              x2={CENTER_X}
              y2={CENTER_Y}
              stroke={myTagged ? 'var(--brand)' : 'var(--border)'}
              strokeWidth={myTagged ? 3.5 : 1.5}
              strokeDasharray={myTagged ? '7 5' : '4 5'}
              strokeLinecap="round"
              className={myTagged ? 'hiw-edge-flow' : undefined}
            />
            {myTagged ? (
              <circle r="4.5" fill="var(--brand)">
                <animateMotion
                  dur="1.8s"
                  repeatCount="indefinite"
                  path={`M${ME_POS.x},${ME_POS.y} L${CENTER_X},${CENTER_Y}`}
                />
              </circle>
            ) : null}

            {/* 맛집 ↔ 지인 엣지 */}
            {friends.map((friend, idx) => {
              const slot = FRIEND_SLOTS[idx % FRIEND_SLOTS.length];
              const visibleEdge = friend.selected && (shareSent || step >= 1 || friend.tagged);
              if (!visibleEdge) return null;

              const isTagged = friend.tagged;
              const edgeId = `hiw-p-${friend.id}`;
              const pathD = `M${isTagged ? slot.x : CENTER_X},${isTagged ? slot.y : CENTER_Y} L${
                isTagged ? CENTER_X : slot.x
              },${isTagged ? CENTER_Y : slot.y}`;

              return (
                <g key={friend.id}>
                  <path
                    id={edgeId}
                    d={pathD}
                    fill="none"
                    stroke={isTagged ? 'url(#hiw-edge-shared)' : friend.color}
                    strokeOpacity={isTagged ? 0.95 : 0.5}
                    strokeWidth={isTagged ? 3.5 : 2}
                    strokeDasharray={isTagged ? '8 5' : '5 6'}
                    strokeLinecap="round"
                    className="hiw-edge-flow"
                  />
                  <circle r={isTagged ? 4.5 : 3} fill={isTagged ? 'var(--accent)' : friend.color}>
                    <animateMotion
                      dur={isTagged ? '1.35s' : '2.4s'}
                      repeatCount="indefinite"
                      path={pathD}
                    />
                  </circle>
                </g>
              );
            })}

            {/* 충격파 & 스파크 파티클 (태깅/승격 시 발동) */}
            <g key={`burst-${burstSeq}`} pointerEvents="none">
              <circle
                cx={CENTER_X}
                cy={CENTER_Y}
                r={tier.radius + 8}
                fill="none"
                stroke={burstTone === 'accent' ? 'var(--accent)' : 'var(--brand)'}
                strokeWidth="3"
                className="hiw-shockwave"
              />
              {tier.key === 'hub' || tier.key === 'shared'
                ? SPARK_VECTORS.map((v, idx) => (
                    <circle
                      key={idx}
                      cx={CENTER_X}
                      cy={CENTER_Y}
                      r={idx % 2 === 0 ? 4 : 2.8}
                      fill={idx % 2 === 0 ? 'var(--brand)' : 'var(--accent)'}
                      className="hiw-spark"
                      style={
                        {
                          '--tx': `${v.tx * 1.4}px`,
                          '--ty': `${v.ty * 1.4}px`,
                        } as React.CSSProperties
                      }
                    />
                  ))
                : null}
            </g>

            {/* 속성 노드: 동네 */}
            <g transform={`translate(${AREA_POS.x}, ${AREA_POS.y})`}>
              <rect
                x="-52"
                y="-15"
                width="104"
                height="30"
                rx="15"
                fill="var(--surface)"
                stroke="var(--border)"
                strokeWidth="1.5"
              />
              <text
                textAnchor="middle"
                dominantBaseline="central"
                fill="var(--fg-muted)"
                fontSize="12.5"
                fontWeight="700"
              >
                📍 {areaLabel}
              </text>
            </g>

            {/* 속성 노드: 상황/기분 */}
            <g transform={`translate(${OCCASION_POS.x}, ${OCCASION_POS.y})`}>
              <rect
                x="-46"
                y="-15"
                width="92"
                height="30"
                rx="15"
                fill="var(--surface)"
                stroke="var(--border)"
                strokeWidth="1.5"
              />
              <text
                textAnchor="middle"
                dominantBaseline="central"
                fill="var(--brand)"
                fontSize="12.5"
                fontWeight="700"
              >
                #{occasion}
              </text>
            </g>

            {/* 중심 노드: 내 맛집 → 공동 맛집 → 공동 허브 */}
            <g
              onClick={() => {
                pauseAutoForUser();
                setMyTagged(true);
                triggerBurst('brand');
                setTicker(`나 —[맛있음 재태깅]→ ${displayPlace}`);
              }}
              className="cursor-pointer"
            >
              <circle
                cx={CENTER_X}
                cy={CENTER_Y}
                r={tier.radius + 26}
                fill="url(#hiw-core-glow)"
                className="transition-all duration-500"
              />
              {tier.key === 'hub' ? (
                <circle
                  cx={CENTER_X}
                  cy={CENTER_Y}
                  r={tier.radius + 9}
                  fill="none"
                  stroke="var(--brand)"
                  strokeWidth="1.8"
                  strokeDasharray="6 6"
                  className="hiw-edge-flow"
                  opacity="0.75"
                />
              ) : null}
              <circle
                cx={CENTER_X}
                cy={CENTER_Y}
                r={tier.radius}
                fill="var(--surface)"
                stroke={tier.stroke}
                strokeWidth={tier.key === 'hub' ? 4 : 3}
                className="transition-all duration-500"
              />
              <text
                x={CENTER_X}
                y={CENTER_Y - 14}
                textAnchor="middle"
                fill={tier.key === 'shared' ? 'var(--accent)' : 'var(--brand)'}
                fontSize="10.5"
                fontWeight="800"
                letterSpacing="0.08em"
              >
                {tier.key === 'hub'
                  ? '★ HUB'
                  : tier.key === 'shared'
                    ? 'SHARED'
                    : tier.key === 'solo'
                      ? 'SOLO'
                      : 'DRAFT'}
              </text>
              <text
                x={CENTER_X}
                y={CENTER_Y + 5}
                textAnchor="middle"
                fill="var(--fg)"
                fontSize={displayPlace.length > 7 ? '12.5' : '14'}
                fontWeight="800"
              >
                {displayPlace.length > 9 ? `${displayPlace.slice(0, 8)}…` : displayPlace}
              </text>
              <text
                x={CENTER_X}
                y={CENTER_Y + 23}
                textAnchor="middle"
                fill="var(--fg-muted)"
                fontSize="11.5"
                fontWeight="700"
              >
                {totalAgreed}명 인정
              </text>
            </g>

            {/* 나 노드 */}
            <g transform={`translate(${ME_POS.x}, ${ME_POS.y})`}>
              <g className="hiw-float">
                <circle
                  r="27"
                  fill="var(--brand)"
                  fillOpacity="0.16"
                  stroke="var(--brand)"
                  strokeWidth="2.5"
                />
                <circle r="19" fill="var(--brand)" />
                <text
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill="var(--brand-ink)"
                  fontSize="13.5"
                  fontWeight="800"
                >
                  나
                </text>
                <text
                  y="42"
                  textAnchor="middle"
                  fill="var(--fg-muted)"
                  fontSize="11.5"
                  fontWeight="700"
                >
                  {myTagged ? '태깅함 ✓' : '대기'}
                </text>
              </g>
            </g>

            {/* 친구 노드들 */}
            {friends.map((friend, idx) => {
              const slot = FRIEND_SLOTS[idx % FRIEND_SLOTS.length];
              const isSelected = friend.selected;
              const isTagged = friend.tagged;
              return (
                <g
                  key={friend.id}
                  transform={`translate(${slot.x}, ${slot.y})`}
                  onClick={() => handleNodeClickFriend(friend)}
                  className="cursor-pointer"
                  style={{
                    opacity: isSelected ? 1 : 0.42,
                    transition: 'opacity 250ms ease',
                  }}
                >
                  <g className="hiw-pop-in">
                    {isTagged ? (
                      <circle
                        r="28"
                        fill="none"
                        stroke="var(--accent)"
                        strokeWidth="2"
                        opacity="0.7"
                      />
                    ) : null}
                    <circle
                      r="22"
                      fill={isTagged ? friend.color : 'var(--surface)'}
                      stroke={isSelected ? friend.color : 'var(--border)'}
                      strokeWidth={isTagged ? 3 : 2}
                    />
                    <text
                      textAnchor="middle"
                      dominantBaseline="central"
                      fill={isTagged ? '#ffffff' : 'var(--fg)'}
                      fontSize="12.5"
                      fontWeight="800"
                    >
                      {friend.name.slice(0, 2)}
                    </text>
                    <text
                      y="41"
                      textAnchor="middle"
                      fill={isTagged ? 'var(--accent)' : 'var(--fg-muted)'}
                      fontSize="11"
                      fontWeight="700"
                    >
                      {isTagged ? '맞태깅 ✓' : isSelected ? (shareSent ? '공유됨' : '선택됨') : '대기'}
                    </text>
                  </g>
                </g>
              );
            })}
          </svg>

          {/* 하단 실시간 온톨로지 이벤트 티커 (모바일 단일 컬럼) */}
          <div className="relative mt-[var(--spacing-02)] flex flex-col gap-0.5 rounded-[var(--radius-control)] border border-line/60 bg-surface/90 px-[var(--spacing-04)] py-[var(--spacing-03)] text-xs">
            <p className="flex min-w-0 items-center gap-2 font-semibold text-ink">
              <span
                aria-hidden="true"
                className={`inline-block h-2 w-2 shrink-0 rounded-full ${
                  taggedFriends.length > 0 ? 'bg-accent' : 'bg-brand'
                }`}
              />
              <span className="truncate">{ticker}</span>
            </p>
            <span className="pl-4 text-[11px] font-medium text-ink-muted">
              노드를 눌러 직접 연결·맞태깅해 보세요
            </span>
          </div>
        </div>
      </div>

      {/* 하단 CTA (모바일 전체 너비 단일 버튼) */}
      <div className="flex flex-col gap-[var(--spacing-03)] border-t border-line/60 pt-[var(--spacing-04)]">
        <LinkButton href={ctaHref} variant="accent" className="min-h-[var(--spacing-09)] w-full text-sm font-bold">
          내 단골 기록 시작하기 →
        </LinkButton>
        <p className="text-center text-[11px] font-medium leading-[1.45] text-ink-muted">
          광고·별점·팔로워 수 없음 · 길찾기는 쓰던 지도 앱 그대로
        </p>
      </div>
    </div>
  );
}
