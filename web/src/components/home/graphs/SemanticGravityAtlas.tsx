'use client';
// Atlas View (대규모 대응 진화형: Macro-to-Micro 2단계 드릴다운 + 60fps 중력 우주)
// - 맛집이 24곳을 초과하면 자동으로 Level 1(매크로 성단 뷰: 동네/서클별 5~8개 성단)로 압축 표시한다.
// - 성단을 클릭하면 Level 2(마이크로 중력 우주)로 줌인하며, 항상 시너지 TOP 14 맛집 + 핵심 지인 TOP 6
//   (총 ≤ 21 노드)만 물리 엔진에 올려 수백 명 × 수백 곳 규모에서도 60fps·무혼잡을 유지한다.
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  type OntologyGraph,
  type PersonNode,
  type PlaceNode,
} from '@/domain/ontology';
import { buildMacroClusters, queryTopKSubgraph, type MacroCluster } from '@/domain/ontology-query';
import { GraphViewportBar } from './GraphViewportBar';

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

type Ripple = { x: number; y: number; r: number; alpha: number; color: string };
type Particle = { edgeIdx: number; t: number; speed: number; size: number };

type GraphConfig = {
  nodeScale: number;
  edgeWidthScale: number;
  edgeLengthScale: number;
  repulsion: number;
  centerForce: number;
  showLabels: boolean;
  showParticles: boolean;
  showNebulae: boolean;
  showEdgeLabels: boolean;
};

const DEFAULT_GRAPH_CFG: GraphConfig = {
  nodeScale: 0.6,
  edgeWidthScale: 0.4,
  edgeLengthScale: 2.0,
  repulsion: 1.5,
  centerForce: 0.5,
  showLabels: true,
  showParticles: true,
  showNebulae: true,
  showEdgeLabels: false,
};

const NEBULA_COLORS = [
  { rgb: '217,140,38', strokeLight: 'rgba(180,83,9,0.28)', strokeDark: 'rgba(242,184,75,0.32)' },
  { rgb: '224,82,50', strokeLight: 'rgba(224,82,50,0.26)', strokeDark: 'rgba(255,107,74,0.30)' },
  { rgb: '59,130,246', strokeLight: 'rgba(59,130,246,0.26)', strokeDark: 'rgba(96,165,250,0.30)' },
  { rgb: '34,197,94', strokeLight: 'rgba(34,197,94,0.26)', strokeDark: 'rgba(74,222,128,0.28)' },
  { rgb: '147,51,234', strokeLight: 'rgba(147,51,234,0.24)', strokeDark: 'rgba(192,132,252,0.28)' },
  { rgb: '236,72,153', strokeLight: 'rgba(219,39,119,0.24)', strokeDark: 'rgba(244,114,182,0.28)' },
];

export function SemanticGravityAtlas({
  graph,
  lens = 'all',
  selectedId,
  onSelect,
  onBackgroundClick,
  onPromotePlace,
  containerClassName,
}: {
  graph: OntologyGraph;
  lens?: 'all' | 'shared' | 'solo' | 'planned' | 'next';
  selectedId: string | null;
  onSelect: (id: string) => void;
  onBackgroundClick?: () => void;
  onPromotePlace: (placeId: string, placeName: string) => void;
  containerClassName?: string;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [size, setSize] = useState({ w: 940, h: 580 });
  const [isLight, setIsLight] = useState(false);

  const isLargeGraph = graph.summary.totalPlaces > 24;
  // Level 1(매크로 성단) vs Level 2(마이크로 중력 우주) 상태
  const [macroGroupBy, setMacroGroupBy] = useState<'area' | 'circle'>('area');
  const [drillFilter, setDrillFilter] = useState<{ kind: 'area' | 'circle' | 'global_top'; key: string; label: string } | null>(null);

  const [occasionMagnet, setOccasionMagnet] = useState<string | null>(null);
  const [circleMagnet, setCircleMagnet] = useState<string | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  // 지식그래프 공통 컨트롤 (줌 · 패닝 · 전체보기 · 시뮬레이션 일시정지 · 전체화면 · 노드/엣지 설정)
  const [zoom, setZoom] = useState(1);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [paused, setPaused] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [cfg, setCfg] = useState<GraphConfig>(DEFAULT_GRAPH_CFG);

  const cameraRef = useRef({ x: 0, y: 0, zoom: 1 });
  const cfgRef = useRef<GraphConfig>(DEFAULT_GRAPH_CFG);
  const pausedRef = useRef(false);
  const panDragRef = useRef<{ active: boolean; sx: number; sy: number; ox: number; oy: number }>({
    active: false,
    sx: 0,
    sy: 0,
    ox: 0,
    oy: 0,
  });
  const activePointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchRef = useRef<{ active: boolean; startDist: number; startZoom: number }>({
    active: false,
    startDist: 0,
    startZoom: 1,
  });

  useEffect(() => {
    cfgRef.current = cfg;
  }, [cfg]);

  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);

  useEffect(() => {
    if (!isFullscreen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsFullscreen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isFullscreen]);

  // Flow Reaction과 동일하게 최소 줌 하한을 35%(0.35)로 통일
  const clampZoom = (z: number) => Math.max(0.35, Math.min(2.6, Math.round(z * 1000) / 1000));

  const setCameraZoom = (nextZoom: number, pivotX?: number, pivotY?: number) => {
    const cam = cameraRef.current;
    const z = clampZoom(nextZoom);
    const px = pivotX ?? size.w / 2;
    const py = pivotY ?? size.h / 2;
    const wx = (px - size.w / 2 - cam.x) / cam.zoom;
    const wy = (py - size.h / 2 - cam.y) / cam.zoom;
    cam.zoom = z;
    cam.x = px - size.w / 2 - wx * z;
    cam.y = py - size.h / 2 - wy * z;
    setZoom(z);
  };

  const screenToWorld = (sx: number, sy: number) => {
    const cam = cameraRef.current;
    return {
      x: (sx - size.w / 2 - cam.x) / cam.zoom + size.w / 2,
      y: (sy - size.h / 2 - cam.y) / cam.zoom + size.h / 2,
    };
  };

  // 데이터셋이 바뀌면 대규모일 때 매크로 뷰로, 소규모일 때 바로 마이크로 뷰로 리셋
  useEffect(() => {
    setDrillFilter(null);
    setOccasionMagnet(null);
    setCircleMagnet(null);
    cameraRef.current = { x: 0, y: 0, zoom: 1 };
    setZoom(1);
  }, [graph.summary.totalPlaces, graph.summary.friendCount]);

  useEffect(() => {
    const read = () => setIsLight(document.documentElement.getAttribute('data-theme') === 'light');
    read();
    if (typeof MutationObserver === 'undefined') return;
    const mo = new MutationObserver(read);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => mo.disconnect();
  }, []);

  const showMacro = isLargeGraph && !drillFilter;

  const macroClusters = useMemo(
    () => (showMacro ? buildMacroClusters(graph, macroGroupBy) : []),
    [graph, showMacro, macroGroupBy],
  );

  // Level 2(마이크로 중력 우주): 항상 TOP 14 맛집 + TOP 6 핵심 지인(≤ 21 노드)으로 엄격 제한!
  const microSlice = useMemo(() => {
    if (showMacro) return null;
    return queryTopKSubgraph(graph, {
      area: drillFilter?.kind === 'area' ? drillFilter.key : null,
      circle: drillFilter?.kind === 'circle' ? drillFilter.key : circleMagnet,
      occasion: occasionMagnet,
      lens,
      maxPlaces: 14,
      maxFriends: 6,
    });
  }, [graph, showMacro, drillFilter, circleMagnet, occasionMagnet, lens]);

  const coreNodes = useMemo(
    () =>
      (microSlice?.nodes ?? []).filter((n): n is PersonNode | PlaceNode => n.kind === 'person' || n.kind === 'place'),
    [microSlice],
  );

  const linkEdges = useMemo(() => {
    if (!microSlice) return [];
    const ids = new Set(coreNodes.map((n) => n.id));
    return microSlice.edges.filter((e) => (e.relation === 'tagged' || e.relation === 'wants_to_go') && ids.has(e.source) && ids.has(e.target));
  }, [microSlice, coreNodes]);

  const allOccasions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const n of graph.nodes) {
      if (n.kind === 'place') n.props.occasions.forEach((o) => counts.set(o, (counts.get(o) ?? 0) + 1));
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k]) => k);
  }, [graph.nodes]);

  const allCircles = useMemo(() => {
    const set = new Set<string>();
    for (const n of graph.nodes) {
      if (n.kind === 'person' && !n.props.isMe && n.props.circle) set.add(n.props.circle);
    }
    return [...set];
  }, [graph.nodes]);

  const areasOrder = useMemo(
    () => [...new Set(coreNodes.filter((n): n is PlaceNode => n.kind === 'place').map((p) => p.props.area))].sort(),
    [coreNodes],
  );

  const bodiesRef = useRef<Body[]>([]);
  const ripplesRef = useRef<Ripple[]>([]);
  const particlesRef = useRef<Particle[]>([]);
  const nodeAlphaRef = useRef<Map<string, number>>(new Map());
  const edgeAlphaRef = useRef<Map<number, number>>(new Map());
  const dragIdRef = useRef<string | null>(null);
  const pointerRef = useRef({ x: 0, y: 0 });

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
  }, [showMacro]);

  // 마이크로 노드 물리 초기화 + 승격 충격파
  useEffect(() => {
    if (showMacro) return;
    const prevById = new Map(bodiesRef.current.map((b) => [b.id, b]));
    const cx = size.w / 2;
    const cy = size.h / 2;

    const areaAnchors = new Map<string, { x: number; y: number }>();
    areasOrder.forEach((a, i) => {
      const ang = -Math.PI * 0.78 + (i / Math.max(1, areasOrder.length)) * Math.PI * 2;
      areaAnchors.set(a, { x: cx + Math.cos(ang) * Math.min(240, size.w * 0.26), y: cy + Math.sin(ang) * Math.min(150, size.h * 0.25) });
    });

    bodiesRef.current = coreNodes.map((node, idx) => {
      const prev = prevById.get(node.id);
      const r =
        node.kind === 'person'
          ? node.props.isMe
            ? 25
            : 19 + Math.min(4, node.props.sharedWithMeCount)
          : node.props.tier === 'hub'
            ? 24
            : node.props.tier === 'shared'
              ? 19
              : node.props.tier === 'planned'
                ? 11.5
                : 15;

      if (
        prev &&
        prev.node.kind === 'place' &&
        node.kind === 'place' &&
        prev.node.props.tier !== node.props.tier &&
        (node.props.tier === 'shared' || node.props.tier === 'hub')
      ) {
        ripplesRef.current.push(
          { x: prev.x, y: prev.y, r, alpha: 0.95, color: isLight ? '#b45309' : '#f2b84b' },
          { x: prev.x, y: prev.y, r: r * 0.5, alpha: 0.85, color: isLight ? '#e05232' : '#ff6b4a' },
        );
      }

      if (prev) return { ...prev, node, r };

      if (node.kind === 'person') {
        if (node.props.isMe) return { id: node.id, node, x: cx, y: cy, vx: 0, vy: 0, r, phase: idx };
        const ang = (idx * 1.9) % (Math.PI * 2);
        return { id: node.id, node, x: cx + Math.cos(ang) * 140, y: cy + Math.sin(ang) * 105, vx: 0, vy: 0, r, phase: idx };
      }

      const anchor = areaAnchors.get(node.props.area) ?? { x: cx, y: cy };
      const ang = (idx * 2.4) % (Math.PI * 2);
      return {
        id: node.id,
        node,
        x: anchor.x + Math.cos(ang) * 52,
        y: anchor.y + Math.sin(ang) * 44,
        vx: 0,
        vy: 0,
        r,
        phase: idx * 0.85,
      };
    });

    const parts: Particle[] = [];
    linkEdges.forEach((e, edgeIdx) => {
      const count = e.relation === 'tagged' ? Math.min(3, Math.max(1, e.props?.visitCount ?? 1)) : 1;
      for (let k = 0; k < count; k++) {
        parts.push({
          edgeIdx,
          t: k / count,
          speed: e.relation === 'tagged' ? 0.0011 + Math.min(0.0008, (e.props?.visitCount ?? 1) * 0.0002) : 0.00055,
          size: e.relation === 'tagged' ? 2.4 : 1.5,
        });
      }
    });
    particlesRef.current = parts;
  }, [showMacro, coreNodes, linkEdges, areasOrder, size.w, size.h, isLight]);

  // 2-hop 추론 카드
  const focusId = hoveredId ?? selectedId;
  const { reasoningCard, promotableTarget, proofNodeIds, proofEdgeIndices } = useMemo(() => {
    if (showMacro) return { reasoningCard: null, promotableTarget: null, proofNodeIds: null, proofEdgeIndices: new Set<number>() };
    const byId = new Map(coreNodes.map((n) => [n.id, n]));
    const pNodes = new Set<string>();
    const pEdges = new Set<number>();

    let card: { title: string; body: string; badges: string[] } | null = null;
    let promote: { placeId: string; name: string } | null = null;

    if (focusId && byId.has(focusId)) {
      const sel = byId.get(focusId)!;
      pNodes.add(focusId);
      linkEdges.forEach((e, idx) => {
        if (e.source === focusId || e.target === focusId) {
          pEdges.add(idx);
          pNodes.add(e.source);
          pNodes.add(e.target);
        }
      });

      if (sel.kind === 'place') {
        const p = sel.props;
        if (p.tier === 'hub' || p.tier === 'shared') {
          const names = ['나', ...p.friendTaggers.slice(0, 4).map((f) => f.name)].join(' · ');
          const extra = p.friendTaggers.length > 4 ? ` 외 ${p.friendTaggers.length - 4}명` : '';
          card = {
            title: `공동 맛집 허브 (${p.totalTaggers}명 인정 · 총 ${p.totalVisits}회)`,
            body: `${names}${extra}의 신뢰가 모인 ${p.areaLabel} 대표 ${p.category} 허브예요.`,
            badges: p.occasions.map((o) => `#${o}`),
          };
        } else if (p.tier === 'friend' && p.friendTaggers.length > 0) {
          const top = [...p.friendTaggers].sort((a, b) => b.visitCount - a.visitCount)[0];
          const fNodeId = `person:${top.userId}`;
          const fNode = byId.get(fNodeId);
          pNodes.add(graph.meId);
          linkEdges.forEach((e, idx) => {
            if (e.source === graph.meId) {
              const pairIdx = linkEdges.findIndex((e2) => e2.source === fNodeId && e2.target === e.target);
              if (pairIdx >= 0) {
                pNodes.add(e.target);
                pEdges.add(idx);
                pEdges.add(pairIdx);
              }
            }
          });
          const aff = fNode && fNode.kind === 'person' ? Math.round(fNode.props.tasteAffinity * 100) : 0;
          card = {
            title: `2-Hop 추천 증명 · 입맛 궁합 ${aff}% ${top.name}님 외 ${Math.max(0, p.friendTaggers.length - 1)}명 추천`,
            body: `${top.name}님이 ${top.visitCount}회 태깅한 집이에요.${top.memo ? ` “${top.memo}”` : ''}`,
            badges: p.occasions.map((o) => `#${o}`),
          };
          promote = { placeId: p.placeId, name: sel.label };
        } else if (p.tier === 'solo') {
          card = {
            title: `나만의 숨은 맛집 (${Math.max(1, p.myVisitCount)}회)`,
            body: `지인에게 공유해 친구도 태깅하면 우리 네트워크의 공동 맛집 허브로 승격돼요.`,
            badges: p.occasions.map((o) => `#${o}`),
          };
        } else {
          card = {
            title: `방문예정`,
            body: `다녀온 뒤 태깅하면 중력 우주의 정식 항성으로 연결돼요.`,
            badges: p.occasions.map((o) => `#${o}`),
          };
          promote = { placeId: p.placeId, name: sel.label };
        }
      } else if (sel.kind === 'person' && !sel.props.isMe) {
        const aff = Math.round(sel.props.tasteAffinity * 100);
        card = {
          title: `${sel.label} (${sel.props.circle ?? '지인'}) · 입맛 궁합 ${aff}%`,
          body: `나와 공동 맛집 ${sel.props.sharedWithMeCount}곳을 공유 중이에요. 점선으로 연결된 곳은 아직 내가 안 가본 추천 집이에요.`,
          badges: [`공동 ${sel.props.sharedWithMeCount}곳`, `총 ${sel.props.taggedPlaceCount}곳`],
        };
      }
    }

    return {
      reasoningCard: card,
      promotableTarget: promote,
      proofNodeIds: pNodes.size > 0 ? pNodes : null,
      proofEdgeIndices: pEdges,
    };
  }, [showMacro, coreNodes, linkEdges, focusId, graph.meId]);

  // 60fps Canvas 마이크로 우주 렌더링
  useEffect(() => {
    if (showMacro) return;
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

      const cx = cw / 2;
      const cy = ch / 2;
      const bodies = bodiesRef.current;
      const byId = new Map(bodies.map((b) => [b.id, b]));
      const curCfg = cfgRef.current;
      const cam = cameraRef.current;

      const areaAnchors = new Map<string, { x: number; y: number }>();
      areasOrder.forEach((a, i) => {
        const ang = -Math.PI * 0.78 + (i / Math.max(1, areasOrder.length)) * Math.PI * 2;
        areaAnchors.set(a, {
          x: cx + Math.cos(ang) * Math.min(245, cw * 0.26) * curCfg.edgeLengthScale,
          y: cy + Math.sin(ang) * Math.min(150, ch * 0.25) * curCfg.edgeLengthScale,
        });
      });

      // 물리 스텝 (일시정지 시 Freeze, 드래그 노드는 항상 이동 가능)
      if (!pausedRef.current) {
        for (let i = 0; i < bodies.length; i++) {
          for (let j = i + 1; j < bodies.length; j++) {
            const a = bodies[i];
            const b = bodies[j];
            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const d = Math.hypot(dx, dy) || 0.1;
            const minDist = (a.r + b.r) * curCfg.nodeScale + 58 * curCfg.repulsion;
            if (d < minDist) {
              // 노드 간 충돌/반발 속도를 부드럽고 천천히 감쇠
              const f = ((minDist - d) / d) * 0.032 * curCfg.repulsion;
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
          const ideal = (e.relation === 'tagged' ? 136 : 182) * curCfg.edgeLengthScale;
          const f = ((d - ideal) / d) * 0.0055;
          s.vx += dx * f;
          s.vy += dy * f;
          t.vx -= dx * f;
          t.vy -= dy * f;
        }
      }

      for (const b of bodies) {
        if (dragIdRef.current === b.id) {
          b.x = pointerRef.current.x;
          b.y = pointerRef.current.y;
          b.vx = 0;
          b.vy = 0;
          continue;
        }
        if (pausedRef.current) continue;
        if (b.node.kind === 'place') {
          const anchor = areaAnchors.get(b.node.props.area) ?? { x: cx, y: cy };
          b.vx += (anchor.x - b.x) * (b.node.props.tier === 'hub' ? 0.0045 : 0.0075) * curCfg.centerForce;
          b.vy += (anchor.y - b.y) * (b.node.props.tier === 'hub' ? 0.0045 : 0.0075) * curCfg.centerForce;
          if (b.node.props.tier === 'hub') {
            b.vx += (cx - b.x) * 0.0045 * curCfg.centerForce;
            b.vy += (cy - b.y) * 0.0045 * curCfg.centerForce;
          }
        } else if (b.node.props.isMe) {
          b.vx += (cx - b.x) * 0.018 * curCfg.centerForce;
          b.vy += (cy - b.y) * 0.018 * curCfg.centerForce;
        } else {
          b.vx += (cx - b.x) * 0.003 * curCfg.centerForce;
          b.vy += (cy - b.y) * 0.003 * curCfg.centerForce;
        }

        b.vx += Math.cos(tick * 0.0045 + b.phase) * 0.005;
        b.vy += Math.sin(tick * 0.0038 + b.phase) * 0.005;
        b.vx *= 0.86;
        b.vy *= 0.86;
        // 최고 속도 제한으로 충돌·복귀 시 튕김 없이 잔잔하게 이동
        const spd = Math.hypot(b.vx, b.vy);
        if (spd > 1.8) {
          b.vx = (b.vx / spd) * 1.8;
          b.vy = (b.vy / spd) * 1.8;
        }
        // 엣지 길이를 크게 늘렸을 때도 자유롭게 펼쳐지도록 느슨한 경계 적용
        b.x = Math.max(-cw, Math.min(cw * 2, b.x + b.vx));
        b.y = Math.max(-ch, Math.min(ch * 2, b.y + b.vy));
      }

      // 렌더링 (라이트 / 다크 동기화)
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const brandCol = isLight ? '#b45309' : '#f2b84b';
      const accentCol = isLight ? '#e05232' : '#ff6b4a';
      const inkCol = isLight ? '#171614' : '#f5f2eb';
      const mutedCol = isLight ? '#78716c' : '#8a8f9e';
      const haloCol = isLight ? 'rgba(250,247,242,0.92)' : 'rgba(12,14,20,0.88)';

      const bgGrad = ctx.createRadialGradient(cx, cy, 24, cx, cy, Math.max(cw, ch) * 0.68);
      if (isLight) {
        bgGrad.addColorStop(0, '#ffffff');
        bgGrad.addColorStop(0.58, '#faf7f2');
        bgGrad.addColorStop(1, '#f1ece2');
      } else {
        bgGrad.addColorStop(0, '#1f1c18');
        bgGrad.addColorStop(0.58, '#131620');
        bgGrad.addColorStop(1, '#0c0e14');
      }
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, cw, ch);

      // 월드 카메라 변환 (줌 & 패닝)
      ctx.save();
      ctx.translate(cx + cam.x, cy + cam.y);
      ctx.scale(cam.zoom, cam.zoom);
      ctx.translate(-cx, -cy);

      // 동적 동네 성운
      if (curCfg.showNebulae) {
      const areaGroups = new Map<string, { label: string; pts: Array<{ x: number; y: number }> }>();
      for (const b of bodies) {
        if (b.node.kind !== 'place') continue;
        const g = areaGroups.get(b.node.props.area) ?? { label: b.node.props.areaLabel.replace(/^수원\s+/, ''), pts: [] };
        g.pts.push({ x: b.x, y: b.y });
        areaGroups.set(b.node.props.area, g);
      }
      [...areaGroups.entries()].forEach(([, g], idx) => {
        const gx = g.pts.reduce((s, p) => s + p.x, 0) / g.pts.length;
        const gy = g.pts.reduce((s, p) => s + p.y, 0) / g.pts.length;
        let rx = 74;
        let ry = 58;
        for (const p of g.pts) {
          rx = Math.max(rx, Math.abs(p.x - gx) + 60 * curCfg.nodeScale);
          ry = Math.max(ry, Math.abs(p.y - gy) + 52 * curCfg.nodeScale);
        }
        const col = NEBULA_COLORS[idx % NEBULA_COLORS.length];
        const rad = Math.max(rx, ry);
        const ng = ctx.createRadialGradient(gx, gy, rad * 0.1, gx, gy, rad);
        ng.addColorStop(0, `rgba(${col.rgb},${isLight ? 0.11 : 0.14})`);
        ng.addColorStop(0.7, `rgba(${col.rgb},${isLight ? 0.04 : 0.05})`);
        ng.addColorStop(1, `rgba(${col.rgb},0)`);
        ctx.save();
        ctx.fillStyle = ng;
        ctx.beginPath();
        ctx.ellipse(gx, gy, rx * 1.05, ry * 1.05, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = isLight ? col.strokeLight : col.strokeDark;
        ctx.lineWidth = 1;
        ctx.setLineDash([3, 5]);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = isLight ? 'rgba(98,93,84,0.72)' : 'rgba(245,242,235,0.52)';
        ctx.font = '500 13px -apple-system, BlinkMacSystemFont, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`#${g.label}`, gx, gy - ry * 0.84);
        ctx.restore();
      });
      }

      // 충격파
      ripplesRef.current = ripplesRef.current.filter((rp) => rp.alpha > 0.02);
      for (const rp of ripplesRef.current) {
        rp.r += 1.05;
        rp.alpha *= 0.982;
        ctx.save();
        ctx.beginPath();
        ctx.arc(rp.x, rp.y, rp.r, 0, Math.PI * 2);
        ctx.strokeStyle = rp.color;
        ctx.globalAlpha = rp.alpha;
        ctx.lineWidth = 2.4;
        ctx.stroke();
        ctx.restore();
      }

      // 관계 필라멘트
      linkEdges.forEach((e, idx) => {
        const s = byId.get(e.source);
        const t = byId.get(e.target);
        if (!s || !t) return;
        const on = !proofNodeIds || proofEdgeIndices.has(idx);
        const isDisc = t.node.kind === 'place' && t.node.props.tier === 'friend';
        const isHub = t.node.kind === 'place' && (t.node.props.tier === 'hub' || t.node.props.tier === 'shared');
        const targetAlpha = on ? (isHub ? (isLight ? 0.56 : 0.68) : (isLight ? 0.42 : 0.48)) : 0.08;
        const prevAlpha = edgeAlphaRef.current.get(idx) ?? 0;
        const curAlpha = prevAlpha + (targetAlpha - prevAlpha) * 0.025;
        edgeAlphaRef.current.set(idx, curAlpha);
        const mx = (s.x + t.x) / 2 + (t.y - s.y) * 0.09;
        const my = (s.y + t.y) / 2 - (t.x - s.x) * 0.09;

        ctx.save();
        ctx.beginPath();
        ctx.moveTo(s.x, s.y);
        ctx.quadraticCurveTo(mx, my, t.x, t.y);
        ctx.strokeStyle = isDisc ? accentCol : e.relation === 'tagged' ? brandCol : mutedCol;
        ctx.lineWidth = (isHub ? 2.2 : 1.3) * curCfg.edgeWidthScale;
        ctx.globalAlpha = curAlpha;
        if (isDisc || e.relation === 'wants_to_go') ctx.setLineDash([5, 4]);
        ctx.stroke();

        // 관계 이름 표시 (옵션 활성화 시)
        if (curCfg.showEdgeLabels && on) {
          const lx = 0.25 * s.x + 0.5 * mx + 0.25 * t.x;
          const ly = 0.25 * s.y + 0.5 * my + 0.25 * t.y;
          const lbl = e.relation === 'tagged' ? `태깅 ${e.props?.visitCount ?? 1}회` : '방문예정';
          ctx.setLineDash([]);
          ctx.globalAlpha = isLight ? 0.85 : 0.88;
          ctx.font = '500 11.5px -apple-system, BlinkMacSystemFont, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.lineWidth = 2.6;
          ctx.strokeStyle = haloCol;
          ctx.strokeText(lbl, lx, ly);
          ctx.fillStyle = isDisc ? accentCol : e.relation === 'tagged' ? brandCol : mutedCol;
          ctx.fillText(lbl, lx, ly);
        }
        ctx.restore();
      });

      // 에너지 입자 (옵션 활성화 시)
      if (curCfg.showParticles) {
      for (const pt of particlesRef.current) {
        const e = linkEdges[pt.edgeIdx];
        if (!e) continue;
        const s = byId.get(e.source);
        const t = byId.get(e.target);
        if (!s || !t) continue;
        if (!pausedRef.current) pt.t = (pt.t + pt.speed) % 1;
        if (proofNodeIds && !proofEdgeIndices.has(pt.edgeIdx)) continue;
        const mx = (s.x + t.x) / 2 + (t.y - s.y) * 0.09;
        const my = (s.y + t.y) / 2 - (t.x - s.x) * 0.09;
        const u = 1 - pt.t;
        const px = u * u * s.x + 2 * u * pt.t * mx + pt.t * pt.t * t.x;
        const py = u * u * s.y + 2 * u * pt.t * my + pt.t * pt.t * t.y;
        const isDisc = t.node.kind === 'place' && t.node.props.tier === 'friend';
        ctx.save();
        ctx.beginPath();
        ctx.arc(px, py, pt.size * Math.max(0.8, Math.min(1.5, curCfg.edgeWidthScale)), 0, Math.PI * 2);
        ctx.fillStyle = isDisc ? accentCol : isLight ? '#d97706' : '#ffd57a';
        ctx.shadowColor = isDisc ? accentCol : brandCol;
        ctx.shadowBlur = isLight ? 4 : 8;
        ctx.fill();
        ctx.restore();
      }
      }

      // 노드 렌더링 (nodeScale 반영)
      for (const b of bodies) {
        const on = !proofNodeIds || proofNodeIds.has(b.id);
        const isSel = b.id === selectedId;
        const pulse = 1 + Math.sin(tick * 0.014 + b.phase) * 0.045;
        const drawR = b.r * curCfg.nodeScale;
        const targetNodeAlpha = on ? 1 : 0.16;
        const prevNodeAlpha = nodeAlphaRef.current.get(b.id) ?? 0;
        const curNodeAlpha = prevNodeAlpha + (targetNodeAlpha - prevNodeAlpha) * 0.025;
        nodeAlphaRef.current.set(b.id, curNodeAlpha);

        ctx.save();
        ctx.globalAlpha = curNodeAlpha;

        if (b.node.kind === 'place') {
          const p = b.node.props;
          const isHub = p.tier === 'hub' || p.tier === 'shared';
          const isDisc = p.tier === 'friend';
          const isPlan = p.tier === 'planned';

          if (isHub) {
            const g = ctx.createRadialGradient(b.x, b.y, drawR * 0.25, b.x, b.y, drawR * 2.4 * pulse);
            g.addColorStop(
              0,
              p.tier === 'hub'
                ? isLight
                  ? 'rgba(224,82,50,0.24)'
                  : 'rgba(255,107,74,0.44)'
                : isLight
                  ? 'rgba(180,83,9,0.22)'
                  : 'rgba(242,184,75,0.36)',
            );
            g.addColorStop(1, 'rgba(242,184,75,0)');
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.arc(b.x, b.y, drawR * 2.4 * pulse, 0, Math.PI * 2);
            ctx.fill();
          }

          if (isSel) {
            ctx.beginPath();
            ctx.arc(b.x, b.y, drawR + 6, 0, Math.PI * 2);
            ctx.strokeStyle = brandCol;
            ctx.lineWidth = 2.2;
            ctx.stroke();
          }

          ctx.beginPath();
          ctx.arc(b.x, b.y, drawR, 0, Math.PI * 2);
          ctx.fillStyle =
            p.tier === 'hub'
              ? accentCol
              : isHub || p.tier === 'solo'
                ? brandCol
                : isLight
                  ? '#ffffff'
                  : '#1b1e28';
          ctx.fill();
          ctx.lineWidth = isDisc ? 2.2 : 1.6;
          ctx.strokeStyle = isDisc ? accentCol : isPlan ? mutedCol : isLight ? '#ffffff' : '#fff7e6';
          if (isDisc || isPlan) ctx.setLineDash([4, 3]);
          ctx.stroke();
          ctx.setLineDash([]);

          ctx.fillStyle = isDisc ? accentCol : isPlan ? mutedCol : isLight ? '#ffffff' : '#14151a';
          ctx.font = `600 ${Math.max(10.5, Math.round(12 * curCfg.nodeScale * 10) / 10)}px -apple-system, BlinkMacSystemFont, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(isPlan ? '예정' : isDisc ? '추천' : `${p.totalTaggers}명`, b.x, b.y);

          const believers = [...(p.myTagged ? ['나'] : []), ...p.friendTaggers.map((f) => f.name.slice(0, 1))].slice(0, 4);
          if (believers.length >= 2) {
            believers.forEach((ch, idx) => {
              const bx = b.x + (idx - (believers.length - 1) / 2) * 13;
              const by = b.y - drawR - 5;
              ctx.beginPath();
              ctx.arc(bx, by, 6.2, 0, Math.PI * 2);
              ctx.fillStyle = ch === '나' ? inkCol : isLight ? '#ffffff' : '#1f222c';
              ctx.fill();
              ctx.strokeStyle = brandCol;
              ctx.lineWidth = 1.1;
              ctx.stroke();
              ctx.fillStyle = ch === '나' ? (isLight ? '#ffffff' : '#121316') : inkCol;
              ctx.font = '800 7.5px -apple-system, BlinkMacSystemFont, sans-serif';
              ctx.fillText(ch, bx, by + 0.5);
            });
          }

          if (curCfg.showLabels || isSel) {
            ctx.font = `${isSel || isHub ? '600 15.5px' : '500 14.5px'} -apple-system, BlinkMacSystemFont, sans-serif`;
            ctx.lineWidth = 3.2;
            ctx.strokeStyle = haloCol;
            ctx.strokeText(b.node.label, b.x, b.y + drawR + 17);
            ctx.fillStyle = inkCol;
            ctx.fillText(b.node.label, b.x, b.y + drawR + 17);
          }
        } else {
          const isMe = b.node.props.isMe;
          if (!isMe) {
            const arcR = drawR + 5;
            ctx.beginPath();
            ctx.arc(b.x, b.y, arcR, 0, Math.PI * 2);
            ctx.strokeStyle = isLight ? 'rgba(23,22,20,0.12)' : 'rgba(255,255,255,0.14)';
            ctx.lineWidth = 2.4;
            ctx.stroke();
            ctx.beginPath();
            ctx.arc(b.x, b.y, arcR, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0.08, b.node.props.tasteAffinity));
            ctx.strokeStyle = accentCol;
            ctx.lineWidth = 2.6;
            ctx.lineCap = 'round';
            ctx.stroke();
          }

          if (isSel) {
            ctx.beginPath();
            ctx.arc(b.x, b.y, drawR + 9, 0, Math.PI * 2);
            ctx.strokeStyle = brandCol;
            ctx.lineWidth = 2;
            ctx.stroke();
          }

          ctx.beginPath();
          ctx.arc(b.x, b.y, drawR, 0, Math.PI * 2);
          ctx.fillStyle = isMe ? inkCol : isLight ? '#ffffff' : '#242836';
          ctx.fill();
          ctx.lineWidth = isMe ? 3 : 1.6;
          ctx.strokeStyle = isMe ? brandCol : isLight ? '#d6cfc2' : '#9ca3af';
          ctx.stroke();

          ctx.fillStyle = isMe ? (isLight ? '#ffffff' : '#121316') : inkCol;
          ctx.font = `600 ${Math.max(11.5, Math.round(14 * curCfg.nodeScale * 10) / 10)}px -apple-system, BlinkMacSystemFont, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(b.node.label, b.x, b.y);

          if (curCfg.showLabels || isSel) {
            const subText = isMe ? 'MY GRAVITY' : `${b.node.props.circle ?? '지인'} · ${Math.round(b.node.props.tasteAffinity * 100)}%`;
            ctx.font = '500 12px -apple-system, BlinkMacSystemFont, sans-serif';
            ctx.lineWidth = 3;
            ctx.strokeStyle = haloCol;
            ctx.strokeText(subText, b.x, b.y + drawR + 18);
            ctx.fillStyle = isMe ? brandCol : accentCol;
            ctx.fillText(subText, b.x, b.y + drawR + 18);
          }
        }

        ctx.restore();
      }

      ctx.restore(); // 카메라 변환 복원
      ctx.restore(); // DPR 변환 복원
      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(rafId);
  }, [showMacro, size, isLight, linkEdges, selectedId, areasOrder, proofNodeIds, proofEdgeIndices]);

  // 휠 줌(커서 중심) — 페이지 스크롤 간섭 없이 캔버스 위에서만 작동
  useEffect(() => {
    if (showMacro) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = canvas.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      const dy = Math.max(-60, Math.min(60, e.deltaY));
      const factor = Math.exp(-dy * 0.0018);
      setCameraZoom(cameraRef.current.zoom * factor, sx, sy);
    };
    canvas.addEventListener('wheel', onWheel, { passive: false });
    return () => canvas.removeEventListener('wheel', onWheel);
  });

  const hitTest = (wx: number, wy: number, extraPad = 10): Body | null => {
    const bodies = bodiesRef.current;
    const ns = cfgRef.current.nodeScale;
    for (let i = bodies.length - 1; i >= 0; i--) {
      const b = bodies[i];
      if (Math.hypot(wx - b.x, wy - b.y) <= b.r * ns + extraPad) return b;
    }
    return null;
  };

  const firePromote = (placeId: string, name: string) => {
    const meBody = bodiesRef.current.find((b) => b.id === graph.meId);
    if (meBody) ripplesRef.current.push({ x: meBody.x, y: meBody.y, r: meBody.r, alpha: 0.9, color: isLight ? '#b45309' : '#f2b84b' });
    onPromotePlace(placeId, name);
  };

  // ───────── Level 1: 매크로 성단 뷰 (대규모 그래프에서 300곳 → 5~6개 성단으로 압축) ─────────
  if (showMacro) {
    return (
      <div
        className={`relative flex flex-col overflow-hidden rounded-3xl bg-surface shadow-float ${
          isFullscreen
            ? 'fixed inset-3 z-50 ring-1 ring-line/60'
            : (containerClassName ?? 'h-[58dvh] min-h-[420px] lg:h-[calc(100dvh-180px)] lg:min-h-[580px]')
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line/60 bg-surface-2/40 px-3 py-2.5 lg:px-4 lg:py-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-xl bg-brand px-2 py-0.5 font-mono text-[11px] font-semibold text-brand-ink">ATLAS · LEVEL 1</span>
            <p className="text-xs font-bold text-ink">
              맛집 {graph.summary.totalPlaces}곳 · 지인 {graph.summary.friendCount}명을{' '}
              <span className="text-brand">{macroClusters.length}개 성단</span>으로 압축했어요. 클릭해 줌인하세요!
            </p>
          </div>
          <div className="no-scrollbar flex w-full flex-nowrap items-center gap-1.5 overflow-x-auto sm:w-auto sm:overflow-visible">
            <div className="inline-flex shrink-0 overflow-hidden rounded-full bg-surface p-0.5 text-[11px] font-bold shadow-sm">
              <button
                type="button"
                onClick={() => setMacroGroupBy('area')}
                className={`min-h-8 rounded-full px-3 py-0.5 transition lg:min-h-0 lg:px-2.5 ${macroGroupBy === 'area' ? 'bg-brand text-brand-ink' : 'text-ink-muted hover:text-ink'}`}
              >
                동네 성단
              </button>
              <button
                type="button"
                onClick={() => setMacroGroupBy('circle')}
                className={`min-h-8 rounded-full px-3 py-0.5 transition lg:min-h-0 lg:px-2.5 ${macroGroupBy === 'circle' ? 'bg-accent text-accent-ink' : 'text-ink-muted hover:text-ink'}`}
              >
                관계 서클
              </button>
            </div>
            <button
              type="button"
              onClick={() => setDrillFilter({ kind: 'global_top', key: 'all', label: '전체 시너지 TOP 14' })}
              className="min-h-8 shrink-0 rounded-full bg-brand-soft px-3 py-1 text-[11px] font-bold text-brand transition hover:bg-brand hover:text-brand-ink lg:min-h-0"
            >
              전체 TOP 14 바로 보기 →
            </button>
          </div>
        </div>

        <MacroGalaxyCanvas
          clusters={macroClusters}
          isLight={isLight}
          cfg={cfg}
          paused={paused}
          onChangeCfg={setCfg}
          onTogglePause={() => setPaused((v) => !v)}
          onResetCfg={() => setCfg(DEFAULT_GRAPH_CFG)}
          settingsOpen={showSettings}
          onToggleSettings={() => setShowSettings((v) => !v)}
          onCloseSettings={() => setShowSettings(false)}
          isFullscreen={isFullscreen}
          onToggleFullscreen={() => setIsFullscreen((v) => !v)}
          onBackgroundClick={onBackgroundClick}
          onDrill={(cl) => {
            cameraRef.current = { x: 0, y: 0, zoom: 1 };
            setZoom(1);
            setShowSettings(false);
            setDrillFilter({ kind: cl.kind, key: cl.key, label: cl.label });
          }}
        />
      </div>
    );
  }

  // ───────── Level 2: 마이크로 중력 우주 (항상 TOP 14 맛집 + TOP 6 지인, ≤ 21 노드) ─────────
  return (
    <div
      ref={containerRef}
      className={`relative overflow-hidden rounded-3xl bg-surface shadow-float ${
        isFullscreen
          ? 'fixed inset-3 z-50 ring-1 ring-line/60'
          : (containerClassName ?? 'h-[58dvh] min-h-[420px] lg:h-[calc(100dvh-180px)] lg:min-h-[580px]')
      }`}
    >
      <canvas
        ref={canvasRef}
        className="block h-full w-full cursor-grab touch-none active:cursor-grabbing"
        onPointerDown={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const sx = e.clientX - rect.left;
          const sy = e.clientY - rect.top;
          activePointersRef.current.set(e.pointerId, { x: sx, y: sy });
          (e.currentTarget as Element).setPointerCapture?.(e.pointerId);

          if (activePointersRef.current.size === 2) {
            const [p1, p2] = [...activePointersRef.current.values()];
            pinchRef.current = {
              active: true,
              startDist: Math.max(10, Math.hypot(p2.x - p1.x, p2.y - p1.y)),
              startZoom: cameraRef.current.zoom,
            };
            dragIdRef.current = null;
            panDragRef.current.active = false;
            return;
          }

          const w = screenToWorld(sx, sy);
          pointerRef.current = w;
          const hit = hitTest(w.x, w.y, e.pointerType === 'touch' ? 16 : 10);
          if (hit) {
            dragIdRef.current = hit.id;
            onSelect(hit.id);
            ripplesRef.current.push({ x: hit.x, y: hit.y, r: hit.r * cfgRef.current.nodeScale, alpha: 0.65, color: isLight ? '#b45309' : '#f2b84b' });
          } else {
            panDragRef.current = { active: true, sx, sy, ox: cameraRef.current.x, oy: cameraRef.current.y };
          }
        }}
        onPointerMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const sx = e.clientX - rect.left;
          const sy = e.clientY - rect.top;
          if (activePointersRef.current.has(e.pointerId)) {
            activePointersRef.current.set(e.pointerId, { x: sx, y: sy });
          }
          if (pinchRef.current.active && activePointersRef.current.size >= 2) {
            const [p1, p2] = [...activePointersRef.current.values()];
            const dist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
            const midX = (p1.x + p2.x) / 2;
            const midY = (p1.y + p2.y) / 2;
            setCameraZoom(pinchRef.current.startZoom * (dist / pinchRef.current.startDist), midX, midY);
            return;
          }
          if (panDragRef.current.active) {
            cameraRef.current.x = panDragRef.current.ox + (sx - panDragRef.current.sx);
            cameraRef.current.y = panDragRef.current.oy + (sy - panDragRef.current.sy);
            return;
          }
          const w = screenToWorld(sx, sy);
          pointerRef.current = w;
          if (!dragIdRef.current) setHoveredId(hitTest(w.x, w.y)?.id ?? null);
        }}
        onPointerUp={(e) => {
          activePointersRef.current.delete(e.pointerId);
          if (pinchRef.current.active && activePointersRef.current.size < 2) {
            pinchRef.current.active = false;
            return;
          }
          if (panDragRef.current.active) {
            const rect = e.currentTarget.getBoundingClientRect();
            const sx = e.clientX - rect.left;
            const sy = e.clientY - rect.top;
            const dist = Math.hypot(sx - panDragRef.current.sx, sy - panDragRef.current.sy);
            if (dist < 5) onBackgroundClick?.();
          }
          dragIdRef.current = null;
          panDragRef.current.active = false;
        }}
        onPointerCancel={(e) => {
          activePointersRef.current.delete(e.pointerId);
          if (activePointersRef.current.size < 2) pinchRef.current.active = false;
          dragIdRef.current = null;
          panDragRef.current.active = false;
        }}
      />

      {/* 우하단: 뷰포트 컨트롤 바 (아틀라스 뷰 전체 보기 삭제됨) */}
      <GraphViewportBar
        scopeLabel="지식그래프"
        zoom={zoom}
        onZoomOut={() => setCameraZoom(cameraRef.current.zoom - 0.2)}
        onZoomIn={() => setCameraZoom(cameraRef.current.zoom + 0.2)}
        settingsOpen={showSettings}
        onToggleSettings={() => setShowSettings((v) => !v)}
        className="pointer-events-auto absolute bottom-3 end-3 z-20"
      />

      {/* 지식그래프 공통 설정 팝오버 (공용 컴포넌트 — Level 1 / Level 2 100% 동일 기능 맵핑) */}
      {showSettings ? (
        <AtlasSettingsPopover
          cfg={cfg}
          paused={paused}
          onChangeCfg={setCfg}
          onTogglePause={() => setPaused((v) => !v)}
          onReset={() => {
            setCfg(DEFAULT_GRAPH_CFG);
            cameraRef.current = { x: 0, y: 0, zoom: 1 };
            setZoom(1);
          }}
          onClose={() => setShowSettings(false)}
        />
      ) : null}

      {/* 상단: 브레드크럼(매크로 복귀) + 시맨틱 자석 바 */}
      <div className="pointer-events-auto absolute inset-x-3 top-3 flex flex-col items-start gap-1.5 lg:flex-row lg:flex-wrap lg:items-center lg:justify-between">
        <div className="no-scrollbar flex max-w-full flex-nowrap items-center gap-1 overflow-x-auto rounded-full border border-line bg-surface/90 px-2.5 py-1 shadow-sm backdrop-blur lg:flex-wrap lg:overflow-visible">
          {isLargeGraph ? (
            <button
              type="button"
              onClick={() => {
                setDrillFilter(null);
                setOccasionMagnet(null);
                setCircleMagnet(null);
              }}
              className="min-h-8 shrink-0 rounded-full bg-surface-2 px-2.5 py-0.5 text-[11px] font-extrabold text-ink transition hover:bg-brand hover:text-brand-ink lg:min-h-0 lg:px-2 lg:text-[10.5px]"
            >
              ← 전체 성단 ({graph.summary.totalPlaces}곳)
            </button>
          ) : (
            <span className="shrink-0 rounded-xl bg-brand px-2 py-0.5 font-mono text-[11px] font-semibold text-brand-ink">ATLAS</span>
          )}
          {drillFilter ? (
            <span className="shrink-0 px-1 text-[10.5px] font-bold text-brand">
              {drillFilter.label} ({microSlice?.totalMatchedPlaces ?? 0}곳 중 TOP {microSlice?.places.length ?? 0})
            </span>
          ) : null}
          <span className="shrink-0 px-1 font-mono text-[11px] font-semibold text-ink-muted">상황</span>
          {allOccasions.map((occ) => {
            const on = occasionMagnet === occ;
            return (
              <button
                key={occ}
                type="button"
                onClick={() => setOccasionMagnet(on ? null : occ)}
                className={`min-h-8 shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold transition lg:min-h-0 lg:px-2 lg:text-[10.5px] ${
                  on ? 'bg-brand text-brand-ink' : 'text-ink-muted hover:bg-surface-2 hover:text-ink'
                }`}
              >
                #{occ}
              </button>
            );
          })}
        </div>

        {allCircles.length > 0 && drillFilter?.kind !== 'circle' ? (
          <div className="no-scrollbar flex max-w-full flex-nowrap items-center gap-1 overflow-x-auto rounded-full border border-line bg-surface/90 px-2.5 py-1 shadow-sm backdrop-blur lg:flex-wrap lg:overflow-visible">
            <span className="shrink-0 px-1 font-mono text-[11px] font-semibold text-ink-muted">관계</span>
            {allCircles.map((c) => {
              const on = circleMagnet === c;
              return (
                <button
                  key={c}
                  type="button"
                  onClick={() => setCircleMagnet(on ? null : c)}
                  className={`min-h-8 shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold transition lg:min-h-0 lg:px-2 lg:text-[10.5px] ${
                    on ? 'bg-accent text-accent-ink' : 'text-ink-muted hover:bg-surface-2 hover:text-ink'
                  }`}
                >
                  {c}
                </button>
              );
            })}
          </div>
        ) : null}
      </div>

      {/* 하단: 2-Hop 추론 카드 + 충격파 승격 (우하단 툴바와 겹치지 않게 배치) */}
      {reasoningCard ? (
        <div className="absolute inset-x-3 bottom-[68px] flex flex-col gap-2 rounded-2xl border border-brand/35 bg-surface/95 px-3.5 py-2.5 text-xs text-ink shadow-float backdrop-blur sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:px-4 lg:bottom-3 lg:end-[244px] lg:start-3">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="rounded-xl bg-brand-soft px-2 py-0.5 font-mono text-[11px] font-semibold text-brand">REASONING</span>
              <span className="font-bold text-ink">{reasoningCard.title}</span>
              {reasoningCard.badges.map((b) => (
                <span key={b} className="rounded-full bg-surface-2 px-2 py-0.5 text-[10px] font-semibold text-ink-muted">
                  {b}
                </span>
              ))}
            </div>
            <p className="mt-0.5 line-clamp-2 text-ink-muted sm:truncate">{reasoningCard.body}</p>
          </div>
          {promotableTarget ? (
            <button
              type="button"
              onClick={() => firePromote(promotableTarget.placeId, promotableTarget.name)}
              className="min-h-10 w-full shrink-0 rounded-full bg-brand px-3.5 py-1.5 text-xs font-extrabold text-brand-ink transition hover:bg-brand-strong sm:min-h-0 sm:w-auto"
            >
              ✦ 태깅 충격파 발사 → 공동 허브 승격!
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function AtlasSettingsPopover({
  cfg,
  paused,
  onChangeCfg,
  onTogglePause,
  onReset,
  onClose,
}: {
  cfg: GraphConfig;
  paused: boolean;
  onChangeCfg: React.Dispatch<React.SetStateAction<GraphConfig>>;
  onTogglePause: () => void;
  onReset: () => void;
  onClose: () => void;
}) {
  return (
    <div
      role="dialog"
      aria-label="지식그래프 설정"
      className="shadow-float absolute bottom-16 end-3 z-30 flex w-72 max-w-[calc(100%-24px)] flex-col gap-3 rounded-3xl bg-surface/95 p-4 text-xs ring-1 ring-line/60 backdrop-blur lg:bottom-14"
    >
      <div className="flex items-center justify-between border-b border-line/50 pb-2">
        <span className="font-bold text-ink">지식그래프 공통 설정</span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onReset}
            className="text-[11px] font-bold text-brand hover:underline"
          >
            초기화
          </button>
          <button
            type="button"
            aria-label="그래프 설정 닫기"
            onClick={onClose}
            className="text-ink-muted hover:text-ink"
          >
            ✕
          </button>
        </div>
      </div>

      <div className="space-y-2.5">
        {(
          [
            ['nodeScale', '노드 크기', 0.6, 1.8, 0.05],
            ['edgeWidthScale', '엣지 두께', 0.4, 2.6, 0.1],
            ['edgeLengthScale', '엣지 길이', 0.5, 2.0, 0.05],
            ['repulsion', '노드 반발력', 0.4, 2.2, 0.1],
            ['centerForce', '중심 인력', 0.3, 2.2, 0.1],
          ] as const
        ).map(([key, label, min, max, step]) => (
          <label key={key} className="flex flex-col gap-1">
            <span className="flex items-center justify-between text-[11px] text-ink-muted">
              <span>{label}</span>
              <strong className="font-mono tabular-nums text-ink">{cfg[key].toFixed(2)}×</strong>
            </span>
            <input
              type="range"
              min={min}
              max={max}
              step={step}
              value={cfg[key]}
              onChange={(e) => onChangeCfg((prev) => ({ ...prev, [key]: Number(e.target.value) }))}
              className="accent-[var(--brand)]"
            />
          </label>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-1.5 border-t border-line/50 pt-2.5">
        <button
          type="button"
          aria-pressed={paused}
          onClick={onTogglePause}
          className={`col-span-2 min-h-9 rounded-xl px-2.5 py-1.5 text-[11px] font-bold transition lg:min-h-0 ${
            paused ? 'bg-accent text-accent-ink' : 'bg-surface-2 text-ink hover:bg-brand-soft hover:text-brand'
          }`}
        >
          {paused ? '▶ 시뮬레이션 재개' : '❚❚ 시뮬레이션 일시정지'}
        </button>
        {(
          [
            ['showLabels', '노드 라벨'],
            ['showEdgeLabels', '관계 이름'],
            ['showParticles', '흐름 입자'],
            ['showNebulae', '동네 성운'],
          ] as const
        ).map(([key, label]) => {
          const on = cfg[key];
          return (
            <button
              key={key}
              type="button"
              aria-pressed={on}
              onClick={() => onChangeCfg((prev) => ({ ...prev, [key]: !prev[key] }))}
              className={`min-h-9 rounded-xl px-2.5 py-1.5 text-[11px] font-bold transition lg:min-h-0 ${
                on ? 'bg-brand-soft text-brand' : 'bg-surface-2 text-ink-muted hover:text-ink'
              }`}
            >
              {on ? '✓ ' : ''}{label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

// Level 1 매크로 성단 인터랙티브 SVG 맵 (수백 곳을 5~8개 성단 행성으로 압축 + 줌 · 패닝 · 전체 보기)
function MacroGalaxyCanvas({
  clusters,
  isLight,
  cfg,
  paused,
  onChangeCfg,
  onTogglePause,
  onResetCfg,
  settingsOpen,
  onToggleSettings,
  onCloseSettings,
  isFullscreen,
  onToggleFullscreen,
  onBackgroundClick,
  onDrill,
}: {
  clusters: MacroCluster[];
  isLight: boolean;
  cfg: GraphConfig;
  paused: boolean;
  onChangeCfg: React.Dispatch<React.SetStateAction<GraphConfig>>;
  onTogglePause: () => void;
  onResetCfg: () => void;
  settingsOpen: boolean;
  onToggleSettings: () => void;
  onCloseSettings: () => void;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
  onBackgroundClick?: () => void;
  onDrill: (cl: MacroCluster) => void;
}) {
  const { nodeScale, edgeWidthScale, edgeLengthScale, repulsion, centerForce, showLabels, showEdgeLabels, showParticles } = cfg;
  const W = 980;
  const H = 520;
  const CX = W / 2;
  const CY = H / 2;
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const containerRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{ active: boolean; sx: number; sy: number; ox: number; oy: number }>({
    active: false,
    sx: 0,
    sy: 0,
    ox: 0,
    oy: 0,
  });

  const clampZ = (z: number) => Math.max(0.35, Math.min(2.4, Math.round(z * 1000) / 1000));

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const dy = Math.max(-60, Math.min(60, e.deltaY));
      const factor = Math.exp(-dy * 0.0018);
      setZoom((z) => clampZ(z * factor));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  const positioned = useMemo(() => {
    const maxPlaces = Math.max(1, ...clusters.map((c) => c.placeCount));
    // Level 1에서는 기본값(엣지 길이 2.00)에서도 성단이 큼직하고 선명하게 보이도록 완만하게 스케일링
    const rawRatio = (edgeLengthScale * 0.45 + 0.1) * Math.pow(repulsion / centerForce, 0.12);
    const orbitScale = Math.max(0.55, Math.min(1.45, rawRatio));
    return clusters.map((cl, idx) => {
      const ang = -Math.PI / 2 + (idx / Math.max(1, clusters.length)) * Math.PI * 2;
      const rx = (clusters.length <= 4 ? 220 : 285) * orbitScale;
      const ry = (clusters.length <= 4 ? 130 : 155) * orbitScale;
      const r = (46 + (cl.placeCount / maxPlaces) * 28) * Math.max(0.85, nodeScale * 1.3);
      return {
        cl,
        x: Math.round(CX + Math.cos(ang) * rx),
        y: Math.round(CY + Math.sin(ang) * ry),
        r: Math.round(r),
        col: NEBULA_COLORS[idx % NEBULA_COLORS.length],
      };
    });
  }, [clusters, nodeScale, edgeLengthScale, repulsion, centerForce]);

  return (
    <div ref={containerRef} className="relative flex-1 overflow-hidden">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="xMidYMid meet"
        role="img"
        aria-label="Atlas Level 1 매크로 성단 지도"
        className="block h-full w-full cursor-grab select-none active:cursor-grabbing"
        onPointerDown={(e) => {
          if ((e.target as HTMLElement).closest('g.cursor-pointer')) return;
          dragRef.current = { active: true, sx: e.clientX, sy: e.clientY, ox: pan.x, oy: pan.y };
          (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (!dragRef.current.active) return;
          setPan({
            x: dragRef.current.ox + (e.clientX - dragRef.current.sx),
            y: dragRef.current.oy + (e.clientY - dragRef.current.sy),
          });
        }}
        onPointerUp={(e) => {
          if (dragRef.current.active) {
            const dist = Math.hypot(e.clientX - dragRef.current.sx, e.clientY - dragRef.current.sy);
            if (dist < 5) onBackgroundClick?.();
          }
          dragRef.current.active = false;
        }}
        onPointerCancel={() => {
          dragRef.current.active = false;
        }}
      >
        <g transform={`translate(${CX + pan.x}, ${CY + pan.y}) scale(${zoom}) translate(${-CX}, ${-CY})`}>
          {/* 중앙 '나'에서 각 성단으로 뻗는 궤도선 */}
          <g>
            {positioned.map((p) => (
              <g key={`bridge-${p.cl.key}`}>
                <line
                  x1={CX}
                  y1={CY}
                  x2={p.x}
                  y2={p.y}
                  stroke="var(--brand)"
                  strokeWidth={(1.5 + Math.min(3, p.cl.sharedCount / 8)) * edgeWidthScale}
                  strokeOpacity={0.38}
                  strokeDasharray="4 4"
                />
                {showParticles && !paused ? (
                  <circle r={Math.max(2.2, 2.8 * Math.min(1.5, edgeWidthScale))} fill="var(--brand)">
                    <animateMotion
                      dur="8.5s"
                      repeatCount="indefinite"
                      path={`M${CX},${CY} L${p.x},${p.y}`}
                    />
                  </circle>
                ) : null}
                {showEdgeLabels ? (
                  <text
                    x={(CX + p.x) / 2}
                    y={(CY + p.y) / 2 - 4}
                    textAnchor="middle"
                    fontSize={12}
                    fontWeight="500"
                    fill="var(--brand)"
                  >
                    공동 {p.cl.sharedCount}
                  </text>
                ) : null}
              </g>
            ))}
          </g>

          {/* 중앙 MY NETWORK 코어 */}
          <g transform={`translate(${CX}, ${CY})`}>
            <circle r={34 * nodeScale} fill="var(--fg)" stroke="var(--brand)" strokeWidth={3} />
            <text y={-2} textAnchor="middle" fontSize={12} fontWeight="800" fill="var(--bg)">
              나
            </text>
            <text y={12} textAnchor="middle" fontSize={8.5} fontWeight="700" fill="var(--brand)">
              MY HUB
            </text>
          </g>

          {/* 각 매크로 성단 행성 (방사형 글로우/확대 효과 제거 — 깔끔한 평면 원형) */}
          {positioned.map((p) => (
            <g
              key={p.cl.key}
              transform={`translate(${p.x}, ${p.y})`}
              className="cursor-pointer"
              onClick={() => onDrill(p.cl)}
            >
              <circle
                r={p.r}
                fill="var(--surface)"
                stroke={isLight ? p.col.strokeLight : p.col.strokeDark}
                strokeWidth={2.4}
              />
              <text y={-12} textAnchor="middle" fontSize={16} fontWeight="600" fill="var(--fg)">
                {p.cl.label}
              </text>
              <text y={8} textAnchor="middle" fontSize={13} fontWeight="500" fill="var(--brand)">
                맛집 {p.cl.placeCount} · 공동 {p.cl.sharedCount}
              </text>
              <text y={25} textAnchor="middle" fontSize={12} fontWeight="400" fill="var(--fg-muted)">
                지인 {p.cl.friendCount}명 참여
              </text>
              {showLabels && p.cl.topPlaceNames.length > 0 ? (
                <text y={p.r + 19} textAnchor="middle" fontSize={12} fontWeight="400" fill="var(--fg-muted)">
                  대표: {p.cl.topPlaceNames.slice(0, 2).join(' · ')}
                </text>
              ) : null}
            </g>
          ))}
        </g>
      </svg>

      {settingsOpen ? (
        <AtlasSettingsPopover
          cfg={cfg}
          paused={paused}
          onChangeCfg={onChangeCfg}
          onTogglePause={onTogglePause}
          onReset={() => {
            onResetCfg();
            setZoom(1);
            setPan({ x: 0, y: 0 });
          }}
          onClose={onCloseSettings}
        />
      ) : null}

      {/* Level 1 우하단 뷰포트 컨트롤 바 (전체 보기 삭제됨) */}
      <GraphViewportBar
        scopeLabel="성단 지도"
        zoom={zoom}
        onZoomOut={() => setZoom((z) => clampZ(z - 0.2))}
        onZoomIn={() => setZoom((z) => clampZ(z + 0.2))}
        settingsOpen={settingsOpen}
        onToggleSettings={onToggleSettings}
        className="pointer-events-auto absolute bottom-3 end-3 z-20"
      />
    </div>
  );
}
