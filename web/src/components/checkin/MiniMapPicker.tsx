'use client';
// 수동 입력 체크인 시 지도 위를 탭해 정확한 위경도를 지정하는 미니 지도 피커.
import { useRef } from 'react';
import { OSM_MAPS } from '@/data/osm-maps';
import type { MvpArea } from '@/types/api';

const MAP_W = 980;
const MAP_H = 600;

type Coords = { lat: number; lng: number };

function projectFromBbox(
  lat: number,
  lng: number,
  bbox: { south: number; west: number; north: number; east: number },
): [number, number] {
  const x = ((lng - bbox.west) / (bbox.east - bbox.west)) * MAP_W;
  const y = ((bbox.north - lat) / (bbox.north - bbox.south)) * MAP_H;
  return [x, y];
}

function unprojectFromBbox(
  x: number,
  y: number,
  bbox: { south: number; west: number; north: number; east: number },
): Coords {
  const lng = bbox.west + (x / MAP_W) * (bbox.east - bbox.west);
  const lat = bbox.north - (y / MAP_H) * (bbox.north - bbox.south);
  return {
    lat: Number(lat.toFixed(6)),
    lng: Number(lng.toFixed(6)),
  };
}

function ptsToAttr(pts: [number, number][]): string {
  return pts.map(([x, y]) => `${x},${y}`).join(' ');
}

export function MiniMapPicker({
  area,
  value,
  onChange,
}: {
  area: MvpArea;
  value: Coords | null;
  onChange: (coords: Coords | null) => void;
}) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const osm = OSM_MAPS[area];

  // 핵심 상권(coreBbox) 주변으로 보기 좋게 크롭한 viewBox 계산
  const vb = (() => {
    const core = osm.coreBbox;
    if (!core) return { x: 0, y: 0, w: MAP_W, h: MAP_H };
    const [x1, y1] = projectFromBbox(core.north, core.west, osm.bbox);
    const [x2, y2] = projectFromBbox(core.south, core.east, osm.bbox);
    const padX = (x2 - x1) * 0.12;
    const padY = (y2 - y1) * 0.12;
    const x = Math.max(0, x1 - padX);
    const y = Math.max(0, y1 - padY);
    const w = Math.min(MAP_W - x, x2 - x1 + padX * 2);
    const h = Math.min(MAP_H - y, y2 - y1 + padY * 2);
    return { x, y, w, h };
  })();

  const handleClick = (e: React.MouseEvent<SVGSVGElement>) => {
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const rx = (e.clientX - rect.left) / rect.width;
    const ry = (e.clientY - rect.top) / rect.height;
    const mx = vb.x + rx * vb.w;
    const my = vb.y + ry * vb.h;
    onChange(unprojectFromBbox(mx, my, osm.bbox));
  };

  const markerPos = value ? projectFromBbox(value.lat, value.lng, osm.bbox) : null;
  const strokeUnit = vb.w / 360;

  return (
    <div className="flex flex-col gap-1.5 rounded-xl border border-line bg-surface-2 p-2">
      <div className="flex items-center justify-between gap-2 px-0.5 text-[11px] text-ink-muted">
        <span>{value ? `선택됨: ${value.lat.toFixed(5)}, ${value.lng.toFixed(5)}` : '가게 위치를 지도에서 탭하세요'}</span>
        {value ? (
          <button
            type="button"
            className="font-semibold text-ink underline underline-offset-2"
            onClick={() => onChange(null)}
          >
            위치 초기화
          </button>
        ) : null}
      </div>
      <svg
        ref={svgRef}
        viewBox={`${vb.x} ${vb.y} ${vb.w} ${vb.h}`}
        className="aspect-[16/10] w-full cursor-crosshair touch-manipulation rounded-lg border border-line bg-[#f4f2ec]"
        onClick={handleClick}
        role="application"
        aria-label="가게 위치 직접 지정 지도"
      >
        {/* 공원·녹지 */}
        {osm.parks.map((p, i) => (
          <polygon key={`pk-${i}`} points={ptsToAttr(p.p)} fill="#dcecd7" stroke="none" />
        ))}
        {/* 하천·호수 */}
        {osm.waterPolys.map((w, i) => (
          <polygon key={`wp-${i}`} points={ptsToAttr(w.p)} fill="#cde4f5" stroke="none" />
        ))}
        {osm.waterways.map((w, i) => (
          <polyline
            key={`ww-${i}`}
            points={ptsToAttr(w.p)}
            fill="none"
            stroke="#cde4f5"
            strokeWidth={Math.max(strokeUnit * 3, 2)}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ))}
        {/* 건물 (핵심 영역 위주로 가볍게) */}
        {osm.buildings.slice(0, 1200).map((b, i) => (
          <polygon
            key={`bd-${i}`}
            points={ptsToAttr(b.p)}
            fill="#e5e0d5"
            stroke="#d4cec1"
            strokeWidth={strokeUnit * 0.35}
          />
        ))}
        {/* 도로 */}
        {osm.roads.map((r, i) => {
          const t = r.t ?? 3;
          if (t >= 5) return null;
          const sw = t === 1 ? strokeUnit * 4.2 : t === 2 ? strokeUnit * 2.8 : t === 3 ? strokeUnit * 1.5 : strokeUnit * 1.1;
          const stroke = t === 1 ? '#f5cf7a' : '#ffffff';
          return (
            <polyline
              key={`rd-${i}`}
              points={ptsToAttr(r.p)}
              fill="none"
              stroke={stroke}
              strokeWidth={sw}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          );
        })}
        {/* 지하철역 */}
        {osm.stations.map((s) => (
          <g key={`st-${s.name}`} transform={`translate(${s.x}, ${s.y})`}>
            <circle r={strokeUnit * 3.2} fill="#1d4ed8" stroke="#ffffff" strokeWidth={strokeUnit * 1.1} />
            <text
              y={-strokeUnit * 5.2}
              textAnchor="middle"
              fontSize={strokeUnit * 7.5}
              fontWeight={700}
              fill="#1e3a8a"
              stroke="#ffffff"
              strokeWidth={strokeUnit * 2}
              paintOrder="stroke"
            >
              {s.name}
            </text>
          </g>
        ))}
        {/* 선택한 핀 */}
        {markerPos ? (
          <g transform={`translate(${markerPos[0]}, ${markerPos[1]})`}>
            <circle r={strokeUnit * 7.5} fill="rgba(225,29,72,0.18)" />
            <circle r={strokeUnit * 4.2} fill="var(--accent, #e11d48)" stroke="#ffffff" strokeWidth={strokeUnit * 1.4} />
          </g>
        ) : null}
      </svg>
    </div>
  );
}
