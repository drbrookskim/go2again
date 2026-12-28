'use client';
// 안 H: 살아있는 맛의 중력 우주 (Live 60fps Gravity & Particle Knowledge Graph)
// - 60fps 고해상도 Canvas 물리 시뮬레이션: 맛집은 항성, 지인은 행성, 태깅은 흘러가는 골드 에너지 입자로 표현된다.
// - 지인·상황을 선택하면 중력이 실시간으로 재편되어 해당 맛집들이 중심으로 끌려오고,
//   미방문 맛집을 태깅하면 '나'에서 충격파(Shockwave)가 퍼지며 공동 맛집 허브로 승화된다.
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  PLACE_TIER_LABELS,
  type OntologyEdge,
  type OntologyGraph,
  type OntologyNode,
  type PersonNode,
  type PlaceNode,
} from '@/domain/ontology';

type Body = {
  id: string;
  node: PersonNode | PlaceNode;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  phase: number;
};

type Ripple = {
  x: number;
  y: number;
  r: number;
  maxR: number;
  alpha: number;
  color: string;
};

type Particle = {
  edgeIdx: number;
  t: number;
  speed: number;
  size: number;
};

export function TasteGravitySandbox({
  graph,
  visibleNodes,
  visibleEdges,
  selectedId,
  onSelect,
  onPromotePlace,
}: {
  graph: OntologyGraph;
  visibleNodes: OntologyNode[];
  visibleEdges: OntologyEdge[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onPromotePlace: (placeId: string, placeName: string) => void;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [size, setSize] = useState({ w: 920, h: 560 });
  const [magnetOccasion, setMagnetOccasion] = useState<string | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const bodiesRef = useRef<Body[]>([]);
  const ripplesRef = useRef<Ripple[]>([]);
  const particlesRef = useRef<Particle[]>([]);
  const dragIdRef = useRef<string | null>(null);
  const pointerRef = useRef<{ x: number; y: number; down: boolean }>({ x: 0, y: 0, down: false });

  const coreNodes = useMemo(
    () => visibleNodes.filter((n): n is PersonNode | PlaceNode => n.kind === 'person' || n.kind === 'place'),
    [visibleNodes],
  );

  const linkEdges = useMemo(() => {
    const ids = new Set(coreNodes.map((n) => n.id));
    return visibleEdges.filter((e) => (e.relation === 'tagged' || e.relation === 'wants_to_go') && ids.has(e.source) && ids.has(e.target));
  }, [visibleEdges, coreNodes]);

  const allOccasions = useMemo(() => {
    const set = new Set<string>();
    for (const n of coreNodes) {
      if (n.kind === 'place') n.props.occasions.forEach((o) => set.add(o));
    }
    return [...set];
  }, [coreNodes]);

  // 컨테이너 리사이즈 추적
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const sync = () => {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) setSize({ w: r.width, h: r.height });
    };
    sync();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(sync);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // 노드 목록이 바뀔 때 기존 좌표는 보존하면서 새 상태/반지름만 부드럽게 반영
  useEffect(() => {
    const prevById = new Map(bodiesRef.current.map((b) => [b.id, b]));
    const cx = size.w / 2;
    const cy = size.h / 2;

    bodiesRef.current = coreNodes.map((node, idx) => {
      const prev = prevById.get(node.id);
      const r =
        node.kind === 'person'
          ? node.props.isMe
            ? 24
            : 18 + Math.min(5, node.props.sharedWithMeCount * 1.5)
          : node.props.tier === 'hub'
            ? 23
            : node.props.tier === 'shared'
              ? 18
              : node.props.tier === 'planned'
                ? 11
                : 14;

      // 승격 감지: 방금 hub/shared가 된 노드에서 황금 충격파 발사!
      if (
        prev &&
        prev.node.kind === 'place' &&
        node.kind === 'place' &&
        prev.node.props.tier !== node.props.tier &&
        (node.props.tier === 'shared' || node.props.tier === 'hub')
      ) {
        ripplesRef.current.push(
          { x: prev.x, y: prev.y, r: r, maxR: 170, alpha: 0.95, color: '#f2b84b' },
          { x: prev.x, y: prev.y, r: r * 0.6, maxR: 120, alpha: 0.85, color: '#ff6b4a' },
        );
      }

      if (prev) {
        return { ...prev, node, r };
      }

      const angle = (idx / Math.max(1, coreNodes.length)) * Math.PI * 2;
      const dist = node.kind === 'person' && node.props.isMe ? 0 : node.kind === 'person' ? 140 : 205;
      return {
        id: node.id,
        node,
        x: cx + Math.cos(angle) * dist,
        y: cy + Math.sin(angle) * dist * 0.78,
        vx: 0,
        vy: 0,
        r,
        phase: idx * 0.9,
      };
    });

    // 엣지 위를 흐르는 에너지 파티클 초기화
    const parts: Particle[] = [];
    linkEdges.forEach((e, edgeIdx) => {
      const count = e.relation === 'tagged' ? Math.min(3, Math.max(1, e.props?.visitCount ?? 1)) : 1;
      for (let k = 0; k < count; k++) {
        parts.push({
          edgeIdx,
          t: k / count,
          speed: e.relation === 'tagged' ? 0.0038 + Math.min(0.003, (e.props?.visitCount ?? 1) * 0.0007) : 0.0018,
          size: e.relation === 'tagged' ? 2.4 : 1.6,
        });
      }
    });
    particlesRef.current = parts;
  }, [coreNodes, linkEdges, size.w, size.h]);

  // 60fps 물리 시뮬레이션 & 렌더링 루프
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let tick = 0;

    const frame = () => {
      tick++;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const cw = size.w;
      const ch = size.h;
      const tw = Math.round(cw * dpr);
      const th = Math.round(ch * dpr);
      if (canvas.width !== tw || canvas.height !== th) {
        canvas.width = tw;
        canvas.height = th;
      }

      const isLight = document.documentElement.getAttribute('data-theme') === 'light';
      const bgColor = isLight ? '#14151c' : '#0d0f14'; // 미드나잇 다이너 감성 우주 캔버스
      const cx = cw / 2;
      const cy = ch / 2;
      const bodies = bodiesRef.current;
      const byId = new Map(bodies.map((b) => [b.id, b]));
      const activeFocus = hoveredId ?? selectedId;

      // ── 1) 물리 스텝 ──
      for (let i = 0; i < bodies.length; i++) {
        for (let j = i + 1; j < bodies.length; j++) {
          const a = bodies[i];
          const b = bodies[j];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const d = Math.hypot(dx, dy) || 0.1;
          const minDist = a.r + b.r + 56;
          if (d < minDist) {
            const f = ((minDist - d) / d) * 0.12;
            a.vx -= dx * f;
            a.vy -= dy * f;
            b.vx += dx * f;
            b.vy += dy * f;
          }
        }
      }

      for (const e of linkEdges) {
        const s = byId.get(e.source);
        const t = byId.get(e.target);
        if (!s || !t) continue;
        const dx = t.x - s.x;
        const dy = t.y - s.y;
        const d = Math.hypot(dx, dy) || 0.1;
        const ideal = e.relation === 'tagged' ? 132 : 178;
        const f = ((d - ideal) / d) * 0.018;
        s.vx += dx * f;
        s.vy += dy * f;
        t.vx -= dx * f;
        t.vy -= dy * f;
      }

      for (const b of bodies) {
        if (dragIdRef.current === b.id) {
          b.x = pointerRef.current.x;
          b.y = pointerRef.current.y;
          b.vx = 0;
          b.vy = 0;
          continue;
        }
        // 기분/상황 자석 중력: 일치하는 맛집을 중심으로 강하게 끌어당기고, 아닌 맛집은 외곽으로 밀어냄
        if (magnetOccasion && b.node.kind === 'place') {
          const matches = b.node.props.occasions.includes(magnetOccasion);
          if (matches) {
            b.vx += (cx - b.x) * 0.022;
            b.vy += (cy - b.y) * 0.022;
          } else {
            const dx = b.x - cx || 1;
            const dy = b.y - cy || 1;
            const d = Math.hypot(dx, dy);
            if (d < Math.min(cw, ch) * 0.42) {
              b.vx += (dx / d) * 0.45;
              b.vy += (dy / d) * 0.45;
            }
          }
        } else if (b.node.kind === 'person' && b.node.props.isMe) {
          b.vx += (cx - b.x) * 0.05;
          b.vy += (cy - b.y) * 0.05;
        } else if (b.node.kind === 'place' && (b.node.props.tier === 'hub' || b.node.props.tier === 'shared')) {
          b.vx += (cx - b.x) * 0.015;
          b.vy += (cy - b.y) * 0.015;
        } else {
          b.vx += (cx - b.x) * 0.006;
          b.vy += (cy - b.y) * 0.006;
        }

        // 미세한 우주 부유 호흡
        b.vx += Math.cos(tick * 0.015 + b.phase) * 0.018;
        b.vy += Math.sin(tick * 0.013 + b.phase) * 0.018;

        b.vx *= 0.86;
        b.vy *= 0.86;
        b.x = Math.max(46, Math.min(cw - 46, b.x + b.vx));
        b.y = Math.max(54, Math.min(ch - 68, b.y + b.vy));
      }

      // ── 2) 렌더링 ──
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // 심야 다이너 우주 배경 그라데이션
      const bgGrad = ctx.createRadialGradient(cx, cy, 20, cx, cy, Math.max(cw, ch) * 0.65);
      bgGrad.addColorStop(0, '#1e1b18');
      bgGrad.addColorStop(0.55, '#13151d');
      bgGrad.addColorStop(1, bgColor);
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, cw, ch);

      // 은은한 별빛 점들 (결정론적)
      ctx.fillStyle = 'rgba(245,242,235,0.18)';
      for (let i = 0; i < 42; i++) {
        const sx = ((i * 197) % 997) / 997 * cw;
        const sy = ((i * 353) % 991) / 991 * ch;
        const twk = 0.4 + 0.6 * Math.sin(tick * 0.03 + i);
        ctx.globalAlpha = 0.08 + twk * 0.14;
        ctx.beginPath();
        ctx.arc(sx, sy, (i % 3 === 0 ? 1.4 : 0.9), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // 하이라이트 대상 계산
      const activeSet = new Set<string>();
      const activeEdges = new Set<number>();
      if (magnetOccasion) {
        for (const b of bodies) {
          if (b.node.kind === 'place' && b.node.props.occasions.includes(magnetOccasion)) {
            activeSet.add(b.id);
          }
        }
        linkEdges.forEach((e, idx) => {
          if (activeSet.has(e.target)) {
            activeEdges.add(idx);
            activeSet.add(e.source);
          }
        });
      } else if (activeFocus && byId.has(activeFocus)) {
        activeSet.add(activeFocus);
        linkEdges.forEach((e, idx) => {
          if (e.source === activeFocus || e.target === activeFocus) {
            activeEdges.add(idx);
            activeSet.add(e.source);
            activeSet.add(e.target);
          }
        });
      }
      const hasHighlight = activeSet.size > 0;

      // 충격파(Shockwave Ripples)
      ripplesRef.current = ripplesRef.current.filter((rp) => rp.alpha > 0.02);
      for (const rp of ripplesRef.current) {
        rp.r += 3.2;
        rp.alpha *= 0.955;
        ctx.save();
        ctx.beginPath();
        ctx.arc(rp.x, rp.y, rp.r, 0, Math.PI * 2);
        ctx.strokeStyle = rp.color;
        ctx.globalAlpha = rp.alpha;
        ctx.lineWidth = 2.4;
        ctx.stroke();
        ctx.restore();
      }

      // 엣지(필라멘트) 그리기
      linkEdges.forEach((e, idx) => {
        const s = byId.get(e.source);
        const t = byId.get(e.target);
        if (!s || !t) return;
        const on = !hasHighlight || activeEdges.has(idx);
        const isDiscovery = t.node.kind === 'place' && t.node.props.tier === 'friend';
        const isHub = t.node.kind === 'place' && (t.node.props.tier === 'hub' || t.node.props.tier === 'shared');
        const mx = (s.x + t.x) / 2 + (t.y - s.y) * 0.08;
        const my = (s.y + t.y) / 2 - (t.x - s.x) * 0.08;

        ctx.save();
        ctx.beginPath();
        ctx.moveTo(s.x, s.y);
        ctx.quadraticCurveTo(mx, my, t.x, t.y);
        ctx.strokeStyle = isDiscovery ? '#ff6b4a' : e.relation === 'tagged' ? '#f2b84b' : '#8a8f9e';
        ctx.lineWidth = isHub ? 2.1 : 1.25;
        ctx.globalAlpha = on ? (isHub ? 0.62 : 0.42) : 0.06;
        if (isDiscovery || e.relation === 'wants_to_go') ctx.setLineDash([5, 4]);
        ctx.stroke();
        ctx.restore();
      });

      // 흐르는 골드/코랄 신뢰 에너지 파티클
      for (const pt of particlesRef.current) {
        const e = linkEdges[pt.edgeIdx];
        if (!e) continue;
        const s = byId.get(e.source);
        const t = byId.get(e.target);
        if (!s || !t) continue;
        pt.t = (pt.t + pt.speed) % 1;
        const on = !hasHighlight || activeEdges.has(pt.edgeIdx);
        if (!on) continue;

        const mx = (s.x + t.x) / 2 + (t.y - s.y) * 0.08;
        const my = (s.y + t.y) / 2 - (t.x - s.x) * 0.08;
        const u = 1 - pt.t;
        const px = u * u * s.x + 2 * u * pt.t * mx + pt.t * pt.t * t.x;
        const py = u * u * s.y + 2 * u * pt.t * my + pt.t * pt.t * t.y;
        const isDiscovery = t.node.kind === 'place' && t.node.props.tier === 'friend';

        ctx.save();
        ctx.beginPath();
        ctx.arc(px, py, pt.size, 0, Math.PI * 2);
        ctx.fillStyle = isDiscovery ? '#ff8b70' : '#ffd57a';
        ctx.shadowColor = isDiscovery ? '#ff6b4a' : '#f2b84b';
        ctx.shadowBlur = 8;
        ctx.fill();
        ctx.restore();
      }

      // 항성(맛집) & 행성(사람) 노드 렌더링
      for (const b of bodies) {
        const on = !hasHighlight || activeSet.has(b.id);
        const isSel = b.id === selectedId;
        const pulse = 1 + Math.sin(tick * 0.05 + b.phase) * 0.07;

        ctx.save();
        ctx.globalAlpha = on ? 1 : 0.16;

        if (b.node.kind === 'place') {
          const p = b.node.props;
          const isHub = p.tier === 'hub' || p.tier === 'shared';
          const isDisc = p.tier === 'friend';
          const isPlan = p.tier === 'planned';

          // 공동 맛집 항성 광채
          if (isHub) {
            const g = ctx.createRadialGradient(b.x, b.y, b.r * 0.3, b.x, b.y, b.r * 2.6 * pulse);
            g.addColorStop(0, p.tier === 'hub' ? 'rgba(255,107,74,0.45)' : 'rgba(242,184,75,0.38)');
            g.addColorStop(1, 'rgba(242,184,75,0)');
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.arc(b.x, b.y, b.r * 2.6 * pulse, 0, Math.PI * 2);
            ctx.fill();
          }

          if (isSel) {
            ctx.beginPath();
            ctx.arc(b.x, b.y, b.r + 6, 0, Math.PI * 2);
            ctx.strokeStyle = '#ffd57a';
            ctx.lineWidth = 2;
            ctx.stroke();
          }

          ctx.beginPath();
          ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
          ctx.fillStyle = p.tier === 'hub' ? '#ff6b4a' : isHub || p.tier === 'solo' ? '#f2b84b' : isDisc ? '#1b1d24' : '#1b1d24';
          ctx.fill();
          ctx.lineWidth = isDisc ? 2.2 : 1.5;
          ctx.strokeStyle = isDisc ? '#ff6b4a' : isPlan ? '#7c8291' : '#fff7e6';
          if (isDisc || isPlan) ctx.setLineDash([4, 3]);
          ctx.stroke();
          ctx.setLineDash([]);

          ctx.fillStyle = isDisc ? '#ff8b70' : isPlan ? '#9ca3af' : '#14151a';
          ctx.font = '800 10px -apple-system, BlinkMacSystemFont, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(isPlan ? '예정' : isDisc ? '추천' : `${p.totalTaggers}명`, b.x, b.y);

          ctx.fillStyle = '#f5f2eb';
          ctx.font = `${isSel || isHub ? '700 11.5px' : '600 10.5px'} -apple-system, BlinkMacSystemFont, sans-serif`;
          ctx.fillText(b.node.label, b.x, b.y + b.r + 13);
        } else {
          // 사람 행성
          const isMe = b.node.props.isMe;
          if (!isMe) {
            const arcR = b.r + 5;
            ctx.beginPath();
            ctx.arc(b.x, b.y, arcR, 0, Math.PI * 2);
            ctx.strokeStyle = 'rgba(255,255,255,0.14)';
            ctx.lineWidth = 2.2;
            ctx.stroke();

            ctx.beginPath();
            ctx.arc(b.x, b.y, arcR, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0.08, b.node.props.tasteAffinity));
            ctx.strokeStyle = '#ff6b4a';
            ctx.lineWidth = 2.4;
            ctx.lineCap = 'round';
            ctx.stroke();
          }

          if (isSel) {
            ctx.beginPath();
            ctx.arc(b.x, b.y, b.r + 9, 0, Math.PI * 2);
            ctx.strokeStyle = '#f2b84b';
            ctx.lineWidth = 2;
            ctx.stroke();
          }

          ctx.beginPath();
          ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
          ctx.fillStyle = isMe ? '#f5f2eb' : '#252936';
          ctx.fill();
          ctx.lineWidth = isMe ? 3 : 1.6;
          ctx.strokeStyle = isMe ? '#f2b84b' : '#9ca3af';
          ctx.stroke();

          ctx.fillStyle = isMe ? '#121316' : '#f5f2eb';
          ctx.font = '800 11px -apple-system, BlinkMacSystemFont, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(b.node.label, b.x, b.y);

          ctx.fillStyle = isMe ? '#f2b84b' : '#ff8b70';
          ctx.font = '700 9.5px -apple-system, BlinkMacSystemFont, sans-serif';
          ctx.fillText(isMe ? 'MY GRAVITY' : `${Math.round(b.node.props.tasteAffinity * 100)}% 궁합`, b.x, b.y + b.r + 15);
        }

        ctx.restore();
      }

      ctx.restore();
      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(rafId);
  }, [size, linkEdges, selectedId, hoveredId, magnetOccasion]);

  const hitTest = (x: number, y: number): Body | null => {
    const bodies = bodiesRef.current;
    for (let i = bodies.length - 1; i >= 0; i--) {
      const b = bodies[i];
      if (Math.hypot(x - b.x, y - b.y) <= b.r + 10) return b;
    }
    return null;
  };

  const selectedBody = useMemo(
    () => coreNodes.find((n) => n.id === selectedId) ?? null,
    [coreNodes, selectedId],
  );

  const firePromote = (placeId: string, name: string) => {
    const meBody = bodiesRef.current.find((b) => b.id === graph.meId);
    if (meBody) {
      ripplesRef.current.push({ x: meBody.x, y: meBody.y, r: meBody.r, maxR: 220, alpha: 0.9, color: '#f2b84b' });
    }
    onPromotePlace(placeId, name);
  };

  return (
    <div
      ref={containerRef}
      className="relative h-[62dvh] min-h-[480px] overflow-hidden rounded-3xl border border-line bg-[#0d0f14] shadow-float lg:h-[calc(100dvh-250px)] lg:min-h-[580px]"
    >
      <canvas
        ref={canvasRef}
        className="block h-full w-full cursor-grab touch-none active:cursor-grabbing"
        onPointerDown={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const x = e.clientX - rect.left;
          const y = e.clientY - rect.top;
          pointerRef.current = { x, y, down: true };
          const hit = hitTest(x, y);
          if (hit) {
            dragIdRef.current = hit.id;
            onSelect(hit.id);
            ripplesRef.current.push({ x: hit.x, y: hit.y, r: hit.r, maxR: 75, alpha: 0.65, color: '#f2b84b' });
            (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
          }
        }}
        onPointerMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const x = e.clientX - rect.left;
          const y = e.clientY - rect.top;
          pointerRef.current.x = x;
          pointerRef.current.y = y;
          if (!dragIdRef.current) {
            const hit = hitTest(x, y);
            setHoveredId(hit?.id ?? null);
          }
        }}
        onPointerUp={() => {
          dragIdRef.current = null;
          pointerRef.current.down = false;
        }}
        onPointerCancel={() => {
          dragIdRef.current = null;
          pointerRef.current.down = false;
        }}
      />

      {/* 상단 중력 자석 칩 (누르면 물리적으로 해당 기분의 맛집이 중앙으로 끌려옴!) */}
      <div className="pointer-events-auto absolute inset-x-3 top-3 flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-black/55 px-3 py-1 text-[11px] font-bold text-[#f5f2eb] backdrop-blur">
          <span className="h-2 w-2 rounded-full bg-[#f2b84b]" />
          안 H · 살아있는 중력 우주 <span className="font-normal text-white/65">(끌고 당겨보세요)</span>
        </div>
        <div className="flex flex-wrap items-center gap-1 rounded-full border border-white/15 bg-black/55 px-2.5 py-1 backdrop-blur">
          <span className="px-1 font-mono text-[10px] font-bold text-[#f2b84b]">MAGNET</span>
          {allOccasions.map((occ) => {
            const on = magnetOccasion === occ;
            return (
              <button
                key={occ}
                type="button"
                onClick={() => setMagnetOccasion(on ? null : occ)}
                className={`rounded-full px-2 py-0.5 text-[10.5px] font-bold transition ${
                  on ? 'bg-[#f2b84b] text-[#121316]' : 'text-white/75 hover:bg-white/10 hover:text-white'
                }`}
              >
                #{occ}
              </button>
            );
          })}
        </div>
      </div>

      {/* 하단 충격파 승격 액션 바 */}
      <div className="absolute inset-x-3 bottom-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/15 bg-black/65 px-4 py-2.5 text-xs text-[#f5f2eb] backdrop-blur">
        {selectedBody && selectedBody.kind === 'place' ? (
          <>
            <div className="min-w-0 flex-1">
              <span className="font-bold text-[#f2b84b]">{selectedBody.label}</span>
              <span className="ml-2 text-white/70">
                {PLACE_TIER_LABELS[selectedBody.props.tier]} · {selectedBody.props.areaLabel} · {selectedBody.props.category}
              </span>
            </div>
            {!selectedBody.props.myTagged ? (
              <button
                type="button"
                onClick={() => firePromote(selectedBody.props.placeId, selectedBody.label)}
                className="shrink-0 rounded-full bg-[#f2b84b] px-3.5 py-1.5 text-xs font-extrabold text-[#121316] transition hover:bg-[#ffd57a]"
              >
                ✦ 태깅 충격파 발사 → 공동 허브 승격!
              </button>
            ) : (
              <span className="text-[11px] text-white/65">골드 입자가 지인들의 신뢰 흐름을 실시간으로 보여줍니다</span>
            )}
          </>
        ) : (
          <p className="text-white/75">
            상단 <strong className="text-[#f2b84b]">MAGNET(#해장, #회식 등)</strong>을 누르면 일치하는 맛집들이 중력으로 중앙에 모여듭니다.
          </p>
        )}
      </div>
    </div>
  );
}
