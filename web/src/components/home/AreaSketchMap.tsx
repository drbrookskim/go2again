'use client';
// 상권별 고정밀 OpenStreetMap(ODbL) 벡터 데이터 기반 하이브리드 Canvas(배경·지형·도로·건물) + SVG(라벨·핀) 2D/3D 지도.
// - 고해상도(DPR) Canvas로 수천 개 전체 건물·도로·교량·지하차도·연결램프·철도·하천·공원을 60fps로 정확하게 렌더링한다.
// - 상단 SVG 오버레이로 클릭·키보드 접근 가능한 핀(친구 재방문 / 내 기록), 지하철역, 랜드마크, 도로명 라벨을 정밀 정렬해 표시한다.
// - 별점 대신 친구 재방문 핀을 표시한다(D-09 준수).
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AREA_LABELS } from '@/domain/constants';
import { OSM_MAPS, type OsmBuildingKind, type OsmLine, type OsmPoint } from '@/data/osm-maps';
import { getPlaceCoords, projectFromBbox } from '@/data/place-coords';
import type { AreaFriendPlaceItem, MvpArea } from '@/types/api';

export type MyMapPin = {
  placeId: string;
  name: string;
  area: string;
  category: string;
  lat: number;
  lng: number;
  kind?: 'actual' | 'planned';
  verified: boolean;
  visitCount?: number;
  plannedOrigin?: 'picked' | 'saved';
};

// 위경도 미등록 장소(예: 수동 직접입력 데이터)용 예비 슬롯
const PIN_SLOTS: Array<{ x: number; y: number }> = [
  { x: 472, y: 286 },
  { x: 548, y: 252 },
  { x: 562, y: 368 },
  { x: 416, y: 244 },
  { x: 432, y: 356 },
  { x: 598, y: 294 },
  { x: 386, y: 304 },
  { x: 504, y: 338 },
  { x: 576, y: 326 },
  { x: 486, y: 214 },
];

const MAP_W = 980;
const MAP_H = 600;
const MAP_CX = MAP_W / 2;
const MAP_CY = MAP_H / 2;
const MIN_ZOOM = 1;
const MAX_ZOOM = 5.5;
// 3D 아이소메트릭 변환 계수 (기울어진 사변형 4개 모서리 안쪽에 항상 실제 OSM 지도만 꽉 차도록 설정)
const ISO_A = 1.06;
const ISO_B = -0.032;
const ISO_C = 0.065;
const ISO_D = 0.88;
const ISO_BASE_ZOOM = 1.24;

function clamp(v: number, min: number, max: number) {
  return Math.min(max, Math.max(min, v));
}

function toView(x: number, y: number, is3D: boolean): OsmPoint {
  if (!is3D) return [x, y];
  const dx = x - MAP_CX;
  const dy = y - MAP_CY;
  const rx = dx * ISO_A + dy * ISO_C;
  const ry = dx * ISO_B + dy * ISO_D;
  return [Number((MAP_CX + rx).toFixed(1)), Number((MAP_CY + ry).toFixed(1))];
}

function applyIsoGround(ctx: CanvasRenderingContext2D) {
  const e = MAP_CX - ISO_A * MAP_CX - ISO_C * MAP_CY;
  const f = MAP_CY - ISO_B * MAP_CX - ISO_D * MAP_CY;
  ctx.transform(ISO_A, ISO_B, ISO_C, ISO_D, e, f);
}

const ISO_SVG_MATRIX = `matrix(${ISO_A} ${ISO_B} ${ISO_C} ${ISO_D} ${(MAP_CX - ISO_A * MAP_CX - ISO_C * MAP_CY).toFixed(2)} ${(MAP_CY - ISO_B * MAP_CX - ISO_D * MAP_CY).toFixed(2)})`;

function signedPolyArea(pts: OsmPoint[]) {
  let sum = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x1, y1] = pts[i];
    const [x2, y2] = pts[(i + 1) % pts.length];
    sum += x1 * y2 - x2 * y1;
  }
  return sum / 2;
}

type MapPalette = {
  bg: string;
  park: string;
  water: string;
  roadMain: string;
  roadSub: string;
  roadCasing: string;
  roadSubCasing: string;
  roadSec: string;
  roadSecCasing: string;
  roadCenter: string;
  roadCenterSub: string;
  roadPed: string;
  roadElevated: string;
  roadElevatedEdge: string;
  roadPillar: string;
  roadUnderpass: string;
  block: string;
  blockStroke: string;
  bldgRoof: string;
  bldgFront: string;
  bldgSide: string;
  bldgStroke: string;
  bldgApt: string;
  bldgAptLine: string;
  bldgAptLabel: string;
  bldgSch: string;
  bldgHos: string;
  bldgPub: string;
  rail: string;
  railSub: string;
};

function readPalette(): MapPalette {
  const s = getComputedStyle(document.documentElement);
  const v = (name: string, fallback: string) => s.getPropertyValue(name).trim() || fallback;
  return {
    bg: v('--map-bg', '#f3f1ec'),
    park: v('--map-park', '#d7ead0'),
    water: v('--map-water', '#a9d2f5'),
    roadMain: v('--map-road-main', '#efe7d0'),
    roadSub: v('--map-road-sub', '#ffffff'),
    roadCasing: v('--map-road-casing', '#d9d0b8'),
    roadSubCasing: v('--map-road-sub-casing', '#dcd8ce'),
    roadSec: v('--map-road-sec', '#f9f5e9'),
    roadSecCasing: v('--map-road-sec-casing', '#e1dac8'),
    roadCenter: v('--map-road-center', '#d8ccb0'),
    roadCenterSub: v('--map-road-center-sub', '#c9c3b6'),
    roadPed: v('--map-road-ped', '#f7f4ee'),
    roadElevated: v('--map-road-elevated', '#ece3ca'),
    roadElevatedEdge: v('--map-road-elevated-edge', '#cfc5ad'),
    roadPillar: v('--map-road-pillar', '#c8c0ac'),
    roadUnderpass: v('--map-road-underpass', '#dfd9cc'),
    block: v('--map-block', '#e6dfd2'),
    blockStroke: v('--map-block-stroke', 'rgba(110,96,78,0.22)'),
    bldgRoof: v('--map-bldg-roof', '#fdfcfa'),
    bldgFront: v('--map-bldg-front', '#d5cdbf'),
    bldgSide: v('--map-bldg-side', '#eae4d9'),
    bldgStroke: v('--map-bldg-stroke', 'rgba(110,96,78,0.22)'),
    bldgApt: v('--map-bldg-apt', '#f8f6f2'),
    bldgAptLine: v('--map-bldg-apt-line', 'rgba(138,130,116,0.28)'),
    bldgAptLabel: v('--map-bldg-apt-label', 'rgba(120,112,96,0.45)'),
    bldgSch: v('--map-bldg-sch', '#dfe9f5'),
    bldgHos: v('--map-bldg-hos', '#f5e2e0'),
    bldgPub: v('--map-bldg-pub', '#e9e4f2'),
    rail: v('--map-rail', '#7d96b8'),
    railSub: v('--map-rail-sub', '#a0b1c8'),
  };
}

function toSketchPalette(base: MapPalette): { pal: MapPalette; ink: string; inkSoft: string; paper: string } {
  const isLight = typeof document !== 'undefined' && document.documentElement.getAttribute('data-theme') === 'light';
  const paper = isLight ? '#fcfbf8' : '#15161a';
  const ink = isLight ? '#3a3833' : '#d6d1c6';
  const inkSoft = isLight ? '#736f67' : '#8e8980';
  const inkLine = isLight ? 'rgba(58,56,51,0.28)' : 'rgba(214,209,198,0.26)';
  const inkLabel = isLight ? 'rgba(58,56,51,0.52)' : 'rgba(214,209,198,0.48)';
  const bldgFill = isLight ? '#ecebe8' : '#24272f';
  const roadFill = isLight ? '#d8d6d0' : '#353944';
  const roadSubFill = isLight ? '#e0ded9' : '#2d313b';
  return {
    ink,
    inkSoft,
    paper,
    pal: {
      ...base,
      bg: paper,
      park: isLight ? '#f4f4f1' : '#1b1d22',
      water: isLight ? '#f0f1f2' : '#191c22',
      roadMain: roadFill,
      roadSub: roadSubFill,
      roadCasing: isLight ? '#6f6c65' : '#6c6a64',
      roadSubCasing: isLight ? '#8f8b83' : '#52524f',
      roadSec: roadFill,
      roadSecCasing: isLight ? '#7b7870' : '#5f5e59',
      roadCenter: isLight ? '#5a5751' : '#969288',
      roadCenterSub: isLight ? '#85817a' : '#6c6a64',
      roadPed: roadSubFill,
      roadElevated: roadFill,
      roadElevatedEdge: isLight ? '#6f6c65' : '#6c6a64',
      roadPillar: inkSoft,
      roadUnderpass: isLight ? '#cfcdc7' : '#1d1f25',
      block: bldgFill,
      blockStroke: isLight ? '#8a867e' : '#5f6168',
      bldgRoof: bldgFill,
      bldgFront: isLight ? '#dad8d2' : '#2e323c',
      bldgSide: isLight ? '#e5e3de' : '#282b34',
      bldgStroke: isLight ? '#8a867e' : '#5f6168',
      bldgApt: bldgFill,
      bldgAptLine: inkLine,
      bldgAptLabel: inkLabel,
      bldgSch: bldgFill,
      bldgHos: bldgFill,
      bldgPub: bldgFill,
      rail: ink,
      railSub: inkSoft,
    },
  };
}

function createWaterWavePattern(ctx: CanvasRenderingContext2D, ink: string, bg: string): CanvasPattern | null {
  const tile = document.createElement('canvas');
  tile.width = 36;
  tile.height = 18;
  const g = tile.getContext('2d');
  if (!g) return null;
  g.fillStyle = bg;
  g.fillRect(0, 0, 36, 18);
  g.strokeStyle = ink;
  g.lineWidth = 0.85;
  g.globalAlpha = 0.35;
  for (const [oy, ox] of [[5, 0], [14, 18]]) {
    g.beginPath();
    g.moveTo(ox - 6, oy);
    g.quadraticCurveTo(ox, oy - 3, ox + 6, oy);
    g.quadraticCurveTo(ox + 12, oy + 3, ox + 18, oy);
    g.stroke();
  }
  return ctx.createPattern(tile, 'repeat');
}

function createHatchPattern(ctx: CanvasRenderingContext2D, ink: string, paper: string): CanvasPattern | null {
  const tile = document.createElement('canvas');
  tile.width = 16;
  tile.height = 16;
  const g = tile.getContext('2d');
  if (!g) return null;
  g.fillStyle = paper;
  g.fillRect(0, 0, 16, 16);
  g.strokeStyle = ink;
  g.lineWidth = 0.7;
  g.globalAlpha = 0.22;
  g.beginPath();
  g.moveTo(-4, 16);
  g.lineTo(16, -4);
  g.moveTo(4, 24);
  g.lineTo(24, 4);
  g.stroke();
  return ctx.createPattern(tile, 'repeat');
}

function createWindowGridPattern(ctx: CanvasRenderingContext2D, ink: string, paper: string): CanvasPattern | null {
  const tile = document.createElement('canvas');
  tile.width = 12;
  tile.height = 12;
  const g = tile.getContext('2d');
  if (!g) return null;
  g.fillStyle = paper;
  g.fillRect(0, 0, 12, 12);
  g.strokeStyle = ink;
  g.lineWidth = 0.65;
  g.globalAlpha = 0.28;
  g.strokeRect(2.5, 2.5, 7, 7);
  return ctx.createPattern(tile, 'repeat');
}

function roofColorForKind(k: OsmBuildingKind | undefined, pal: MapPalette): string {
  if (k === 'sch') return pal.bldgSch;
  if (k === 'hos') return pal.bldgHos;
  if (k === 'apt') return pal.bldgApt;
  if (k === 'pub') return pal.bldgPub;
  return pal.bldgRoof;
}

function subwayLineColor(name: string | undefined, fallback: string): string {
  if (!name) return fallback;
  if (name.includes('수인') || name.includes('분당')) return '#e5a400';
  if (name.includes('2호선')) return '#3cb44a';
  if (name.includes('1호선') || name.includes('경부')) return '#2659b5';
  if (name.includes('3호선')) return '#eb741c';
  if (name.includes('4호선')) return '#2b9cd8';
  if (name.includes('5호선')) return '#8936e0';
  if (name.includes('경의') || name.includes('중앙')) return '#4eb89c';
  if (name.includes('공항')) return '#3681b7';
  return fallback;
}

type LabelRect = { x1: number; y1: number; x2: number; y2: number };

function rectsOverlap(a: LabelRect, b: LabelRect): boolean {
  return a.x1 < b.x2 && a.x2 > b.x1 && a.y1 < b.y2 && a.y2 > b.y1;
}

const ELEVATED_NAME_RE = /(고가|간선로|순환로|대교|다리|육교|고속)/;
const UNDERPASS_NAME_RE = /(지하차도|지하도|터널|지하상가)/;

function isElevatedRoad(r: OsmLine): boolean {
  if (r.br === 1) return true;
  if (r.tn === 1) return false;
  return (r.t ?? 3) <= 2 && Boolean(r.n && ELEVATED_NAME_RE.test(r.n));
}

function isTunnelRoad(r: OsmLine): boolean {
  if (r.tn === 1) return true;
  if (r.br === 1) return false;
  return Boolean(r.n && UNDERPASS_NAME_RE.test(r.n));
}

// 실제 OSM width/lanes(m)를 지도 선 두께(슬림 톤 유지)로 환산
function roadStrokeWidth(r: OsmLine, metersWidth: number, worldUnit = 1): number {
  const t = r.t ?? 3;
  const pxPerM = MAP_W / metersWidth;
  if (r.w && r.w > 0) {
    const raw = r.w * pxPerM * 0.58;
    if (t === 1) return clamp(raw, (r.lk ? 3.2 : 4.2) * worldUnit, (r.lk ? 4.8 : 6.2) * worldUnit);
    if (t === 2) return clamp(raw, (r.lk ? 2.4 : 3.0) * worldUnit, (r.lk ? 3.8 : 4.6) * worldUnit);
    return clamp(raw, 1.8 * worldUnit, 3.0 * worldUnit);
  }
  if (t === 1) return (r.lk ? 3.8 : 5.4) * worldUnit;
  if (t === 2) return (r.lk ? 2.8 : 3.8) * worldUnit;
  if (t === 4) return 1.5 * worldUnit;
  if (t === 5) return 1.4 * worldUnit;
  return 2.6 * worldUnit;
}

type ProjectedBuilding = {
  sortY: number;
  h: number;
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  k?: OsmBuildingKind;
  n?: string;
  base: OsmPoint[];
  roof: OsmPoint[];
  shadow: OsmPoint[];
  walls: Array<{ pts: OsmPoint[]; side: boolean }>;
};

type ElevatedGeom = {
  key: string;
  name?: string;
  t: number;
  w: number;
  labelX: number;
  labelY: number;
  labelAngle: number;
  dPts: OsmPoint[];
  pillars: Array<{ x: number; y1: number; y2: number }>;
};

function tracePoly(ctx: CanvasRenderingContext2D, pts: OsmPoint[]) {
  if (pts.length < 3) return;
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
}

function traceLine(ctx: CanvasRenderingContext2D, pts: OsmPoint[]) {
  if (pts.length < 2) return;
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
}

// 아파트 폴리곤 실제 형태(판상형·타워형·ㄱ/ㄴ/T/Y자형)에 맞춘 평면도풍 내부 분할선 + 층수/동 라벨
function drawAptFloorPlan(
  ctx: CanvasRenderingContext2D,
  b: ProjectedBuilding,
  pal: MapPalette,
  strokeUnit: number,
  screenScale: number,
  showFloorLabel: boolean,
) {
  const pts = b.base;
  const n = pts.length;
  if (n < 3) return;

  // 최장 변을 주축으로 삼아 회전 바운딩 박스(OBB) 계산
  let bestLen = 0;
  let ux = 1;
  let uy = 0;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const dx = pts[j][0] - pts[i][0];
    const dy = pts[j][1] - pts[i][1];
    const len = Math.hypot(dx, dy);
    if (len > bestLen) {
      bestLen = len;
      ux = dx / len;
      uy = dy / len;
    }
  }
  const vx = -uy;
  const vy = ux;

  let minU = Infinity;
  let maxU = -Infinity;
  let minV = Infinity;
  let maxV = -Infinity;
  for (let i = 0; i < n; i++) {
    const u = pts[i][0] * ux + pts[i][1] * uy;
    const v = pts[i][0] * vx + pts[i][1] * vy;
    if (u < minU) minU = u;
    if (u > maxU) maxU = u;
    if (v < minV) minV = v;
    if (v > maxV) maxV = v;
  }
  const lenU = maxU - minU;
  const lenV = maxV - minV;
  const screenMajor = Math.max(lenU, lenV) * screenScale;
  const screenMinor = Math.min(lenU, lenV) * screenScale;
  if (screenMajor < 16) return;

  const obbArea = Math.max(lenU * lenV, 1e-4);
  const sArea = signedPolyArea(pts);
  const areaSign = sArea >= 0 ? 1 : -1;
  const rectRatio = Math.abs(sArea) / obbArea;

  ctx.save();
  ctx.beginPath();
  tracePoly(ctx, pts);
  ctx.clip();

  ctx.beginPath();
  if (rectRatio < 0.8 && n >= 6) {
    // ㄱ/ㄴ/T/Y/계단형 아파트: 오목(내각 > 180°) 꼭짓점에서 인접 변 방향으로 내부 분할선을 연장
    const ext = Math.max(lenU, lenV) * 1.15;
    let added = 0;
    for (let i = 0; i < n; i++) {
      const prev = pts[(i - 1 + n) % n];
      const curr = pts[i];
      const next = pts[(i + 1) % n];
      const e1x = curr[0] - prev[0];
      const e1y = curr[1] - prev[1];
      const e2x = next[0] - curr[0];
      const e2y = next[1] - curr[1];
      const l1 = Math.hypot(e1x, e1y);
      const l2 = Math.hypot(e2x, e2y);
      if (l1 < 0.4 || l2 < 0.4) continue;
      const cross = (e1x * e2y - e1y * e2x) * areaSign;
      // 화면 y축 아래 방향 기준 오목 모서리 판별
      if (cross < -0.02 * l1 * l2) {
        const dir = l1 >= l2 ? [e1x / l1, e1y / l1] : [e2x / l2, e2y / l2];
        ctx.moveTo(curr[0], curr[1]);
        ctx.lineTo(curr[0] + dir[0] * ext, curr[1] + dir[1] * ext);
        added++;
        if (added >= 4) break;
      }
    }
    if (added === 0) {
      const cu = (minU + maxU) / 2;
      ctx.moveTo(cu * ux + minV * vx, cu * uy + minV * vy);
      ctx.lineTo(cu * ux + maxV * vx, cu * uy + maxV * vy);
    }
  } else {
    // 판상형·타워형 아파트: 장축 비율에 맞춰 세대(라인) 분할선 배치
    const aspect = lenU / Math.max(lenV, 1e-4);
    const cuts = aspect >= 3.0 ? 3 : aspect >= 1.9 ? 2 : 1;
    for (let k = 1; k <= cuts; k++) {
      const u = minU + (lenU * k) / (cuts + 1);
      ctx.moveTo(u * ux + minV * vx, u * uy + minV * vy);
      ctx.lineTo(u * ux + maxV * vx, u * uy + maxV * vy);
    }
  }

  ctx.strokeStyle = pal.bldgAptLine;
  ctx.lineWidth = 0.35 * strokeUnit;
  ctx.stroke();

  if (showFloorLabel && screenMajor >= 34 && screenMinor >= 14) {
    const cu = (minU + maxU) / 2;
    const cv = (minV + maxV) / 2;
    const cx = cu * ux + cv * vx;
    const cy = cu * uy + cv * vy;
    let angle = Math.atan2(uy, ux);
    if (angle > Math.PI / 2) angle -= Math.PI;
    if (angle < -Math.PI / 2) angle += Math.PI;

    const floors = Math.max(1, Math.round(b.h / 3));
    const label = b.n && screenMajor >= 56 && b.n.length <= 10 ? b.n : `${floors}F`;
    const fontSize = clamp(Math.min(lenV * 0.34, 4.2 * strokeUnit), 2.1 * strokeUnit, 4.4 * strokeUnit);

    ctx.translate(cx, cy);
    ctx.rotate(angle);
    ctx.font = `400 ${fontSize}px -apple-system, BlinkMacSystemFont, "Apple SD Gothic Neo", sans-serif`;
    ctx.fillStyle = pal.bldgAptLabel;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 0, 0);
  }

  ctx.restore();
}

function strokeLinesBatch(
  ctx: CanvasRenderingContext2D,
  lines: OsmLine[],
  color: string,
  width: number,
  dash?: number[],
  cap: CanvasLineCap = 'round',
) {
  if (lines.length === 0) return;
  ctx.save();
  ctx.beginPath();
  for (let i = 0; i < lines.length; i++) traceLine(ctx, lines[i].p);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = cap;
  ctx.lineJoin = 'round';
  if (dash) ctx.setLineDash(dash);
  ctx.stroke();
  ctx.restore();
}

function strokeLinesVariable(
  ctx: CanvasRenderingContext2D,
  lines: Array<{ p: OsmPoint[]; w: number }>,
  color: string,
  extraWidth = 0,
  dash?: number[],
  cap: CanvasLineCap = 'round',
) {
  if (lines.length === 0) return;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineCap = cap;
  ctx.lineJoin = 'round';
  if (dash) ctx.setLineDash(dash);
  for (let i = 0; i < lines.length; i++) {
    ctx.beginPath();
    traceLine(ctx, lines[i].p);
    ctx.lineWidth = lines[i].w + extraWidth;
    ctx.stroke();
  }
  ctx.restore();
}

export function AreaSketchMap({
  area,
  items,
  myPins = [],
  activePlaceId,
  onSelect,
  overlay,
}: {
  area: MvpArea;
  items: AreaFriendPlaceItem[];
  myPins?: MyMapPin[];
  activePlaceId: string | null;
  onSelect: (placeId: string) => void;
  overlay?: ReactNode;
}) {
  const osm = OSM_MAPS[area];
  const defaultZoom = osm.coreZoom ?? 1;
  const worldUnit = 1 / defaultZoom;
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [canvasSize, setCanvasSize] = useState({ w: MAP_W, h: MAP_H });
  const [themeKey, setThemeKey] = useState(0);
  const [zoom, setZoom] = useState(defaultZoom);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [is3D, setIs3D] = useState(false);
  const [sketchMode, setSketchMode] = useState(true);
  const [viewToast, setViewToast] = useState<string | null>(null);
  const viewToastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [isMobile, setIsMobile] = useState(false);
  const [panelOpen, setPanelOpen] = useState(true);
  const [expandedMap, setExpandedMap] = useState(false);
  const dragRef = useRef<{ startX: number; startY: number; baseX: number; baseY: number; moved: boolean } | null>(null);
  const touchPointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const multiTouchRef = useRef<{
    startMidY: number;
    startDist: number;
    startZoom: number;
    startIs3D: boolean;
    switched3D: boolean;
  } | null>(null);
  const suppressPinClickRef = useRef(false);
  const [dragging, setDragging] = useState(false);

  // 테마 변경(data-theme 속성) 감지해 Canvas 즉시 재렌더
  useEffect(() => {
    if (typeof MutationObserver === 'undefined') return;
    const mo = new MutationObserver(() => setThemeKey((k) => k + 1));
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => mo.disconnect();
  }, []);

  // 컨테이너 리사이즈 감지해 고해상도 DPR Canvas 크기 동기화
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const update = () => {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) setCanvasSize({ w: r.width, h: r.height });
    };
    update();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [expandedMap]);

  // 실제 지도 bbox 폭(m) 기반 축척 및 도로/하천 폭 계산
  const metersWidth = useMemo(() => {
    const dLng = osm.bbox.east - osm.bbox.west;
    const midLat = (osm.bbox.north + osm.bbox.south) / 2;
    return dLng * 111320 * Math.cos((midLat * Math.PI) / 180);
  }, [osm.bbox]);

  // 최대 확대 시 축척 막대가 50m(약 100px, ~2.05px/m)까지 내려가도록 실제 지도 폭 기준으로 maxZoom 계산
  const baseCanvasScale = Math.max(canvasSize.w / MAP_W, canvasSize.h / MAP_H);
  const zoomToMetersFactor = (is3D ? ISO_A * ISO_BASE_ZOOM : 1) * baseCanvasScale;
  const min50mZoom = (2.05 * metersWidth) / (MAP_W * zoomToMetersFactor);
  const maxZoom = Math.max(MAX_ZOOM, Number((defaultZoom * 4).toFixed(2)), Number(min50mZoom.toFixed(2)));

  const visible = items;
  const resolveRawSlot = (placeId: string, idx: number): { x: number; y: number; exact: boolean } => {
    const coord = getPlaceCoords(placeId);
    if (coord) {
      const [px, py] = projectFromBbox(coord.lat, coord.lng, osm.bbox, MAP_W, MAP_H);
      if (px >= 10 && px <= MAP_W - 10 && py >= 10 && py <= MAP_H - 10) {
        return { x: px, y: py, exact: true };
      }
    }
    return { ...PIN_SLOTS[idx % PIN_SLOTS.length], exact: false };
  };

  const slotted = visible.map((item, idx) => ({ item, slot: resolveRawSlot(item.place.placeId, idx) }));
  const friendPlaceIds = useMemo(() => new Set(items.map((i) => i.place.placeId)), [items]);

  // 친구 재방문 핀과 중복되지 않는 내 기록(수동입력 포함) 핀
  const myOnlyPins = useMemo(() => {
    const filtered = myPins.filter((p) => !friendPlaceIds.has(p.placeId));
    return filtered.map((pin, idx) => {
      if (pin.lat !== 0 && pin.lng !== 0) {
        const [px, py] = projectFromBbox(pin.lat, pin.lng, osm.bbox, MAP_W, MAP_H);
        if (px >= 10 && px <= MAP_W - 10 && py >= 10 && py <= MAP_H - 10) {
          return { pin, x: px, y: py };
        }
      }
      const seeded = getPlaceCoords(pin.placeId);
      if (seeded) {
        const [px, py] = projectFromBbox(seeded.lat, seeded.lng, osm.bbox, MAP_W, MAP_H);
        if (px >= 10 && px <= MAP_W - 10 && py >= 10 && py <= MAP_H - 10) {
          return { pin, x: px, y: py };
        }
      }
      const fallback = PIN_SLOTS[(visible.length + idx) % PIN_SLOTS.length];
      return { pin, x: fallback.x, y: fallback.y };
    });
  }, [myPins, friendPlaceIds, osm.bbox, visible.length]);

  const ordered = [...slotted].sort((a, b) =>
    a.item.place.placeId === activePlaceId ? 1 : b.item.place.placeId === activePlaceId ? -1 : 0,
  );

  const routePoints = slotted.map((s) => s.slot);
  const routePath =
    routePoints.length >= 2
      ? routePoints.map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${pt.x},${pt.y}`).join(' ')
      : null;

  useEffect(() => {
    setZoom(osm.coreZoom ?? 1);
    setPan({ x: 0, y: 0 });
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      setPanelOpen(!window.matchMedia('(max-width: 767px)').matches);
    }
  }, [area, osm.coreZoom]);

  useEffect(() => {
    if (!expandedMap) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setExpandedMap(false);
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [expandedMap]);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(max-width: 767px)');
    const onChange = () => {
      setIsMobile(mq.matches);
      setPanelOpen(!mq.matches);
    };
    onChange();
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // 도로 위계·유형·폭 사전 분류
  const roadGroups = useMemo(() => {
    const elevated: Array<{ r: OsmLine; w: number }> = [];
    const tunnelPri: Array<{ p: OsmPoint[]; w: number }> = [];
    const tunnelSec: Array<{ p: OsmPoint[]; w: number }> = [];
    const tunnelSub: Array<{ p: OsmPoint[]; w: number }> = [];
    const service: OsmLine[] = [];
    const pedestrian: OsmLine[] = [];
    const sub: OsmLine[] = [];
    const secondary: Array<{ p: OsmPoint[]; w: number }> = [];
    const primary: Array<{ p: OsmPoint[]; w: number }> = [];

    for (const r of osm.roads) {
      const t = r.t ?? 3;
      const w = roadStrokeWidth(r, metersWidth, worldUnit);
      if (isElevatedRoad(r)) {
        elevated.push({ r, w });
      } else if (isTunnelRoad(r)) {
        if (t === 1) tunnelPri.push({ p: r.p, w });
        else if (t === 2) tunnelSec.push({ p: r.p, w });
        else tunnelSub.push({ p: r.p, w });
      } else if (t === 1) {
        primary.push({ p: r.p, w });
      } else if (t === 2) {
        secondary.push({ p: r.p, w });
      } else if (t === 4) {
        pedestrian.push(r);
      } else if (t === 5) {
        service.push(r);
      } else {
        sub.push(r);
      }
    }
    return { elevated, tunnelPri, tunnelSec, tunnelSub, service, pedestrian, sub, secondary, primary };
  }, [osm, metersWidth, worldUnit]);

  // 고가도로·교량 2D/3D 형상 (그림자 없음, 슬림 상판 + 교각 + 도로명 라벨)
  const elevatedGeoms = useMemo<ElevatedGeom[]>(() => {
    const liftY = is3D ? 10 * worldUnit : 0;
    const out: ElevatedGeom[] = [];
    for (let i = 0; i < roadGroups.elevated.length; i++) {
      const { r, w } = roadGroups.elevated[i];
      const gPts = r.p.map(([x, y]) => toView(x, y, is3D));
      if (gPts.length < 2) continue;
      const dPts: OsmPoint[] = gPts.map(([gx, gy]) => [gx, Number((gy - liftY).toFixed(1))]);
      const pillars: Array<{ x: number; y1: number; y2: number }> = [];
      if (is3D) {
        let acc = 0;
        const spacing = 36 * worldUnit;
        for (let k = 1; k < gPts.length; k++) {
          const [x0, y0] = gPts[k - 1];
          const [x1, y1] = gPts[k];
          const segLen = Math.hypot(x1 - x0, y1 - y0);
          if (segLen < 1 * worldUnit) continue;
          let dist = spacing - acc;
          while (dist < segLen - 4 * worldUnit) {
            const t = dist / segLen;
            const px = Number((x0 + (x1 - x0) * t).toFixed(1));
            const py = Number((y0 + (y1 - y0) * t).toFixed(1));
            pillars.push({ x: px, y1: py, y2: Number((py - liftY + 1.5 * worldUnit).toFixed(1)) });
            dist += spacing;
          }
          acc = (acc + segLen) % spacing;
        }
      }
      const midIdx = Math.floor(dPts.length / 2);
      const pPrev = dPts[Math.max(0, midIdx - 1)];
      const pNext = dPts[Math.min(dPts.length - 1, midIdx)];
      let angle = (Math.atan2(pNext[1] - pPrev[1], pNext[0] - pPrev[0]) * 180) / Math.PI;
      if (angle > 90) angle -= 180;
      if (angle < -90) angle += 180;
      out.push({
        key: `el-${i}`,
        name: r.n,
        t: r.t ?? 2,
        w,
        labelX: dPts[midIdx][0],
        labelY: dPts[midIdx][1],
        labelAngle: Number(angle.toFixed(1)),
        dPts,
        pillars,
      });
    }
    return out;
  }, [roadGroups.elevated, is3D, worldUnit]);

  // 중복 제거된 고가도로명 라벨
  const elevatedLabels = useMemo(() => {
    const seen = new Set<string>();
    const out: ElevatedGeom[] = [];
    for (const el of elevatedGeoms) {
      if (!el.name || seen.has(el.name)) continue;
      if (out.some((prev) => Math.hypot(prev.labelX - el.labelX, prev.labelY - el.labelY) < 62 * worldUnit)) continue;
      seen.add(el.name);
      out.push(el);
      if (out.length >= 12) break;
    }
    return out;
  }, [elevatedGeoms, worldUnit]);

  const showViewModeToast = (next3D: boolean) => {
    setViewToast(next3D ? '3D 입체 지도' : '2D 평면 지도');
    if (viewToastTimerRef.current) clearTimeout(viewToastTimerRef.current);
    viewToastTimerRef.current = setTimeout(() => setViewToast(null), 1400);
  };

  useEffect(() => {
    return () => {
      if (viewToastTimerRef.current) clearTimeout(viewToastTimerRef.current);
    };
  }, []);

  // 전체 건물 2D/3D 정투영 + back-to-front 정렬 + 뷰포트 컬링용 AABB 캐시
  const projectedBuildings = useMemo<ProjectedBuilding[]>(() => {
    const out: ProjectedBuilding[] = [];
    for (let i = 0; i < osm.buildings.length; i++) {
      const b = osm.buildings[i];
      const base = b.p.map(([x, y]) => toView(x, y, is3D));
      let sortY = -Infinity;
      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      for (let k = 0; k < base.length; k++) {
        const [bx, by] = base[k];
        if (by > sortY) sortY = by;
        if (bx < minX) minX = bx;
        if (bx > maxX) maxX = bx;
        if (by < minY) minY = by;
        if (by > maxY) maxY = by;
      }
      if (!is3D) {
        out.push({ sortY, h: b.h, minX, minY, maxX, maxY, k: b.k, n: b.n, base, roof: base, shadow: [], walls: [] });
        continue;
      }
      const bh = Math.max(4, Math.min(54, Math.round(b.h * 0.65))) * worldUnit;
      const roof: OsmPoint[] = base.map(([bx, by]) => [bx, by - bh]);
      const shX = bh * 0.16;
      const shY = bh * 0.1;
      const shadow: OsmPoint[] = base.map(([bx, by]) => [bx + shX, by + shY]);
      const areaSign = signedPolyArea(base) >= 0 ? 1 : -1;
      const walls: Array<{ pts: OsmPoint[]; side: boolean }> = [];
      for (let k = 0; k < base.length; k++) {
        const j = (k + 1) % base.length;
        const dx = base[j][0] - base[k][0];
        const dy = base[j][1] - base[k][1];
        const nx = areaSign * dy;
        const ny = areaSign * -dx;
        if (ny <= 0.1 * worldUnit) continue;
        walls.push({ pts: [base[k], base[j], roof[j], roof[k]], side: nx < 0 });
      }
      out.push({
        sortY,
        h: b.h,
        minX: minX - 2 * worldUnit,
        minY: minY - bh - 2 * worldUnit,
        maxX: maxX + shX + 2 * worldUnit,
        maxY: maxY + shY + 2 * worldUnit,
        k: b.k,
        n: b.n,
        base,
        roof,
        shadow,
        walls,
      });
    }
    if (is3D) out.sort((a, b) => a.sortY - b.sortY);
    return out;
  }, [osm, is3D, worldUnit]);

  const effZoom = zoom * (is3D ? ISO_BASE_ZOOM : 1);
  const vw = MAP_W / effZoom;
  const vh = MAP_H / effZoom;
  // 실제 OSM 지도가 그려진 안전 경계(4개 모서리 안쪽)로 이동 범위를 제한해 빈 여백이 전혀 보이지 않게 한다
  const safeHalfW = is3D ? 498 : MAP_W / 2;
  const safeHalfH = is3D ? 248 : MAP_H / 2;
  const maxPanX = Math.max(0, safeHalfW - vw / 2);
  const maxPanY = Math.max(0, safeHalfH - vh / 2);
  const clampedPanX = clamp(pan.x, -maxPanX, maxPanX);
  const clampedPanY = clamp(pan.y, -maxPanY, maxPanY);
  const vx = (MAP_W - vw) / 2 - clampedPanX;
  const vy = (MAP_H - vh) / 2 - clampedPanY;

  // React의 onWheel은 passive 리스너라 e.preventDefault()가 무시되므로,
  // 네이티브 { passive: false } 리스너를 등록해 지도 위 휠 스크롤 시 페이지 스크롤을 완전히 차단한다.
  const wheelStateRef = useRef({ zoom, is3D, vx, vy, vw, vh, safeHalfW, safeHalfH, maxZoom });
  wheelStateRef.current = { zoom, is3D, vx, vy, vw, vh, safeHalfW, safeHalfH, maxZoom };

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const onNativeWheel = (e: WheelEvent) => {
      e.preventDefault();
      e.stopPropagation();
      const st = wheelStateRef.current;
      if (Math.abs(e.deltaY) < 1) return;
      const factor = Math.exp(-clamp(e.deltaY, -120, 120) * 0.0024);
      const nextZ = clamp(Number((st.zoom * factor).toFixed(2)), MIN_ZOOM, st.maxZoom);
      if (nextZ === 1) {
        setZoom(1);
        setPan({ x: 0, y: 0 });
        return;
      }
      const rect = svg.getBoundingClientRect();
      const scale = Math.max(rect.width / st.vw, rect.height / st.vh);
      const offX = (rect.width - st.vw * scale) / 2;
      const offY = (rect.height - st.vh * scale) / 2;
      const anchorX = st.vx + (e.clientX - rect.left - offX) / scale;
      const anchorY = st.vy + (e.clientY - rect.top - offY) / scale;
      const nextEff = nextZ * (st.is3D ? ISO_BASE_ZOOM : 1);
      const nextVw = MAP_W / nextEff;
      const nextVh = MAP_H / nextEff;
      const nextScale = Math.max(rect.width / nextVw, rect.height / nextVh);
      const nextOffX = (rect.width - nextVw * nextScale) / 2;
      const nextOffY = (rect.height - nextVh * nextScale) / 2;
      const nextVx = anchorX - (e.clientX - rect.left - nextOffX) / nextScale;
      const nextVy = anchorY - (e.clientY - rect.top - nextOffY) / nextScale;
      setZoom(nextZ);
      const nextMaxX = Math.max(0, st.safeHalfW - nextVw / 2);
      const nextMaxY = Math.max(0, st.safeHalfH - nextVh / 2);
      setPan({
        x: clamp((MAP_W - nextVw) / 2 - nextVx, -nextMaxX, nextMaxX),
        y: clamp((MAP_H - nextVh) / 2 - nextVy, -nextMaxY, nextMaxY),
      });
    };
    svg.addEventListener('wheel', onNativeWheel, { passive: false });
    return () => svg.removeEventListener('wheel', onNativeWheel);
  }, []);

  // 고해상도 Canvas 렌더링 (SVG viewBox preserveAspectRatio="xMidYMid slice"와 픽셀 단위 정확히 일치)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext?.('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cw = canvasSize.w;
    const ch = canvasSize.h;
    const targetW = Math.round(cw * dpr);
    const targetH = Math.round(ch * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    const basePal = readPalette();
    const sketchPack = sketchMode ? toSketchPalette(basePal) : null;
    const pal = sketchPack ? sketchPack.pal : basePal;
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = pal.bg;
    ctx.fillRect(0, 0, cw, ch);

    // SVG xMidYMid slice와 동일한 변환 행렬 적용
    const scale = Math.max(cw / vw, ch / vh);
    const offX = (cw - vw * scale) / 2;
    const offY = (ch - vh * scale) / 2;
    ctx.translate(offX - vx * scale, offY - vy * scale);
    ctx.scale(scale, scale);

    // 현재 화면에 보이는 월드 좌표 박스(여유 패딩 포함) — 50m 확대 시 비가시 객체 고속 컬링
    const viewPad = 14 / scale;
    const cullMinX = vx - offX / scale - viewPad;
    const cullMinY = vy - offY / scale - viewPad;
    const cullMaxX = vx + (cw - offX) / scale + viewPad;
    const cullMaxY = vy + (ch - offY) / scale + viewPad;
    // 확대 배율에 따라 외곽선을 헤어라인처럼 날카롭게 유지 (50m 확대 시 선이 두꺼워지지 않도록 보정)
    const crisp = clamp(1 / Math.sqrt(Math.max(1, zoom / defaultZoom)), 0.14, 1);
    const strokeUnit = worldUnit * crisp;
    const pxPerMeterNow = (MAP_W / metersWidth) * (is3D ? ISO_A : 1) * scale;
    const isDetailView = pxPerMeterNow >= 0.35;
    const isVeryWideView = pxPerMeterNow < 0.08;

    // 펜화 스케치 모드 패턴(타일 캐시, 줌에 따라 스케일 보정)
    const patScale = strokeUnit * 0.42;
    const makePatternWithScale = (p: CanvasPattern | null) => {
      if (p && typeof DOMMatrix !== 'undefined' && typeof p.setTransform === 'function') {
        p.setTransform(new DOMMatrix().scale(patScale, patScale));
      }
      return p;
    };
    const waterPat = sketchPack && !isVeryWideView ? makePatternWithScale(createWaterWavePattern(ctx, sketchPack.ink, pal.water)) : null;
    const hatchPat = sketchPack && !isVeryWideView ? makePatternWithScale(createHatchPattern(ctx, sketchPack.ink, pal.bldgApt)) : null;
    const winPat = sketchPack && !isVeryWideView ? makePatternWithScale(createWindowGridPattern(ctx, sketchPack.ink, pal.bldgApt)) : null;

    // 1) 실제 OSM 지형·수계·철도·도로 레이어 (스케치 빈 여백 없이 전체 뷰포트 100% 실제 지도로 채움)
    ctx.save();
    if (is3D) applyIsoGround(ctx);

    // 공원·녹지
    if (osm.parks.length > 0) {
      ctx.beginPath();
      for (const pk of osm.parks) tracePoly(ctx, pk.p);
      ctx.fillStyle = pal.park;
      ctx.fill();
      ctx.strokeStyle = sketchPack ? sketchPack.inkSoft : pal.blockStroke;
      ctx.lineWidth = (sketchPack ? 0.65 : 0.45) * strokeUnit;
      ctx.stroke();
    }

    // 호수·수역 폴리곤
    if (osm.waterPolys.length > 0) {
      ctx.beginPath();
      for (const wp of osm.waterPolys) tracePoly(ctx, wp.p);
      ctx.fillStyle = waterPat ?? pal.water;
      ctx.fill();
      ctx.strokeStyle = sketchPack ? sketchPack.inkSoft : pal.blockStroke;
      ctx.lineWidth = (sketchPack ? 0.6 : 0.5) * strokeUnit;
      ctx.stroke();
    }

    // 하천 (실제 폭 기반)
    const pxPerM = MAP_W / metersWidth;
    for (const ww of osm.waterways) {
      const rw = ww.w ? clamp(ww.w * pxPerM * 0.72, 4.5 * strokeUnit, 22 * worldUnit) : 11 * strokeUnit;
      ctx.save();
      ctx.beginPath();
      traceLine(ctx, ww.p);
      if (sketchPack) {
        ctx.strokeStyle = sketchPack.inkSoft;
        ctx.lineWidth = rw + 0.9 * strokeUnit;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.stroke();
        ctx.strokeStyle = waterPat ?? pal.water;
        ctx.lineWidth = rw;
        ctx.stroke();
      } else {
        ctx.strokeStyle = pal.water;
        ctx.lineWidth = rw;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.stroke();
        ctx.strokeStyle = 'rgba(255,255,255,0.34)';
        ctx.lineWidth = 0.9 * strokeUnit;
        ctx.setLineDash([6 * strokeUnit, 9 * strokeUnit]);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 철도 / 지하철 노선 (실제 수도권 노선 색상 반영)
    const railways = osm.railways ?? [];
    if (railways.length > 0) {
      for (const r of railways) {
        const isSub = r.tn === 1;
        const lineColor = subwayLineColor(r.n, isSub ? pal.railSub : pal.rail);
        ctx.save();
        ctx.beginPath();
        traceLine(ctx, r.p);
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        if (isSub) {
          ctx.strokeStyle = lineColor;
          ctx.globalAlpha = 0.52;
          ctx.lineWidth = 2.0 * strokeUnit;
          ctx.setLineDash([5 * strokeUnit, 4 * strokeUnit]);
          ctx.stroke();
        } else {
          ctx.strokeStyle = lineColor;
          ctx.globalAlpha = 0.8;
          ctx.lineWidth = 2.3 * strokeUnit;
          ctx.stroke();
          ctx.strokeStyle = pal.bg;
          ctx.globalAlpha = 0.92;
          ctx.lineWidth = 1.0 * strokeUnit;
          ctx.setLineDash([3 * strokeUnit, 4 * strokeUnit]);
          ctx.lineCap = 'butt';
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    // 도로망 (교차로 병합 멀티-패스 렌더링, 축척별 LOD + 헤어라인 케이싱)
    strokeLinesVariable(ctx, roadGroups.tunnelPri, pal.roadCasing, 1.1 * strokeUnit, [4 * strokeUnit, 3 * strokeUnit], 'butt');
    strokeLinesVariable(ctx, roadGroups.tunnelPri, pal.roadUnderpass, 0, undefined, 'butt');
    strokeLinesVariable(ctx, roadGroups.tunnelSec, pal.roadSecCasing, 1.0 * strokeUnit, [4 * strokeUnit, 3 * strokeUnit], 'butt');
    strokeLinesVariable(ctx, roadGroups.tunnelSec, pal.roadUnderpass, 0, undefined, 'butt');
    if (!isVeryWideView) {
      strokeLinesVariable(ctx, roadGroups.tunnelSub, pal.roadSubCasing, 0.9 * strokeUnit, [3 * strokeUnit, 2.5 * strokeUnit], 'butt');
      strokeLinesVariable(ctx, roadGroups.tunnelSub, pal.roadUnderpass, 0, undefined, 'butt');

      if (isDetailView) {
        strokeLinesBatch(ctx, roadGroups.service, pal.roadSubCasing, 1.9 * strokeUnit);
        strokeLinesBatch(ctx, roadGroups.service, pal.roadPed, 1.15 * strokeUnit);
      }

      strokeLinesBatch(ctx, roadGroups.pedestrian, pal.roadSubCasing, 2.2 * strokeUnit);
      strokeLinesBatch(ctx, roadGroups.pedestrian, pal.roadPed, 1.35 * strokeUnit, [3 * strokeUnit, 2.5 * strokeUnit], 'butt');

      strokeLinesBatch(ctx, roadGroups.sub, pal.roadSubCasing, 3.2 * strokeUnit);
      strokeLinesBatch(ctx, roadGroups.sub, pal.roadSub, 2.1 * strokeUnit);
    } else {
      // 광역 전체 보기에서는 이면도로를 얇게 1-패스로만 그려 도시 전체 골격을 깔끔하게 유지
      strokeLinesBatch(ctx, roadGroups.sub, pal.roadSubCasing, 0.9 * strokeUnit);
    }

    strokeLinesVariable(ctx, roadGroups.secondary, pal.roadSecCasing, 1.0 * strokeUnit);
    strokeLinesVariable(ctx, roadGroups.secondary, pal.roadSec, 0);
    if (isDetailView) {
      strokeLinesVariable(
        ctx,
        roadGroups.secondary.map((r) => ({ p: r.p, w: 0.5 * strokeUnit })),
        pal.roadCenterSub,
        0,
        [4 * strokeUnit, 6 * strokeUnit],
        'butt',
      );
    }

    strokeLinesVariable(ctx, roadGroups.primary, pal.roadCasing, 1.1 * strokeUnit);
    strokeLinesVariable(ctx, roadGroups.primary, pal.roadMain, 0);
    strokeLinesVariable(
      ctx,
      roadGroups.primary.map((r) => ({ p: r.p, w: (sketchPack ? 0.5 : 0.55) * strokeUnit })),
      pal.roadCenter,
      0,
      sketchPack ? [3.5 * strokeUnit, 4 * strokeUnit] : undefined,
      sketchPack ? 'butt' : 'round',
    );
    ctx.restore();

    // 3) 전체 실제 OSM 건물 (뷰포트 컬링 + 전체뷰와 동일한 연한 평면 스타일 통일 + 아파트 분할선 + 펜화 해칭/창문)
    if (!is3D) {
      const draw2DShadow = isDetailView && !sketchPack;
      const showAptFloorLabel = pxPerMeterNow >= 0.55;
      for (const b of projectedBuildings) {
        if (b.maxX < cullMinX || b.minX > cullMaxX || b.maxY < cullMinY || b.minY > cullMaxY) continue;
        const isApt = b.k === 'apt';
        const isLandmark = b.k === 'sch' || b.k === 'hos' || b.k === 'pub';
        if (draw2DShadow && isLandmark) {
          const shLen = clamp(b.h * 0.045, 0.35, 1.9) * strokeUnit;
          ctx.save();
          ctx.translate(shLen, shLen * 0.85);
          ctx.beginPath();
          tracePoly(ctx, b.base);
          ctx.fillStyle = 'rgba(0,0,0,0.07)';
          ctx.fill();
          ctx.restore();
        }
        ctx.beginPath();
        tracePoly(ctx, b.base);
        if (sketchPack && !isVeryWideView) {
          ctx.fillStyle = isLandmark ? (winPat ?? pal.bldgApt) : isApt ? pal.bldgApt : (hatchPat ?? pal.bldgApt);
        } else {
          ctx.fillStyle = b.k ? roofColorForKind(b.k, pal) : pal.bldgApt;
        }
        ctx.fill();
        if (isApt && !isVeryWideView) {
          drawAptFloorPlan(ctx, b, pal, strokeUnit, scale, showAptFloorLabel);
          ctx.beginPath();
          tracePoly(ctx, b.base);
          ctx.strokeStyle = sketchPack ? pal.blockStroke : pal.bldgAptLine;
          ctx.lineWidth = (sketchPack ? 0.55 : 0.42) * strokeUnit;
          ctx.stroke();
        } else if (!isVeryWideView) {
          ctx.strokeStyle = sketchPack ? (isLandmark ? pal.blockStroke : sketchPack.inkSoft) : isLandmark ? pal.blockStroke : pal.bldgAptLine;
          ctx.lineWidth = (isLandmark ? 0.65 : sketchPack ? 0.46 : 0.38) * strokeUnit;
          ctx.stroke();
        }
      }
    } else {
      for (const b of projectedBuildings) {
        if (b.maxX < cullMinX || b.minX > cullMaxX || b.maxY < cullMinY || b.minY > cullMaxY) continue;
        ctx.beginPath();
        tracePoly(ctx, b.shadow);
        ctx.fillStyle = 'rgba(0,0,0,0.08)';
        ctx.fill();

        for (const w of b.walls) {
          ctx.beginPath();
          tracePoly(ctx, w.pts);
          ctx.fillStyle = w.side ? pal.bldgSide : pal.bldgFront;
          ctx.fill();
          ctx.strokeStyle = pal.bldgStroke;
          ctx.lineWidth = 0.3 * strokeUnit;
          ctx.stroke();
        }

        ctx.beginPath();
        tracePoly(ctx, b.roof);
        ctx.fillStyle = roofColorForKind(b.k, pal);
        ctx.fill();
        ctx.strokeStyle = pal.bldgStroke;
        ctx.lineWidth = 0.38 * strokeUnit;
        ctx.stroke();
      }
    }

    // 4) 실제 OSM 고가도로·교량 멀티-패스 레이어
    // - 케이싱은 lineCap='butt'으로 그려 교량 끝단이나 짧은 분절 구간에 둥근 원/캡슐이 생기지 않게 한다.
    // - 채우기는 본선과 동일한 위계 색상 + lineCap='round'로 덮어 평면 도로와 이음새 없이 자연스럽게 이어지게 한다.
    if (elevatedGeoms.length > 0) {
      if (is3D) {
        ctx.save();
        ctx.beginPath();
        for (const el of elevatedGeoms) {
          for (const p of el.pillars) {
            ctx.moveTo(p.x, p.y1);
            ctx.lineTo(p.x, p.y2);
          }
        }
        ctx.strokeStyle = pal.roadPillar;
        ctx.lineWidth = 2.0 * strokeUnit;
        ctx.lineCap = 'round';
        ctx.stroke();
        ctx.restore();

        const shadowLines = elevatedGeoms.map((el) => ({ p: el.dPts, w: el.w }));
        ctx.save();
        ctx.translate(0.9 * strokeUnit, 1.1 * strokeUnit);
        strokeLinesVariable(ctx, shadowLines, 'rgba(0,0,0,0.08)', 1.0 * strokeUnit, undefined, 'butt');
        ctx.restore();
      }

      const tiers: Array<{ match: (t: number) => boolean; casing: string; fill: string; center?: boolean; casingExtra: number }> = [
        { match: (t) => t >= 3, casing: pal.roadSubCasing, fill: pal.roadSub, casingExtra: 0.9 * strokeUnit },
        { match: (t) => t === 2, casing: pal.roadSecCasing, fill: pal.roadSec, casingExtra: 1.0 * strokeUnit },
        { match: (t) => t === 1, casing: pal.roadCasing, fill: is3D ? pal.roadElevated : pal.roadMain, casingExtra: 1.1 * strokeUnit, center: true },
      ];

      for (const tier of tiers) {
        const subset = elevatedGeoms.filter((el) => tier.match(el.t));
        if (subset.length === 0) continue;
        const lines = subset.map((el) => ({ p: el.dPts, w: el.w }));
        // Pass 1: 케이싱만 butt 캡으로 그려 양 끝 둥근 캡슐/원 현상 제거
        strokeLinesVariable(ctx, lines, tier.casing, tier.casingExtra, undefined, 'butt');
        // Pass 2: 본선과 동일한 색 채우기를 round 캡으로 덮어 경계선 없이 평면 도로와 연결
        strokeLinesVariable(ctx, lines, tier.fill, 0, undefined, 'round');
        // Pass 3: 간선(t=1) 중앙선 연속 연결
        if (tier.center) {
          strokeLinesVariable(
            ctx,
            subset.map((el) => ({ p: el.dPts, w: 0.55 * strokeUnit })),
            pal.roadCenter,
            0,
            undefined,
            'butt',
          );
        }
      }
    }

    ctx.restore();
  }, [osm, projectedBuildings, roadGroups, elevatedGeoms, is3D, sketchMode, vx, vy, vw, vh, canvasSize, themeKey, metersWidth, worldUnit, zoom, defaultZoom]);

  function applyZoom(nextZoom: number) {
    const z = clamp(Number(nextZoom.toFixed(2)), MIN_ZOOM, maxZoom);
    setZoom(z);
    if (z === 1) {
      setPan({ x: 0, y: 0 });
      return;
    }
    const activeIdx = visible.findIndex((item) => item.place.placeId === activePlaceId);
    if (z > zoom && activeIdx >= 0) {
      const target = slotted[activeIdx].slot;
      const [tx, ty] = toView(target.x, target.y, is3D);
      const nextEff = z * (is3D ? ISO_BASE_ZOOM : 1);
      const nextVw = MAP_W / nextEff;
      const nextVh = MAP_H / nextEff;
      const nextMaxX = Math.max(0, safeHalfW - nextVw / 2);
      const nextMaxY = Math.max(0, safeHalfH - nextVh / 2);
      setPan({
        x: clamp(MAP_W / 2 - tx, -nextMaxX, nextMaxX),
        y: clamp(MAP_H / 2 - ty, -nextMaxY, nextMaxY),
      });
    }
  }

  const canvasScale = Math.max(canvasSize.w / vw, canvasSize.h / vh);
  const pxPerMeterOnScreen = (MAP_W / metersWidth) * (is3D ? ISO_A : 1) * canvasScale;
  const scaleSteps = [5000, 2000, 1000, 500, 200, 100, 50];
  const scaleMeters = scaleSteps.find((m) => m * pxPerMeterOnScreen <= 170) ?? 50;
  const scaleBarPx = clamp(Math.round(scaleMeters * pxPerMeterOnScreen), 28, 170);
  const scaleLabel = scaleMeters >= 1000 ? `${scaleMeters / 1000} km` : `${scaleMeters} m`;
  const landmarks = useMemo(() => osm.landmarks ?? [], [osm.landmarks]);
  const hasRailways = (osm.railways?.length ?? 0) > 0;

  // 현재 상권의 지명(행정동) + 주요 랜드마크 + 이름 있는 건물을 OSM 자동 추출 데이터로만 구성
  const mapAnnotations = useMemo(() => {
    const districts = (osm.districts ?? []).filter(
      (d) => d.x >= 16 && d.x <= MAP_W - 16 && d.y >= 16 && d.y <= MAP_H - 16,
    );

    const majorSeen = new Set<string>();
    const majorBuildings: Array<{ name: string; k: string; x: number; y: number }> = [];
    for (const lm of landmarks) {
      if (majorSeen.has(lm.name)) continue;
      majorSeen.add(lm.name);
      majorBuildings.push({ name: lm.name, k: lm.k, x: lm.x, y: lm.y });
    }

    // 줌인 시 노출할 OSM 이름 있는 개별 건물 (본관/별관/동 번호 등 범용명 제외)
    const GENERIC_BLDG_RE = /^(본관|별관|신관|구관|관리동|경비실|주차장|화장실|\d+동|[A-Z]동)$/;
    const detailBuildings: Array<{ name: string; k: string; x: number; y: number }> = [];
    for (const b of osm.buildings) {
      if (!b.n || b.n.length > 16 || GENERIC_BLDG_RE.test(b.n) || majorSeen.has(b.n)) continue;
      let sx = 0;
      let sy = 0;
      for (const [px, py] of b.p) {
        sx += px;
        sy += py;
      }
      const cx = sx / b.p.length;
      const cy = sy / b.p.length;
      if (cx < 20 || cx > MAP_W - 20 || cy < 20 || cy > MAP_H - 20) continue;
      majorSeen.add(b.n);
      detailBuildings.push({ name: b.n, k: b.k ?? 'com', x: cx, y: cy });
      if (detailBuildings.length >= 60) break;
    }

    return { districts, majorBuildings, detailBuildings };
  }, [osm.buildings, osm.districts, landmarks]);

  // 우선순위 기반 2D 라벨 충돌 방지 (핀 > 지하철역 > 지명 > 주요 건물 > 고가도로명 > 도로명 > 확대 시 개별 건물명)
  const relZoom = zoom / defaultZoom;
  const labelUnit = clamp(Math.pow(relZoom, 0.2), 0.78, 1.22) / zoom;
  const placedLabels = useMemo(() => {
    const occupied: LabelRect[] = [];
    const inv = 1 / zoom;
    const stemH = is3D ? 44 : 0;

    const reserve = (cx: number, cy: number, halfW: number, halfH: number, force = false): boolean => {
      const box: LabelRect = { x1: cx - halfW, y1: cy - halfH, x2: cx + halfW, y2: cy + halfH };
      if (!force && occupied.some((o) => rectsOverlap(o, box))) return false;
      occupied.push(box);
      return true;
    };

    // 1) 친구 재방문 핀 & 내 기록 핀 영역 우선 보호
    for (const { item, slot } of ordered) {
      const [px, py] = toView(slot.x, slot.y, is3D);
      const labelW = (item.place.name.length * 5.2 + 12) * inv;
      reserve(px, py - stemH * inv - 7 * inv, 7 * inv, 9 * inv, true);
      reserve(px, py - stemH * inv + 12 * inv, labelW, 9 * inv, true);
    }
    for (const { pin, x, y } of myOnlyPins) {
      const [px, py] = toView(x, y, is3D);
      const labelW = (pin.name.length * 5.2 + 10) * inv;
      reserve(px, py - stemH * inv - 7 * inv, 7 * inv, 9 * inv, true);
      reserve(px, py - stemH * inv + 12 * inv, labelW, 9 * inv, true);
    }

    // 2) 지하철역
    const stations: typeof osm.stations = [];
    for (const st of osm.stations) {
      const [sx, sy] = toView(st.x, st.y, is3D);
      const hw = (st.name.length * 4.8 + 8) * labelUnit;
      if (reserve(sx, sy + 5 * labelUnit, hw, 12 * labelUnit)) stations.push(st);
    }

    // 3) 지명 (행정동·권역명)
    const districts: typeof mapAnnotations.districts = [];
    for (const d of mapAnnotations.districts) {
      const [dx, dy] = toView(d.x, d.y, is3D);
      const hw = (d.name.length * 5.6 + 8) * labelUnit;
      if (reserve(dx, dy, hw, 10 * labelUnit)) districts.push(d);
    }

    // 4) 주요 건물·랜드마크
    const majors: typeof mapAnnotations.majorBuildings = [];
    for (const mb of mapAnnotations.majorBuildings) {
      const [lx, ly] = toView(mb.x, mb.y, is3D);
      const hw = (mb.name.length * 4.1 + 6) * labelUnit;
      if (reserve(lx, ly + 3 * labelUnit, hw, 9.5 * labelUnit)) majors.push(mb);
    }

    // 5) 고가도로명
    const elevs: ElevatedGeom[] = [];
    for (const el of elevatedLabels) {
      const hw = ((el.name?.length ?? 4) * 4.2 + 6) * labelUnit;
      if (reserve(el.labelX, el.labelY - 2 * labelUnit, hw, 8 * labelUnit)) elevs.push(el);
    }

    // 6) 도로명
    const streets: typeof osm.streetLabels = [];
    for (const sl of osm.streetLabels) {
      const [sx, sy] = toView(sl.x, sl.y, is3D);
      const hw = (sl.name.length * 4.2 + 6) * labelUnit;
      if (reserve(sx, sy, hw, 8 * labelUnit)) streets.push(sl);
    }

    // 7) 줌인(기본 상권 배율 이상) 시 개별 OSM 주요 건물명 추가 표시
    const details: typeof mapAnnotations.detailBuildings = [];
    if (relZoom >= 1.35) {
      for (const db of mapAnnotations.detailBuildings) {
        const [bx, by] = toView(db.x, db.y, is3D);
        const hw = (db.name.length * 3.8 + 5) * labelUnit;
        if (reserve(bx, by + 2 * labelUnit, hw, 8.5 * labelUnit)) details.push(db);
      }
    }

    return { stations, districts, majors, elevs, streets, details };
  }, [ordered, myOnlyPins, osm.stations, mapAnnotations, elevatedLabels, osm.streetLabels, is3D, zoom, labelUnit, relZoom]);

  return (
    <div
      className={
        expandedMap
          ? 'fixed inset-0 z-50 flex flex-col overscroll-contain bg-[var(--map-bg)] pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]'
          : 'relative flex flex-col gap-3 md:block md:h-[calc(100dvh-210px)] md:min-h-[520px] md:overflow-hidden md:overscroll-contain md:rounded-3xl md:border md:border-line md:bg-[var(--map-bg)] md:shadow-float lg:h-[calc(100dvh-185px)] lg:min-h-[560px]'
      }
      data-testid="area-sketch-map"
    >
      <div
        ref={containerRef}
        className={
          expandedMap
            ? 'relative h-full w-full flex-1'
            : 'relative h-[52dvh] min-h-[340px] max-h-[460px] w-full overflow-hidden overscroll-contain rounded-3xl border border-line bg-[var(--map-bg)] shadow-float md:h-full md:max-h-none md:min-h-0 md:rounded-none md:border-0 md:shadow-none'
        }
      >
        {/* 고해상도 벡터 렌더링 Canvas (전체 건물·도로·교량·지하차도·철도·하천·공원·스케치) */}
        <canvas
          ref={canvasRef}
          aria-hidden="true"
          className="pointer-events-none block h-full w-full"
        />

        {/* 인터랙티브 SVG 오버레이 (동일 viewBox 좌표계로 픽셀 단위 정렬) */}
        <svg
          ref={svgRef}
          viewBox={`${vx} ${vy} ${vw} ${vh}`}
          preserveAspectRatio="xMidYMid slice"
          className={`absolute inset-0 block h-full w-full select-none touch-none ${dragging ? 'cursor-grabbing' : 'cursor-grab'}`}
          role="img"
          aria-label={`${AREA_LABELS[area]} 실제 지도`}
          onDoubleClick={() => {
            applyZoom(relZoom >= 2.4 ? defaultZoom : zoom * 1.6);
          }}
          onPointerDown={(e) => {
            if (e.button !== 0 && e.pointerType === 'mouse') return;
            suppressPinClickRef.current = false;
            (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
            if (e.pointerType === 'touch') {
              touchPointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
              if (touchPointersRef.current.size >= 2) {
                const pts = Array.from(touchPointersRef.current.values());
                const dx = pts[1].x - pts[0].x;
                const dy = pts[1].y - pts[0].y;
                dragRef.current = null;
                suppressPinClickRef.current = true;
                setPanelOpen(false);
                multiTouchRef.current = {
                  startMidY: (pts[0].y + pts[1].y) / 2,
                  startDist: Math.hypot(dx, dy),
                  startZoom: zoom,
                  startIs3D: is3D,
                  switched3D: false,
                };
                return;
              }
            }
            dragRef.current = { startX: e.clientX, startY: e.clientY, baseX: clampedPanX, baseY: clampedPanY, moved: false };
            setDragging(true);
          }}
          onPointerMove={(e) => {
            if (e.pointerType === 'touch' && touchPointersRef.current.has(e.pointerId)) {
              touchPointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
            }
            if (touchPointersRef.current.size >= 2 && multiTouchRef.current) {
              const pts = Array.from(touchPointersRef.current.values());
              const mt = multiTouchRef.current;
              const midY = (pts[0].y + pts[1].y) / 2;
              const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
              const dy = midY - mt.startMidY;
              const dDist = dist - mt.startDist;
              // 두 손가락을 위/아래로 쓸면 3D/2D 전환 (수직 이동이 핀치보다 클 때)
              if (!mt.switched3D && Math.abs(dy) > 36 && Math.abs(dy) > Math.abs(dDist) * 1.15) {
                if (dy < 0 && !mt.startIs3D) {
                  setIs3D(true);
                  showViewModeToast(true);
                  mt.switched3D = true;
                } else if (dy > 0 && mt.startIs3D) {
                  setIs3D(false);
                  showViewModeToast(false);
                  mt.switched3D = true;
                }
              }
              // 두 손가락 핀치로 확대/축소
              if (mt.startDist > 10 && Math.abs(dDist) > 10) {
                const ratio = dist / mt.startDist;
                setZoom(clamp(Number((mt.startZoom * ratio).toFixed(2)), MIN_ZOOM, maxZoom));
              }
              return;
            }
            if (!dragRef.current) return;
            const dx = e.clientX - dragRef.current.startX;
            const dy = e.clientY - dragRef.current.startY;
            if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
              dragRef.current.moved = true;
              suppressPinClickRef.current = true;
              setPanelOpen(false);
            }
            const scale = vw / (e.currentTarget.clientWidth || MAP_W);
            setPan({
              x: clamp(dragRef.current.baseX + dx * scale, -maxPanX, maxPanX),
              y: clamp(dragRef.current.baseY + dy * scale, -maxPanY, maxPanY),
            });
          }}
          onPointerUp={(e) => {
            if (e.pointerType === 'touch') {
              touchPointersRef.current.delete(e.pointerId);
              if (touchPointersRef.current.size < 2) multiTouchRef.current = null;
            }
            dragRef.current = null;
            setDragging(false);
            if (suppressPinClickRef.current) {
              setTimeout(() => {
                suppressPinClickRef.current = false;
              }, 0);
            }
          }}
          onPointerCancel={(e) => {
            if (e.pointerType === 'touch') {
              touchPointersRef.current.delete(e.pointerId);
              if (touchPointersRef.current.size < 2) multiTouchRef.current = null;
            }
            dragRef.current = null;
            suppressPinClickRef.current = false;
            setDragging(false);
          }}
        >
          {/* 가본 곳 연결 선 (얇은 점선) */}
          {routePath ? (
            <g transform={is3D ? ISO_SVG_MATRIX : undefined}>
              <path
                d={routePath}
                fill="none"
                stroke="var(--accent)"
                strokeOpacity="0.8"
                strokeWidth={1.5 / zoom}
                strokeDasharray={`${5 / zoom} ${4 / zoom}`}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </g>
          ) : null}

          {/* 실제 지명·주요 건물·도로명·고가도로명·지하철역 라벨 (2D 충돌 방지 필터 적용) */}
          <g pointerEvents="none">
            {/* 지명 (행정동·권역명) */}
            {placedLabels.districts.map((d) => {
              const [dx, dy] = toView(d.x, d.y, is3D);
              return (
                <text
                  key={`dist-${d.name}`}
                  x={dx}
                  y={dy}
                  textAnchor="middle"
                  fontSize={11.2 * labelUnit}
                  fontWeight="700"
                  letterSpacing="0.08em"
                  fill="var(--map-label-strong)"
                  stroke="var(--map-bg)"
                  strokeWidth={3.4 * labelUnit}
                  strokeLinejoin="round"
                  paintOrder="stroke"
                  opacity={relZoom >= 2.2 ? 0.55 : 0.78}
                >
                  {d.name}
                </text>
              );
            })}

            {/* 주요 건물·랜드마크 */}
            {placedLabels.majors.map((lm) => {
              const [lx, ly] = toView(lm.x, lm.y, is3D);
              const dotColor =
                lm.k === 'sch' || lm.k === 'uni'
                  ? 'var(--map-landmark-sch)'
                  : lm.k === 'hos'
                    ? 'var(--map-landmark-hos)'
                    : lm.k === 'park'
                      ? 'var(--map-landmark-park)'
                      : lm.k === 'mkt' || lm.k === 'com'
                        ? 'var(--map-landmark-mkt)'
                        : 'var(--map-landmark-pub)';
              return (
                <g key={`lm-${lm.name}`} transform={`translate(${lx}, ${ly}) scale(${labelUnit})`} opacity={relZoom >= 1.3 ? 0.96 : 0.84}>
                  <circle cx="0" cy="-2" r="2.4" fill={dotColor} stroke="var(--map-bg)" strokeWidth="0.9" />
                  <text
                    x="0"
                    y="7.5"
                    textAnchor="middle"
                    fontSize="8.4"
                    fontWeight="600"
                    fontStyle={lm.k === 'park' ? 'italic' : 'normal'}
                    letterSpacing={lm.k === 'park' ? '0.04em' : '0.01em'}
                    fill={dotColor}
                    stroke="var(--map-bg)"
                    strokeWidth="2.6"
                    strokeLinejoin="round"
                    paintOrder="stroke"
                  >
                    {lm.name}
                  </text>
                </g>
              );
            })}

            {/* 확대(>= 기본 배율 1.35x) 시 노출되는 OSM 개별 건물명 */}
            {placedLabels.details.map((db) => {
              const [bx, by] = toView(db.x, db.y, is3D);
              return (
                <text
                  key={`db-${db.name}`}
                  x={bx}
                  y={by}
                  textAnchor="middle"
                  fontSize={7.6 * labelUnit}
                  fontWeight="500"
                  fill="var(--map-label)"
                  stroke="var(--map-bg)"
                  strokeWidth={2.2 * labelUnit}
                  strokeLinejoin="round"
                  paintOrder="stroke"
                  opacity="0.86"
                >
                  {db.name}
                </text>
              );
            })}

            {placedLabels.streets.map((sl) => {
              const [sx, sy] = toView(sl.x, sl.y, is3D);
              const rawAngle = is3D ? (sl.angle ?? 0) * 0.86 : (sl.angle ?? 0);
              // 고개를 크게 꺾지 않도록 ±65°를 넘는 급각도 라벨은 수평으로 정렬
              const angle = Math.abs(rawAngle) > 65 ? 0 : rawAngle;
              return (
                <text
                  key={sl.name}
                  x={sx}
                  y={sy}
                  transform={angle ? `rotate(${angle.toFixed(1)}, ${sx}, ${sy})` : undefined}
                  fill="var(--map-label)"
                  fontSize={8.6 * labelUnit}
                  fontWeight="600"
                  letterSpacing="0.01em"
                  textAnchor="middle"
                  stroke="var(--map-bg)"
                  strokeWidth={2.6 * labelUnit}
                  strokeLinejoin="round"
                  paintOrder="stroke"
                  opacity="0.88"
                >
                  {sl.name}
                </text>
              );
            })}

            {placedLabels.elevs.map((el) => (
              <text
                key={`${el.key}-lbl`}
                x={el.labelX}
                y={el.labelY - 2 * labelUnit}
                transform={`rotate(${el.labelAngle}, ${el.labelX}, ${el.labelY})`}
                textAnchor="middle"
                fontSize={8.4 * labelUnit}
                fontWeight="700"
                fill="var(--map-label-strong)"
                stroke="var(--map-road-elevated)"
                strokeWidth={2.2 * labelUnit}
                paintOrder="stroke"
              >
                {el.name}
              </text>
            ))}

            {placedLabels.stations.map((st) => {
              const [sx, sy] = toView(st.x, st.y, is3D);
              return (
                <g key={st.name} transform={`translate(${sx}, ${sy}) scale(${labelUnit})`}>
                  <rect x="-4.5" y="-4.5" width="9" height="9" rx="2" fill="var(--surface)" stroke="var(--brand)" strokeWidth="1.8" />
                  <text
                    x="0"
                    y="13.5"
                    fill="var(--map-label-strong)"
                    fontSize="9.5"
                    fontWeight="700"
                    textAnchor="middle"
                    stroke="var(--map-bg)"
                    strokeWidth="2.6"
                    paintOrder="stroke"
                  >
                    {st.name}
                  </text>
                </g>
              );
            })}
          </g>

          {/* 내 기록(실제방문) / 방문예정 핀 (다른 재방문 핀과 동일한 물방울 핀 + 수직 스템) */}
          {myOnlyPins.map(({ pin, x, y }) => {
            const active = pin.placeId === activePlaceId;
            const [px, py] = toView(x, y, is3D);
            const inv = 1 / zoom;
            const s = active ? 0.59 : 0.5;
            const stemH = is3D ? 44 : 0;
            const isPlanned = pin.kind === 'planned';
            const pinColor = isPlanned ? 'var(--map-label-muted, #64748b)' : pin.verified ? 'var(--brand)' : 'var(--accent)';
            return (
              <g
                key={`my-${pin.placeId}`}
                transform={`translate(${px}, ${py}) scale(${inv})`}
                className="cursor-pointer"
                onClick={() => {
                  if (suppressPinClickRef.current) return;
                  setPanelOpen(true);
                  onSelect(pin.placeId);
                }}
                role="button"
                tabIndex={0}
                aria-label={`${pin.name} ${isPlanned ? '방문예정' : '나만의 맛집'} 핀`}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setPanelOpen(true);
                    onSelect(pin.placeId);
                  }
                }}
              >
                {is3D ? (
                  <g>
                    <line
                      x1={0}
                      y1={0}
                      x2={0}
                      y2={-stemH}
                      stroke={pinColor}
                      strokeWidth="1.2"
                      strokeOpacity="0.9"
                      strokeDasharray={isPlanned ? '2 2' : undefined}
                    />
                    <circle cx={0} cy={0} r="1.5" fill={pinColor} />
                  </g>
                ) : null}
                <g transform={`translate(0, ${-stemH})`}>
                  <path
                    d={`M 0,0 C ${-7 * s},${-8 * s} ${-10 * s},${-14 * s} ${-10 * s},${-19 * s} A ${10 * s},${10 * s} 0 1,1 ${10 * s},${-19 * s} C ${10 * s},${-14 * s} ${7 * s},${-8 * s} 0,0 Z`}
                    fill={isPlanned ? 'var(--surface)' : pinColor}
                    stroke={isPlanned ? pinColor : '#ffffff'}
                    strokeWidth={isPlanned ? '1.3' : '1'}
                    strokeDasharray={isPlanned ? '2 1.2' : undefined}
                  />
                  <circle cx={0} cy={-19 * s} r={3.5 * s} fill={isPlanned ? pinColor : '#ffffff'} />
                  <text
                    x={0}
                    y={13}
                    textAnchor="middle"
                    fontSize={active ? '11' : '10'}
                    fontWeight={active ? '700' : '600'}
                    fill={active ? pinColor : 'var(--map-label-strong)'}
                    stroke="var(--map-bg)"
                    strokeWidth="2.4"
                    paintOrder="stroke"
                  >
                    {pin.name}
                  </text>
                </g>
              </g>
            );
          })}

          {/* 친구 재방문 핀 (3D 수직 스템 + 물방울 핀, D-09 준수) */}
          {ordered.map(({ item, slot }) => {
            const id = item.place.placeId;
            const active = id === activePlaceId;
            const visits = item.friends.reduce((acc, f) => acc + f.visitCount, 0);
            const [px, py] = toView(slot.x, slot.y, is3D);
            const inv = 1 / zoom;
            const s = active ? 0.59 : 0.5;
            const stemH = is3D ? 44 : 0;
            const pinColor = active ? 'var(--accent)' : 'var(--brand)';
            return (
              <g
                key={id}
                transform={`translate(${px}, ${py}) scale(${inv})`}
                className="cursor-pointer"
                onClick={() => {
                  if (suppressPinClickRef.current) return;
                  setPanelOpen(true);
                  onSelect(id);
                }}
                role="button"
                tabIndex={0}
                aria-label={`${item.place.name} 핀`}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setPanelOpen(true);
                    onSelect(id);
                  }
                }}
              >
                {is3D ? (
                  <g>
                    <line x1={0} y1={0} x2={0} y2={-stemH} stroke={pinColor} strokeWidth="1.2" strokeOpacity="0.9" />
                    <circle cx={0} cy={0} r="1.5" fill={pinColor} />
                  </g>
                ) : null}
                <g transform={`translate(0, ${-stemH})`}>
                  <path
                    d={`M 0,0 C ${-7 * s},${-8 * s} ${-10 * s},${-14 * s} ${-10 * s},${-19 * s} A ${10 * s},${10 * s} 0 1,1 ${10 * s},${-19 * s} C ${10 * s},${-14 * s} ${7 * s},${-8 * s} 0,0 Z`}
                    fill={pinColor}
                    stroke="#ffffff"
                    strokeWidth="1"
                  />
                  <circle cx={0} cy={-19 * s} r={3.5 * s} fill="#ffffff" />
                  <text
                    x={0}
                    y={13}
                    textAnchor="middle"
                    fontSize={active ? '11' : '10'}
                    fontWeight={active ? '700' : '600'}
                    fill={active ? 'var(--brand)' : 'var(--map-label-strong)'}
                    stroke="var(--map-bg)"
                    strokeWidth="2.6"
                    paintOrder="stroke"
                  >
                    {active ? `${item.place.name} · ${visits}회` : item.place.name}
                  </text>
                </g>
              </g>
            );
          })}
        </svg>

        {/* 좌상단 배지 */}
        <div className="pointer-events-none absolute left-3 top-3 inline-flex max-w-[calc(100%-64px)] items-center gap-1.5 rounded-full border border-line bg-surface/90 px-3 py-1 text-xs font-bold text-ink shadow-float backdrop-blur md:left-3.5 md:top-3.5 md:max-w-none md:gap-2 md:px-3.5 md:py-1.5">
          <span className="truncate">{AREA_LABELS[area]}</span>
          <span className="shrink-0 font-medium text-ink-muted">
            친구 재방문 {items.length}곳
          </span>
        </div>

        {/* 펜화 모드 정적 나침반 장식 (데스크탑 우상단) */}
        {sketchMode ? (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute right-4 top-4 hidden opacity-75 md:block"
          >
            <svg width="46" height="54" viewBox="0 0 46 54" fill="none" className="text-ink">
              <text x="23" y="10" textAnchor="middle" fontSize="10" fontWeight="700" fill="currentColor">N</text>
              <circle cx="23" cy="32" r="14" stroke="currentColor" strokeWidth="1.2" />
              <circle cx="23" cy="32" r="10.5" stroke="currentColor" strokeWidth="0.7" strokeDasharray="2 2" />
              <path d="M23 14 L26.5 32 L23 50 L19.5 32 Z" stroke="currentColor" strokeWidth="1.1" fill="var(--surface)" />
              <path d="M23 14 L26.5 32 L23 32 Z" fill="currentColor" />
              <path d="M5 32 L23 28.5 L41 32 L23 35.5 Z" stroke="currentColor" strokeWidth="1.1" fill="var(--surface)" />
              <circle cx="23" cy="32" r="2.2" fill="var(--surface)" stroke="currentColor" strokeWidth="1" />
            </svg>
          </div>
        ) : null}

        {/* 2D/3D 전환 피드백 토스트 */}
        {viewToast ? (
          <div
            role="status"
            aria-live="polite"
            className="pointer-events-none absolute left-1/2 top-14 -translate-x-1/2 rounded-full border border-line bg-surface/95 px-3.5 py-1 text-xs font-bold text-ink shadow-float backdrop-blur"
          >
            {viewToast}
          </div>
        ) : null}

        {/* 줌인/줌아웃 + 2D/3D + 전체 화면 확장 컨트롤 */}
        <div
          role="group"
          aria-label="지도 확대 축소"
          className="absolute right-3 top-3 flex flex-col overflow-hidden rounded-xl border border-line bg-surface/90 shadow-float backdrop-blur md:bottom-auto md:left-3.5 md:right-auto md:top-14"
        >
          <button
            type="button"
            aria-label={is3D ? '2D 평면 지도 전환' : '3D 입체 지도 전환'}
            onClick={() => {
              const next = !is3D;
              setIs3D(next);
              showViewModeToast(next);
            }}
            className="flex h-10 w-10 items-center justify-center border-b border-line text-[11px] font-bold text-brand transition hover:bg-surface-2 md:h-8 md:w-8"
            title="2D/3D 뷰 전환"
          >
            {is3D ? '3D' : '2D'}
          </button>
          <button
            type="button"
            aria-label={sketchMode ? '일반 지도 스타일 전환' : '펜화 스케치 스타일 전환'}
            onClick={() => {
              const next = !sketchMode;
              setSketchMode(next);
              setViewToast(next ? '펜화 스케치 지도' : '일반 지도');
              if (viewToastTimerRef.current) clearTimeout(viewToastTimerRef.current);
              viewToastTimerRef.current = setTimeout(() => setViewToast(null), 1400);
            }}
            className={`flex h-10 w-10 items-center justify-center border-b border-line text-[10px] font-bold transition hover:bg-surface-2 md:h-8 md:w-8 ${sketchMode ? 'text-ink' : 'text-ink-muted'}`}
            title={sketchMode ? '일반 지도로 보기' : '펜화 스케치로 보기'}
          >
            {sketchMode ? '펜화' : '일반'}
          </button>
          <button
            type="button"
            aria-label={expandedMap ? '지도 축소 보기' : '지도 전체 화면'}
            onClick={() => setExpandedMap((v) => !v)}
            className="flex h-10 w-10 items-center justify-center border-b border-line text-sm font-bold text-ink transition hover:bg-surface-2 md:h-8 md:w-8"
            title={expandedMap ? '원래 크기로' : '전체 화면'}
          >
            {expandedMap ? '✕' : '⛶'}
          </button>
          <button
            type="button"
            aria-label="지도 확대"
            disabled={zoom >= maxZoom}
            onClick={() => applyZoom(zoom * 1.38)}
            className="flex h-10 w-10 items-center justify-center border-b border-line text-base font-bold text-ink transition hover:bg-surface-2 disabled:opacity-40 md:h-8 md:w-8"
          >
            +
          </button>
          <button
            type="button"
            aria-label="지도 축소"
            disabled={zoom <= MIN_ZOOM}
            onClick={() => applyZoom(zoom / 1.38)}
            className="flex h-10 w-10 items-center justify-center border-b border-line text-base font-bold text-ink transition hover:bg-surface-2 disabled:opacity-40 md:h-8 md:w-8"
          >
            −
          </button>
          <button
            type="button"
            aria-label="지도 초기화"
            disabled={Math.abs(zoom - defaultZoom) < 0.02 && clampedPanX === 0 && clampedPanY === 0}
            onClick={() => {
              setZoom(defaultZoom);
              setPan({ x: 0, y: 0 });
            }}
            className="flex h-10 w-10 items-center justify-center text-xs font-bold text-ink-muted transition hover:bg-surface-2 hover:text-ink disabled:opacity-40 md:h-8 md:w-8"
            title="원래 크기로"
          >
            ↺
          </button>
        </div>

        {/* 좌하단 범례 + 실제 OSM 출처·정확도 통계 (모바일에서는 핵심 핀 범례만 컴팩트 표시) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute bottom-2.5 left-2.5 flex max-w-[calc(100%-20px)] flex-wrap items-center gap-x-2.5 gap-y-1 rounded-2xl border border-line bg-surface/90 px-2.5 py-1.5 text-[10px] text-ink-muted backdrop-blur md:bottom-3.5 md:left-3.5 md:max-w-none md:flex-col md:items-start md:gap-1 md:px-3 md:py-2 md:text-[11px]"
        >
          <div className="flex items-center gap-1.5 md:gap-2">
            <span className="inline-block h-2 w-2 rounded-full bg-brand" />
            <span>친구 재방문</span>
          </div>
          {myOnlyPins.some((p) => p.pin.kind !== 'planned') ? (
            <div className="flex items-center gap-1.5 md:gap-2">
              <span className="inline-block h-2 w-2 rounded-full bg-accent" />
              <span>내 기록</span>
            </div>
          ) : null}
          {myOnlyPins.some((p) => p.pin.kind === 'planned') ? (
            <div className="flex items-center gap-1.5 md:gap-2">
              <span className="inline-block h-2 w-2 rounded-full border border-dashed border-ink-muted bg-surface" />
              <span>방문예정</span>
            </div>
          ) : null}
          <div className="hidden items-center gap-2 md:flex">
            <span className="inline-block h-[4px] w-4 rounded-full border border-[var(--map-road-casing)] bg-[var(--map-road-main)]" />
            <span>주요·인접도로</span>
          </div>
          {elevatedGeoms.length > 0 ? (
            <div className="hidden items-center gap-2 md:flex">
              <span className="inline-block h-[4px] w-4 rounded-full border border-[var(--map-road-elevated-edge)] bg-[var(--map-road-elevated)]" />
              <span>고가도로·교량</span>
            </div>
          ) : null}
          {hasRailways ? (
            <div className="hidden items-center gap-2 md:flex">
              <span className="inline-block w-4 border-t-2 border-dashed border-[var(--map-rail)]" />
              <span>철도·지하철</span>
            </div>
          ) : null}
          {routePath ? (
            <div className="hidden items-center gap-2 md:flex">
              <span className="inline-block w-4 border-t-2 border-dashed border-accent" />
              <span>가본 곳 연결선</span>
            </div>
          ) : null}
          <div className="mt-0.5 hidden items-center gap-2 border-t border-line pt-1 text-[10px] font-bold md:flex">
            <span className="whitespace-nowrap">{scaleLabel}</span>
            <span className="inline-block h-1.5 border border-t-0 border-ink-muted" style={{ width: scaleBarPx }} />
          </div>
          <div className="hidden text-[9.5px] opacity-75 md:block">
            건물 {osm.counts.buildings.toLocaleString()}개 · 도로 {osm.counts.roads} · © OpenStreetMap
          </div>
        </div>
      </div>

      {/* 우측/하단 오버레이 카드 영역 (모바일 일반 보기는 지도 아래에 항상 표시, 태블릿·데스크탑·전체화면은 접기 가능) */}
      {overlay ? (
        <>
          <aside
            aria-label="가본 곳 타일 목록"
            aria-hidden={expandedMap || !isMobile ? !panelOpen : false}
            className={
              expandedMap
                ? `${panelOpen ? 'flex' : 'hidden'} absolute inset-x-2.5 bottom-2.5 z-10 max-h-[58%] flex-col md:inset-x-auto md:bottom-3.5 md:right-3.5 md:top-3.5 md:max-h-none md:w-[320px] lg:w-[368px]`
                : `${panelOpen ? 'flex' : 'flex md:hidden'} flex-col md:absolute md:inset-x-auto md:bottom-3.5 md:right-3.5 md:top-3.5 md:z-10 md:max-h-none md:w-[320px] lg:w-[368px]`
            }
          >
            <div
              className={
                expandedMap
                  ? 'min-h-0 flex-1 overflow-y-auto overscroll-contain pb-12 pr-0.5 md:pb-0 md:pt-10'
                  : 'min-h-0 flex-1 md:overflow-y-auto md:overscroll-contain md:pr-0.5 md:pt-10'
              }
            >
              {overlay}
            </div>
          </aside>
          <button
            type="button"
            aria-expanded={panelOpen}
            aria-label={
              panelOpen
                ? '목록 숨기기'
                : (() => {
                    const actual = items.length + myOnlyPins.filter((p) => p.pin.kind !== 'planned').length;
                    const planned = myOnlyPins.filter((p) => p.pin.kind === 'planned').length;
                    return planned > 0 ? `가본 곳 ${actual}곳 · 예정 ${planned}곳 보기` : `가본 곳 ${actual}곳 보기`;
                  })()
            }
            title={
              panelOpen
                ? '목록 숨기기'
                : `가본 곳 ${items.length + myOnlyPins.filter((p) => p.pin.kind !== 'planned').length}곳`
            }
            onClick={() => setPanelOpen((v) => !v)}
            className={
              panelOpen
                ? `${expandedMap ? 'inline-flex' : 'hidden md:inline-flex'} absolute bottom-3 right-3 z-20 h-9 w-9 items-center justify-center rounded-full border border-line bg-surface/95 text-ink-muted shadow-float backdrop-blur transition hover:border-brand hover:text-ink md:bottom-auto md:right-3.5 md:top-3.5 md:h-8 md:w-8`
                : `${expandedMap ? 'inline-flex' : 'hidden md:inline-flex'} absolute bottom-3 right-3 z-20 min-h-10 items-center justify-center gap-1.5 rounded-full border border-line bg-surface/95 px-4 py-1.5 text-xs font-bold text-ink shadow-float backdrop-blur transition hover:border-brand hover:text-brand md:bottom-auto md:right-3.5 md:top-3.5 md:min-h-8 md:px-3.5`
            }
          >
            {panelOpen ? (
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="m9 6 6 6-6 6" />
              </svg>
            ) : (
              <>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="m15 6-6 6 6 6" />
                </svg>
                <span>
                  {(() => {
                    const actual = items.length + myOnlyPins.filter((p) => p.pin.kind !== 'planned').length;
                    const planned = myOnlyPins.filter((p) => p.pin.kind === 'planned').length;
                    return planned > 0 ? `가본 곳 ${actual}곳 · 예정 ${planned}곳` : `가본 곳 ${actual}곳`;
                  })()}
                </span>
              </>
            )}
          </button>
        </>
      ) : null}
    </div>
  );
}
