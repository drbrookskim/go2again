'use client';
// Elastic Dual-Spring Tab Pill (leading edge stiff k=620 c=40, trailing edge soft k=150 c=17)
// - 선택 이동 시 앞쪽 모서리가 먼저 뻗고 뒤쪽 모서리가 따라오며 탄성 있게 늘어나는 알약 인디케이터
// - 안정화(settled) 시 rAF 루프를 자동 중단해 유휴 CPU/배터리 사용량 0% 유지
// - role="tablist"(방향키·Home·End 탐색) 및 role="group"(aria-pressed) 모두 지원
import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react';

export type SpringTabPillOption<T extends string> = {
  value: T;
  label: ReactNode;
  ariaLabel?: string;
  title?: string;
  id?: string;
  controls?: string;
  disabled?: boolean;
};

type Spring = { x: number; v: number; t: number; k: number; c: number };

function stepSpring(s: Spring, dt: number) {
  const a = -s.k * (s.x - s.t) - s.c * s.v;
  s.v += a * dt;
  s.x += s.v * dt;
}

export function SpringTabPill<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  role = 'group',
  fullWidth = false,
  size = 'sm',
  disabled = false,
  className = '',
}: {
  options: ReadonlyArray<SpringTabPillOption<T>>;
  value: T;
  onChange: (next: T) => void;
  ariaLabel: string;
  role?: 'tablist' | 'group';
  fullWidth?: boolean;
  size?: 'xs' | 'sm' | 'md';
  disabled?: boolean;
  className?: string;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const pillRef = useRef<HTMLSpanElement | null>(null);
  const btnRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const activeIdx = Math.max(
    0,
    options.findIndex((o) => o.value === value),
  );
  const activeIdxRef = useRef(activeIdx);
  activeIdxRef.current = activeIdx;

  const springsRef = useRef<{
    a: Spring;
    b: Spring;
    curIdx: number;
    raf: number;
    initialized: boolean;
    lastContainerWidth: number;
  }>({
    a: { x: 0, v: 0, t: 0, k: 620, c: 40 },
    b: { x: 0, v: 0, t: 0, k: 620, c: 40 },
    curIdx: -1,
    raf: 0,
    initialized: false,
    lastContainerWidth: 0,
  });

  function startAnimation() {
    const st = springsRef.current;
    if (st.raf) return;
    let last = performance.now();

    const loop = (now: number) => {
      const dt = Math.min((now - last) / 1000, 1 / 30);
      last = now;
      const sub = 4;
      for (let k = 0; k < sub; k++) {
        stepSpring(st.a, dt / sub);
        stepSpring(st.b, dt / sub);
      }
      const pill = pillRef.current;
      if (pill) {
        pill.style.transform = `translate3d(${st.a.x.toFixed(2)}px, 0, 0)`;
        pill.style.width = `${Math.max(0, st.b.x - st.a.x).toFixed(2)}px`;
        pill.style.opacity = '1';
      }
      const settled =
        Math.abs(st.a.x - st.a.t) < 0.08 &&
        Math.abs(st.a.v) < 0.08 &&
        Math.abs(st.b.x - st.b.t) < 0.08 &&
        Math.abs(st.b.v) < 0.08;
      if (settled) {
        st.a.x = st.a.t;
        st.a.v = 0;
        st.b.x = st.b.t;
        st.b.v = 0;
        if (pill) {
          pill.style.transform = `translate3d(${st.a.x.toFixed(2)}px, 0, 0)`;
          pill.style.width = `${Math.max(0, st.b.x - st.a.x).toFixed(2)}px`;
        }
        st.raf = 0;
        return;
      }
      st.raf = requestAnimationFrame(loop);
    };

    st.raf = requestAnimationFrame(loop);
  }

  function syncPill(targetIdx: number, snap: boolean) {
    const el = btnRefs.current[targetIdx];
    const pill = pillRef.current;
    if (!el || !pill) return;

    const st = springsRef.current;
    const reduce =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const left = el.offsetLeft;
    const right = el.offsetLeft + el.offsetWidth;
    const dir = targetIdx > st.curIdx ? 1 : -1;
    st.curIdx = targetIdx;
    st.a.t = left;
    st.b.t = right;

    if (snap || !st.initialized || reduce) {
      st.initialized = true;
      st.a.x = left;
      st.a.v = 0;
      st.b.x = right;
      st.b.v = 0;
      pill.style.transform = `translate3d(${left.toFixed(2)}px, 0, 0)`;
      pill.style.width = `${Math.max(0, right - left).toFixed(2)}px`;
      pill.style.opacity = '1';
      return;
    }

    // 이동 방향 앞쪽 모서리는 강하게(620/40), 뒤쪽 모서리는 부드럽게(150/17) → 탄성 스트레치
    if (dir > 0) {
      st.b.k = 620;
      st.b.c = 40;
      st.a.k = 150;
      st.a.c = 17;
    } else {
      st.a.k = 620;
      st.a.c = 40;
      st.b.k = 150;
      st.b.c = 17;
    }
    startAnimation();
  }

  useLayoutEffect(() => {
    syncPill(activeIdx, !springsRef.current.initialized);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeIdx, options.length]);

  // 컨테이너 크기가 실제로 바뀔 때만 리사이즈 스냅(activeIdx 변경 시에는 rAF를 절대 취소하지 않음)
  useEffect(() => {
    const container = containerRef.current;
    if (!container || typeof ResizeObserver === 'undefined') return;
    springsRef.current.lastContainerWidth = container.clientWidth;

    const ro = new ResizeObserver(() => {
      const nextW = container.clientWidth;
      if (nextW === springsRef.current.lastContainerWidth) return;
      springsRef.current.lastContainerWidth = nextW;
      syncPill(activeIdxRef.current, true);
    });
    ro.observe(container);
    return () => {
      ro.disconnect();
      const raf = springsRef.current.raf;
      if (raf) {
        cancelAnimationFrame(raf);
        springsRef.current.raf = 0;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function handleKeyDown(e: React.KeyboardEvent<HTMLButtonElement>, idx: number) {
    if (role !== 'tablist' || options.length === 0) return;
    let nextIdx: number | null = null;
    if (e.key === 'ArrowRight') nextIdx = (idx + 1) % options.length;
    else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + options.length) % options.length;
    else if (e.key === 'Home') nextIdx = 0;
    else if (e.key === 'End') nextIdx = options.length - 1;
    if (nextIdx === null) return;
    e.preventDefault();
    const target = options[nextIdx];
    if (target && !target.disabled && !disabled) {
      onChange(target.value);
      btnRefs.current[nextIdx]?.focus();
    }
  }

  const padCls = size === 'xs' ? 'p-0.5 gap-0.5' : size === 'sm' ? 'p-0.5 gap-0.5' : 'p-1 gap-1';
  const pillInsetCls = size === 'md' ? 'top-1 bottom-1' : 'top-0.5 bottom-0.5';
  const btnSizeCls =
    size === 'xs'
      ? 'h-7 w-7 justify-center text-[11px]'
      : size === 'sm'
        ? 'min-h-8 px-2.5 text-[11px]'
        : 'min-h-[38px] px-[var(--spacing-04)] text-sm';

  return (
    <div
      ref={containerRef}
      role={role}
      aria-label={ariaLabel}
      className={`soft-seg relative ${fullWidth ? 'grid w-full' : 'inline-flex shrink-0'} items-center rounded-full ${padCls} ${className}`}
      style={fullWidth ? { gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` } : undefined}
    >
      {/* 탄성 슬라이딩 알약 인디케이터 */}
      <span
        ref={pillRef}
        aria-hidden="true"
        style={{ opacity: 0, willChange: 'transform, width' }}
        className={`soft-seg-active pointer-events-none absolute left-0 ${pillInsetCls} rounded-full`}
      />

      {options.map((opt, idx) => {
        const active = opt.value === value;
        const isDisabled = disabled || opt.disabled;
        return (
          <button
            key={opt.value}
            ref={(el) => {
              btnRefs.current[idx] = el;
            }}
            id={opt.id}
            type="button"
            role={role === 'tablist' ? 'tab' : undefined}
            aria-selected={role === 'tablist' ? active : undefined}
            aria-pressed={role === 'group' ? active : undefined}
            aria-controls={opt.controls}
            aria-label={opt.ariaLabel}
            title={opt.title}
            tabIndex={role === 'tablist' ? (active ? 0 : -1) : 0}
            disabled={isDisabled}
            onClick={() => {
              if (!isDisabled) onChange(opt.value);
            }}
            onKeyDown={(e) => handleKeyDown(e, idx)}
            className={`relative z-10 inline-flex cursor-pointer items-center justify-center whitespace-nowrap rounded-full transition-colors duration-200 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand ${btnSizeCls} ${
              active
                ? 'font-bold text-canvas'
                : 'font-semibold text-ink-muted hover:text-ink'
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
