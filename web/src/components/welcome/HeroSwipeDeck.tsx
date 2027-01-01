'use client';
// 홈 히어로 스와이프 덱 — 스프링 물리 기반 카드 스택(드래그·플링·키보드 방향키 지원).
// 실제 내 MY 맛집 / 친구 공유 맛집을 카드로 보여 주며, 좌우 스와이프로 다음 카드로 순환한다.
import { useRouter } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { AvatarGroup, type AvatarGroupItem } from '@/components/ui/AvatarGroup';
import { SketchCategoryIcon } from '@/components/ui/SketchCategoryIcon';
import { SketchPin } from '@/components/ui/SketchIcons';

export type SwipeDeckCardData = {
  id: string;
  href?: string | null;
  name: string;
  category: string;
  meta: string;
  address?: string | null;
  dateLabel?: string | null;
  tags?: string[];
  badge: string;
  memo: string;
  avatars: AvatarGroupItem[];
  toneIndex: number;
};

type Spring = { x: number; v: number; t: number; k: number; c: number };

const MESH_BACKGROUNDS = [
  'radial-gradient(75% 75% at 15% 15%, rgba(242,184,75,0.42) 0%, transparent 70%), radial-gradient(65% 65% at 90% 85%, rgba(235,88,55,0.34) 0%, transparent 72%), rgba(27,29,34,0.92)',
  'radial-gradient(75% 75% at 85% 20%, rgba(56,189,248,0.34) 0%, transparent 70%), radial-gradient(65% 65% at 15% 85%, rgba(242,184,75,0.32) 0%, transparent 72%), rgba(27,29,34,0.92)',
  'radial-gradient(75% 75% at 25% 80%, rgba(52,211,153,0.32) 0%, transparent 70%), radial-gradient(65% 65% at 85% 15%, rgba(242,184,75,0.36) 0%, transparent 72%), rgba(27,29,34,0.92)',
  'radial-gradient(75% 75% at 80% 75%, rgba(167,139,250,0.34) 0%, transparent 70%), radial-gradient(65% 65% at 20% 20%, rgba(235,88,55,0.32) 0%, transparent 72%), rgba(27,29,34,0.92)',
];

function clamp(v: number, a: number, b: number) {
  return Math.max(a, Math.min(b, v));
}

function makeSpring(x: number, k = 400, c = 30): Spring {
  return { x, v: 0, t: x, k, c };
}

function stepSpring(s: Spring, dt: number) {
  const a = -s.k * (s.x - s.t) - s.c * s.v;
  s.v += a * dt;
  s.x += s.v * dt;
}

export function HeroSwipeDeck({ items }: { items: SwipeDeckCardData[] }) {
  const router = useRouter();
  const deckRef = useRef<HTMLDivElement | null>(null);
  const cardRefs = useRef<Array<HTMLElement | null>>([]);
  const saveRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const skipRefs = useRef<Array<HTMLSpanElement | null>>([]);

  useEffect(() => {
    const count = items.length;
    if (count === 0) return;

    const reduce =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const tune = (s: Spring, k: number, c: number) => {
      s.k = k;
      s.c = reduce ? 2 * Math.sqrt(k) : c;
    };

    const DRAG: [number, number] = [900, 50];
    const BACK: [number, number] = [280, 16];
    const TH = 92;

    type CardState = {
      idx: number;
      x: Spring;
      y: Spring;
      d: Spring;
      grabSign: number;
      flying: boolean;
    };

    const states: CardState[] = items.map((_, i) => ({
      idx: i,
      x: makeSpring(0, ...DRAG),
      y: makeSpring(0, ...DRAG),
      d: makeSpring(i, 260, 22),
      grabSign: 1,
      flying: false,
    }));
    let order = [...states];
    const timers: Array<{ t: number; fn: () => void }> = [];

    let drag: {
      c: CardState;
      id: number;
      startX: number;
      startY: number;
      moved: number;
      x0: number;
      y0: number;
      lx: number;
      ly: number;
      lt: number;
      vx: number;
      vy: number;
    } | null = null;

    function fling(dir: number, vx = 0, vy = 0) {
      const c = order[0];
      if (!c || c.flying || order.length <= 1) return;
      const p = clamp(Math.abs(c.x.x) / (TH * 1.6), 0, 1);
      for (const o of order) {
        if (o !== c) o.d.x = Math.max(0, o.d.x - p);
      }
      c.flying = true;
      tune(c.x, 70, 17);
      tune(c.y, 70, 17);
      c.x.v = dir * Math.max(Math.abs(vx), 1350);
      c.x.t = dir * Math.max(380, Math.abs(c.x.x) + 340);
      c.y.t = c.y.x + clamp(vy * 0.18, -90, 90);
      order = [...order.slice(1), c];
      timers.push({
        t: 0.38,
        fn: () => {
          c.flying = false;
          tune(c.x, ...DRAG);
          tune(c.y, ...DRAG);
          c.x.x = c.x.t = c.x.v = 0;
          c.y.x = c.y.t = c.y.v = 0;
          c.d.x = order.length + 0.4;
        },
      });
    }

    const cleanups: Array<() => void> = [];

    states.forEach((c) => {
      const el = cardRefs.current[c.idx];
      if (!el) return;

      const onDown = (e: PointerEvent) => {
        if (order[0] !== c || c.flying) return;
        const r = el.getBoundingClientRect();
        drag = {
          c,
          id: e.pointerId,
          startX: e.clientX,
          startY: e.clientY,
          moved: 0,
          x0: e.clientX - c.x.x,
          y0: e.clientY - c.y.x,
          lx: e.clientX,
          ly: e.clientY,
          lt: performance.now(),
          vx: 0,
          vy: 0,
        };
        c.grabSign = e.clientY < r.top + r.height / 2 ? 1 : -1;
        tune(c.x, ...DRAG);
        tune(c.y, ...DRAG);
        el.style.cursor = 'grabbing';
        try {
          el.setPointerCapture(e.pointerId);
        } catch {
          // ignore capture error
        }
      };

      const onMove = (e: PointerEvent) => {
        if (!drag || e.pointerId !== drag.id) return;
        const now = performance.now();
        const dt = Math.max(1, now - drag.lt) / 1000;
        drag.vx = drag.vx * 0.5 + ((e.clientX - drag.lx) / dt) * 0.5;
        drag.vy = drag.vy * 0.5 + ((e.clientY - drag.ly) / dt) * 0.5;
        drag.lx = e.clientX;
        drag.ly = e.clientY;
        drag.lt = now;
        drag.moved = Math.max(drag.moved, Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY));
        drag.c.x.t = e.clientX - drag.x0;
        drag.c.y.t = (e.clientY - drag.y0) * 0.5;
      };

      const onUp = (e: PointerEvent) => {
        if (!drag || e.pointerId !== drag.id) return;
        const { c: cur, vx, vy, moved } = drag;
        drag = null;
        el.style.cursor = 'grab';

        // 드래그 없이 탭(클릭)한 경우 해당 맛집 상세 페이지로 이동
        if (moved < 8) {
          tune(cur.x, ...BACK);
          tune(cur.y, ...BACK);
          cur.x.t = 0;
          cur.y.t = 0;
          const targetHref = items[cur.idx]?.href;
          if (targetHref) router.push(targetHref);
          return;
        }

        const x = cur.x.t;
        const dir =
          Math.abs(x) > TH
            ? Math.sign(x)
            : Math.abs(vx) > 650 && Math.sign(vx) === Math.sign(x || vx)
              ? Math.sign(vx)
              : 0;
        if (dir) {
          fling(dir, vx, vy);
        } else {
          tune(cur.x, ...BACK);
          tune(cur.y, ...BACK);
          cur.x.t = 0;
          cur.y.t = 0;
        }
      };

      el.addEventListener('pointerdown', onDown);
      el.addEventListener('pointermove', onMove);
      el.addEventListener('pointerup', onUp);
      el.addEventListener('pointercancel', onUp);
      cleanups.push(() => {
        el.removeEventListener('pointerdown', onDown);
        el.removeEventListener('pointermove', onMove);
        el.removeEventListener('pointerup', onUp);
        el.removeEventListener('pointercancel', onUp);
      });
    });

    const deckEl = deckRef.current;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        fling(-1);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        fling(1);
      } else if (e.key === 'Enter' || e.key === ' ') {
        const top = order[0];
        const targetHref = top ? items[top.idx]?.href : null;
        if (targetHref) {
          e.preventDefault();
          router.push(targetHref);
        }
      }
    };
    deckEl?.addEventListener('keydown', onKeyDown);

    let rafId = 0;
    let last = performance.now();

    function frame(now: number) {
      const dt = Math.min((now - last) / 1000, 1 / 30);
      last = now;

      for (let i = timers.length - 1; i >= 0; i--) {
        if ((timers[i].t -= dt) <= 0) timers.splice(i, 1)[0].fn();
      }

      order.forEach((c, i) => {
        c.d.t = i;
      });

      const sub = 4;
      for (let k = 0; k < sub; k++) {
        for (const c of states) {
          stepSpring(c.x, dt / sub);
          stepSpring(c.y, dt / sub);
          stepSpring(c.d, dt / sub);
        }
      }

      const top = order[0];
      const p = top && !top.flying ? clamp(Math.abs(top.x.x) / (TH * 1.6), 0, 1) : 0;

      for (const c of states) {
        const el = cardRefs.current[c.idx];
        if (!el) continue;
        const isTop = c === top;
        const depth = Math.max(0, c.d.x - (isTop || c.flying ? 0 : p));
        const s = 1 - Math.min(depth, 3) * 0.055;
        const y = Math.min(depth, 3) * 11;
        const rot = c.x.x * 0.065 * c.grabSign;

        el.style.transform = `translate3d(${c.x.x}px, ${c.y.x + y}px, 0) rotate(${rot}deg) scale(${s})`;
        el.style.opacity = String(clamp(3.4 - depth, 0, 1));
        el.style.filter = depth > 0.01 ? `brightness(${1 - Math.min(depth, 3) * 0.2})` : '';
        el.style.zIndex = String(c.flying ? 50 : 40 - Math.round(c.d.t));
        el.style.pointerEvents = isTop ? 'auto' : 'none';

        const saveEl = saveRefs.current[c.idx];
        const skipEl = skipRefs.current[c.idx];
        if (saveEl) saveEl.style.opacity = String(isTop || c.flying ? clamp(c.x.x / TH, 0, 1) : 0);
        if (skipEl) skipEl.style.opacity = String(isTop || c.flying ? clamp(-c.x.x / TH, 0, 1) : 0);
      }

      rafId = requestAnimationFrame(frame);
    }

    rafId = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(rafId);
      deckEl?.removeEventListener('keydown', onKeyDown);
      cleanups.forEach((fn) => fn());
    };
  }, [items, router]);

  return (
    <figure
      aria-label="고고맛집 앱 화면 미리보기"
      className="relative flex flex-col items-center gap-[var(--spacing-02)] pt-[var(--spacing-01)]"
    >
      <figcaption className="sr-only">
        좌우로 드래그하거나 키보드 좌우 방향키로 고고맛집 카드를 넘겨 볼 수 있습니다
      </figcaption>

      <div
        ref={deckRef}
        tabIndex={0}
        role="region"
        aria-label="맛집 스와이프 카드 덱 (좌우 드래그 또는 방향키)"
        aria-live="polite"
        className="relative h-[222px] w-full max-w-[340px] select-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand"
      >
        {items.map((item, idx) => (
          <article
            key={item.id}
            ref={(el) => {
              cardRefs.current[idx] = el;
            }}
            aria-label={`${item.name}, ${item.meta}`}
            style={{ touchAction: 'none', willChange: 'transform', cursor: 'grab' }}
            className="absolute inset-x-0 top-0 flex h-[192px] flex-col justify-between gap-2 overflow-hidden rounded-[20px] border border-white/15 bg-surface/95 p-3 shadow-lg backdrop-blur-md"
          >
            {/* 상단 그레인 메쉬 프리뷰 바 */}
            <div
              className="relative flex h-[56px] shrink-0 items-center justify-between gap-2 overflow-hidden rounded-[13px] px-3"
              style={{ background: MESH_BACKGROUNDS[item.toneIndex % MESH_BACKGROUNDS.length] }}
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/20 bg-black/35 text-[#f2b84b] backdrop-blur-sm">
                  <SketchCategoryIcon category={item.category} size={18} />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-[14px] font-bold leading-tight text-[#f7f4ee]">
                    {item.name}
                  </p>
                  <p className="mt-0.5 truncate text-[11px] font-medium text-[#e5e0d6]/85">
                    {item.meta}
                  </p>
                </div>
              </div>
              <span className="shrink-0 rounded-full border border-[#f2b84b]/45 bg-black/35 px-2.5 py-0.5 text-[10px] font-bold text-[#f2b84b] backdrop-blur-sm">
                {item.badge}
              </span>
            </div>

            {/* 중간: 도로명 주소 · 최근 기록일 + 태그 칩 */}
            <div className="flex flex-col gap-1.5 px-0.5">
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className="flex min-w-0 items-center gap-1 font-medium text-ink-muted">
                  <SketchPin size={12} className="shrink-0 text-brand" />
                  <span className="truncate">{item.address || item.meta}</span>
                </span>
                <span className="shrink-0 font-mono text-[10px] font-semibold tabular-nums text-ink-muted">
                  {item.dateLabel ? `최근 ${item.dateLabel}` : `${idx + 1}/${items.length}`}
                </span>
              </div>
              {item.tags && item.tags.length > 0 ? (
                <div className="flex items-center gap-1.5 overflow-hidden">
                  {item.tags.slice(0, 3).map((tag) => (
                    <span
                      key={tag}
                      className="shrink-0 rounded-full border border-line/70 bg-surface-2/80 px-2 py-0.5 text-[10px] font-semibold leading-none text-ink-muted"
                    >
                      #{tag}
                    </span>
                  ))}
                </div>
              ) : null}
            </div>

            {/* 하단 아바타 그룹 + 최대 2줄 말풍선 한줄 메모 */}
            <div className="flex items-end gap-2.5 px-0.5">
              <div className="mb-1 shrink-0">
                <AvatarGroup
                  items={item.avatars}
                  max={3}
                  size="sm"
                  reverseOrder
                  label="참여자"
                />
              </div>
              <div className="relative min-w-0 flex-1 rounded-[15px] rounded-bl-[4px] border border-line/80 bg-surface-2/90 px-3 py-1.5 shadow-sm">
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute -left-[5px] bottom-2 h-2.5 w-2.5 rotate-45 border-b border-l border-line/80 bg-surface-2"
                />
                <p className="relative line-clamp-2 break-keep text-[11.5px] font-medium leading-[1.35] text-ink/95">
                  {item.memo}
                </p>
              </div>
            </div>

            {/* 스와이프 스탬프 (우측: MY / 좌측: NEXT) */}
            <span
              ref={(el) => {
                saveRefs.current[idx] = el;
              }}
              aria-hidden="true"
              style={{ opacity: 0, transform: 'rotate(-10deg)' }}
              className="pointer-events-none absolute left-4 top-4 rounded-full bg-[#34d17a] px-3 py-1 text-[11px] font-extrabold uppercase tracking-[0.08em] text-[#04140a] shadow-sm"
            >
              MY ★
            </span>
            <span
              ref={(el) => {
                skipRefs.current[idx] = el;
              }}
              aria-hidden="true"
              style={{ opacity: 0, transform: 'rotate(10deg)' }}
              className="pointer-events-none absolute right-4 top-4 rounded-full bg-ink px-3 py-1 text-[11px] font-extrabold uppercase tracking-[0.08em] text-canvas shadow-sm"
            >
              NEXT
            </span>
          </article>
        ))}
      </div>

      <p className="text-[11px] font-medium text-[#e5e0d6]/80">
        ← 스와이프로 넘기기 · 탭해서 상세 보기 →
      </p>
    </figure>
  );
}
