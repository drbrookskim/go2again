// OpenStreetMap(Overpass API)에서 5개 MVP 상권의 고정밀 벡터 데이터를 내려받아
// 등방성(cos(lat) 보정) 980x600 좌표계 JSON으로 저장한다.
// 포함 요소: 전체 건물(최대 4,800개 + 용도 분류), 도로(위계·bridge·tunnel·link·lanes 기반 폭),
//           철도/지하철 노선, 하천/호수(폭 추정 포함), 공원/녹지(multipolygon 포함), 역, 주요 랜드마크, 도로명 라벨.
// 실행: node web/scripts/fetch-osm-maps.mjs [areaKey]
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT_DIR = resolve(__dirname, '../src/data/osm-maps');
const MAP_W = 980;
const MAP_H = 600;

const ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.openstreetmap.fr/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://lz4.overpass-api.de/api/interpreter',
  'https://z.overpass-api.de/api/interpreter',
];

// 각 상권 중심 좌표와 반경(미터) — 980:600 비율에 맞춰 가로를 넓게 설정
// coreHalfH/coreHalfW: 건물·골목·POI 고정밀 유지 영역(기존 상권 범위)
// macroHalfH/macroHalfW: 축소(1km 축척) 시 빈 여백 없이 보이는 광역 지도(간선도로·철도·한강/하천·공원·역) 영역
const MACRO_HALF_W = 4800;
const MACRO_HALF_H = 2939;
const AREAS = [
  {
    key: 'suwon_all',
    label: '수원 전체',
    lat: 37.274,
    lng: 127.015,
    coreHalfH: 6800,
    coreHalfW: 11107,
    macroHalfH: 6800,
    macroHalfW: 11107,
    cityWide: true,
  },
  { key: 'suwon', label: '수원 행궁·팔달', lat: 37.2802, lng: 127.0165, coreHalfH: 950, coreHalfW: 1550 },
  { key: 'suwon_station', label: '수원역', lat: 37.2658, lng: 126.9999, coreHalfH: 780, coreHalfW: 1274 },
  { key: 'suwon_samsung', label: '수원 삼성전자', lat: 37.2577, lng: 127.0529, coreHalfH: 1000, coreHalfW: 1633 },
  { key: 'suwon_gwonseon', label: '수원 권선시장', lat: 37.2561, lng: 127.0246, coreHalfH: 760, coreHalfW: 1241 },
  { key: 'suwon_ingye', label: '수원 인계', lat: 37.2672, lng: 127.0315, coreHalfH: 1080, coreHalfW: 1764 },
  { key: 'suwon_yeongtong', label: '수원 망포·영통', lat: 37.2483, lng: 127.0640, coreHalfH: 1010, coreHalfW: 1650 },
  { key: 'seongsu', label: '서울 성수', lat: 37.5446, lng: 127.0559, coreHalfH: 810, coreHalfW: 1323 },
  { key: 'yeonnam', label: '서울 연남', lat: 37.5618, lng: 126.9255, coreHalfH: 830, coreHalfW: 1356 },
  { key: 'euljiro', label: '서울 을지로', lat: 37.5665, lng: 126.9912, coreHalfH: 790, coreHalfW: 1290 },
];

function metersToBbox(lat, lng, halfH, halfW) {
  const mPerDegLat = 111320;
  const mPerDegLng = 111320 * Math.cos((lat * Math.PI) / 180);
  const dLat = halfH / mPerDegLat;
  const dLng = halfW / mPerDegLng;
  return {
    south: lat - dLat,
    north: lat + dLat,
    west: lng - dLng,
    east: lng + dLng,
  };
}

function makeProjector(bbox, decimals = 1) {
  const { south, north, west, east } = bbox;
  const spanX = east - west;
  const spanY = north - south;
  const f = 10 ** decimals;
  return (lat, lng) => [
    Math.round((((lng - west) / spanX) * MAP_W) * f) / f,
    Math.round((((north - lat) / spanY) * MAP_H) * f) / f,
  ];
}

function roundPt([x, y], decimals = 1) {
  const f = 10 ** decimals;
  return [Math.round(x * f) / f, Math.round(y * f) / f];
}

function polyArea(pts) {
  let sum = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x1, y1] = pts[i];
    const [x2, y2] = pts[(i + 1) % pts.length];
    sum += x1 * y2 - x2 * y1;
  }
  return Math.abs(sum) / 2;
}

function polyCentroid(pts) {
  let sx = 0;
  let sy = 0;
  for (const [x, y] of pts) {
    sx += x;
    sy += y;
  }
  return [Number((sx / pts.length).toFixed(1)), Number((sy / pts.length).toFixed(1))];
}

// Ramer-Douglas-Peucker 단순화: 직각 모서리는 유지하면서 직선상 중복점만 제거해 정확도·용량 동시 개선
function perpDist(p, a, b) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(p[0] - a[0], p[1] - a[1]);
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / lenSq));
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
}

function rdpSimplify(pts, eps) {
  if (pts.length <= 2) return pts;
  let maxDist = 0;
  let idx = 0;
  const end = pts.length - 1;
  for (let i = 1; i < end; i++) {
    const d = perpDist(pts[i], pts[0], pts[end]);
    if (d > maxDist) {
      maxDist = d;
      idx = i;
    }
  }
  if (maxDist > eps) {
    const left = rdpSimplify(pts.slice(0, idx + 1), eps);
    const right = rdpSimplify(pts.slice(idx), eps);
    return left.slice(0, -1).concat(right);
  }
  return [pts[0], pts[end]];
}

function parseBuildingHeight(tags) {
  if (tags.height) {
    const m = String(tags.height).match(/[\d.]+/);
    if (m) {
      const meters = Number(m[0]);
      if (Number.isFinite(meters) && meters > 1 && meters < 300) {
        return Math.round(Math.min(72, Math.max(5, meters * 0.9)));
      }
    }
  }
  if (tags['building:levels']) {
    const m = String(tags['building:levels']).match(/[\d.]+/);
    if (m) {
      const lv = Number(m[0]);
      if (Number.isFinite(lv) && lv > 0 && lv < 100) {
        return Math.round(Math.min(72, Math.max(5, lv * 3.1)));
      }
    }
  }
  const bType = tags.building ?? '';
  if (bType === 'apartments') return 32;
  if (bType === 'office' || bType === 'commercial') return 26;
  if (bType === 'school' || bType === 'university' || bType === 'hospital') return 18;
  if (bType === 'house' || bType === 'detached' || bType === 'residential') return 9;
  if (bType === 'retail' || bType === 'yes') return 12;
  return 11;
}

function classifyBuilding(tags) {
  const b = (tags.building ?? '').toLowerCase();
  const a = (tags.amenity ?? '').toLowerCase();
  if (b === 'school' || b === 'kindergarten' || b === 'university' || b === 'college' || a === 'school' || a === 'university' || a === 'college') return 'sch';
  if (b === 'hospital' || b === 'clinic' || a === 'hospital' || a === 'clinic') return 'hos';
  if (b === 'apartments' || b === 'dormitory') return 'apt';
  if (b === 'public' || b === 'civic' || b === 'government' || b === 'townhall' || a === 'townhall' || a === 'library' || a === 'courthouse' || a === 'police' || a === 'fire_station' || a === 'community_centre') return 'pub';
  if (b === 'commercial' || b === 'retail' || b === 'office' || b === 'supermarket') return 'com';
  return undefined;
}

function roadTier(hw) {
  if (hw === 'motorway' || hw === 'trunk' || hw === 'primary' || hw === 'motorway_link' || hw === 'trunk_link' || hw === 'primary_link') return 1;
  if (hw === 'secondary' || hw === 'tertiary' || hw === 'secondary_link' || hw === 'tertiary_link') return 2;
  if (hw === 'pedestrian' || hw === 'living_street') return 4;
  if (hw === 'service') return 5;
  return 3;
}

function parseRoadWidthMeters(tags, tier, isLink) {
  if (tags.width) {
    const m = String(tags.width).match(/[\d.]+/);
    if (m) {
      const w = Number(m[0]);
      if (Number.isFinite(w) && w >= 2 && w <= 60) return Number(w.toFixed(1));
    }
  }
  if (tags.lanes) {
    const m = String(tags.lanes).match(/[\d.]+/);
    if (m) {
      const lanes = Number(m[0]);
      if (Number.isFinite(lanes) && lanes >= 1 && lanes <= 14) {
        return Number((lanes * (tier === 1 ? 3.4 : 3.1)).toFixed(1));
      }
    }
  }
  if (isLink) return tier === 1 ? 6.5 : 5.2;
  return undefined;
}

function parseWaterwayWidth(tags) {
  if (tags.width) {
    const m = String(tags.width).match(/[\d.]+/);
    if (m) {
      const w = Number(m[0]);
      if (Number.isFinite(w) && w >= 1 && w <= 250) return Number(w.toFixed(1));
    }
  }
  if (tags.waterway === 'river') return 28;
  if (tags.waterway === 'canal') return 16;
  return 10;
}

function buildCoreQuery(bbox, cityWide = false) {
  const s = bbox.south.toFixed(6);
  const w = bbox.west.toFixed(6);
  const n = bbox.north.toFixed(6);
  const e = bbox.east.toFixed(6);
  if (cityWide) {
    return `[out:json][timeout:90];
(
  way["highway"~"^(unclassified|residential|living_street|pedestrian)$"](${s},${w},${n},${e});
);
out geom qt;`;
  }
  return `[out:json][timeout:60];
(
  way["building"](${s},${w},${n},${e});
  way["highway"~"^(unclassified|residential|living_street|pedestrian|service)$"](${s},${w},${n},${e});
  node["amenity"~"^(restaurant|cafe|bar|pub|fast_food|bakery|ice_cream)$"]["name"](${s},${w},${n},${e});
);
out geom qt;`;
}

function buildCityBuildingsQuery(bbox) {
  const s = bbox.south.toFixed(6);
  const w = bbox.west.toFixed(6);
  const n = bbox.north.toFixed(6);
  const e = bbox.east.toFixed(6);
  return `[out:json][timeout:90];
(
  way["building"~"^(apartments|commercial|retail|office|school|university|college|hospital|clinic|public|civic|government|townhall|supermarket|dormitory)$"](${s},${w},${n},${e});
);
out geom qt;`;
}

function buildMacroQuery(bbox) {
  const s = bbox.south.toFixed(6);
  const w = bbox.west.toFixed(6);
  const n = bbox.north.toFixed(6);
  const e = bbox.east.toFixed(6);
  return `[out:json][timeout:60];
(
  way["highway"~"^(motorway|trunk|primary|secondary|tertiary|motorway_link|trunk_link|primary_link|secondary_link|tertiary_link)$"](${s},${w},${n},${e});
  way["railway"~"^(rail|subway|light_rail)$"](${s},${w},${n},${e});
  way["waterway"~"^(river|stream|canal)$"](${s},${w},${n},${e});
  way["natural"="water"](${s},${w},${n},${e});
  way["leisure"="park"](${s},${w},${n},${e});
  way["landuse"~"^(grass|forest|recreation_ground)$"](${s},${w},${n},${e});
  way["natural"="wood"](${s},${w},${n},${e});
  relation["natural"="water"]["type"="multipolygon"](${s},${w},${n},${e});
  relation["leisure"="park"]["type"="multipolygon"](${s},${w},${n},${e});
  way["amenity"~"^(school|university|hospital|library|townhall|marketplace)$"](${s},${w},${n},${e});
  node["railway"="station"](${s},${w},${n},${e});
  node["station"="subway"](${s},${w},${n},${e});
  node["place"~"^(neighbourhood|suburb|quarter)$"]["name"](${s},${w},${n},${e});
);
out geom qt;`;
}

async function fetchOverpass(query) {
  let lastErr = null;
  for (let round = 0; round < 2; round++) {
    for (const url of ENDPOINTS) {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 50000);
        const res = await fetch(url, {
          method: 'POST',
          signal: controller.signal,
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
            'User-Agent': 'a-go-to-place-osm-loader/2.0',
          },
          body: `data=${encodeURIComponent(query)}`,
        });
        clearTimeout(timer);
        if (!res.ok) {
          lastErr = new Error(`${url} -> HTTP ${res.status}`);
          continue;
        }
        return await res.json();
      } catch (err) {
        lastErr = err;
      }
    }
    await new Promise((r) => setTimeout(r, 2000));
  }
  throw lastErr ?? new Error('All Overpass endpoints failed');
}

function extractOuterRings(rel, project) {
  const rings = [];
  if (!Array.isArray(rel.members)) return rings;
  for (const mem of rel.members) {
    if (mem.type !== 'way' || mem.role !== 'outer' || !Array.isArray(mem.geometry) || mem.geometry.length < 3) continue;
    const rawPts = mem.geometry.map((g) => roundPt(project(g.lat, g.lon)));
    const pts = rdpSimplify(rawPts, 0.9);
    if (pts.length > 3 && pts[0][0] === pts[pts.length - 1][0] && pts[0][1] === pts[pts.length - 1][1]) {
      pts.pop();
    }
    if (pts.length >= 3 && polyArea(pts) >= 50) rings.push(pts);
  }
  return rings;
}

function isInsideViewport([x, y], pad = 28) {
  return x >= pad && x <= MAP_W - pad && y >= pad && y <= MAP_H - pad;
}

function convertOsmToMap(areaCfg, bbox, coreBbox, osmJson) {
  // 광역(suwon_all, 폭 ~22km)에서는 0.1 단위=2.3m 격자라 아파트 모서리가 일그러지므로 소수 둘째 자리(0.23m 정밀도) 사용
  const coordDecimals = areaCfg.cityWide ? 2 : 1;
  const project = makeProjector(bbox, coordDecimals);
  const macroHalfW = areaCfg.macroHalfW ?? MACRO_HALF_W;
  const scaleRatio = macroHalfW / areaCfg.coreHalfW;
  const minBuildingArea = areaCfg.cityWide ? 0.12 : 5 / (scaleRatio * scaleRatio);
  const minNamedBuildingArea = areaCfg.cityWide ? 2.5 : 300 / (scaleRatio * scaleRatio);
  const minLandmarkArea = areaCfg.cityWide ? 2 : 220 / (scaleRatio * scaleRatio);
  const minAmenityArea = areaCfg.cityWide ? 2 : 180 / (scaleRatio * scaleRatio);
  const minParkArea = areaCfg.cityWide ? 8 : 22;
  const minParkLandmarkArea = areaCfg.cityWide ? 90 : 260;
  const minWaterArea = areaCfg.cityWide ? 6 : 16;
  const minStreetGap = areaCfg.cityWide ? 42 : 52;
  const minLandmarkGap = areaCfg.cityWide ? 32 : 40;
  // 50m 확대에서도 아파트(ㄱ·ㄷ·Y자) 직각 모서리가 무너지지 않도록 정밀 tolerance 적용
  const buildingEps = areaCfg.cityWide ? 0.04 : Number(Math.max(0.12, 0.45 / scaleRatio).toFixed(2));
  const localRoadEps = areaCfg.cityWide ? 0.08 : Number(Math.max(0.2, 0.7 / scaleRatio).toFixed(2));
  const coreZoom = Number(scaleRatio.toFixed(2));
  const buildings = [];
  const roads = [];
  const railways = [];
  const waterways = [];
  const waterPolys = [];
  const parks = [];
  const stations = [];
  const districts = [];
  const landmarks = [];
  const pois = [];
  const stationSeen = new Set();
  const districtSeen = new Set();
  const landmarkSeen = new Set();
  const poiSeen = new Set();
  const roadNameCounts = new Map();

  const mapPoiCategory = (amenity) => {
    if (amenity === 'cafe') return '카페';
    if (amenity === 'bakery') return '베이커리';
    if (amenity === 'bar' || amenity === 'pub') return '주점';
    if (amenity === 'fast_food') return '분식';
    if (amenity === 'ice_cream') return '디저트';
    return '한식';
  };

  const pushLandmark = (name, k, pts) => {
    if (!name || landmarkSeen.has(name) || name.length > 18) return;
    const [x, y] = polyCentroid(pts);
    if (!isInsideViewport([x, y], 36)) return;
    landmarkSeen.add(name);
    landmarks.push({ name, k, x, y });
  };

  for (const el of osmJson.elements ?? []) {
    const tags = el.tags ?? {};
    if (el.type === 'node' && (tags.railway === 'station' || tags.station === 'subway')) {
      const name = (tags['name:ko'] || tags.name || '').trim();
      if (!name || stationSeen.has(name)) continue;
      const [x, y] = project(el.lat, el.lon);
      if (!isInsideViewport([x, y], 8)) continue;
      stationSeen.add(name);
      stations.push({ name, x, y });
      continue;
    }

    if (el.type === 'node' && (tags.place === 'neighbourhood' || tags.place === 'suburb' || tags.place === 'quarter')) {
      const name = (tags['name:ko'] || tags.name || '').trim();
      if (!name || name.length > 16 || districtSeen.has(name)) continue;
      const [x, y] = project(el.lat, el.lon);
      if (!isInsideViewport([x, y], 16)) continue;
      districtSeen.add(name);
      districts.push({ name, x, y, p: tags.place === 'suburb' ? 1 : tags.place === 'quarter' ? 2 : 3 });
      continue;
    }

    if (el.type === 'node' && tags.amenity) {
      const name = (tags['name:ko'] || tags.name || '').trim();
      if (!name || name.length > 50) continue;
      const key = `${name.toLowerCase()}|${el.lat.toFixed(4)}|${el.lon.toFixed(4)}`;
      if (poiSeen.has(key)) continue;
      poiSeen.add(key);
      pois.push({
        n: name,
        c: mapPoiCategory(tags.amenity),
        lat: Number(el.lat.toFixed(6)),
        lng: Number(el.lon.toFixed(6)),
      });
      continue;
    }

    if (el.type === 'relation') {
      const rings = extractOuterRings(el, project);
      const name = (tags['name:ko'] || tags.name || '').trim() || undefined;
      if (tags.natural === 'water') {
        for (const p of rings) waterPolys.push({ n: name, p });
      } else if (tags.leisure === 'park') {
        for (const p of rings) {
          parks.push({ n: name, p });
          if (name && polyArea(p) >= 900) pushLandmark(name, 'park', p);
        }
      }
      continue;
    }

    if (el.type !== 'way' || !Array.isArray(el.geometry) || el.geometry.length < 2) continue;
    const rawPts = el.geometry.map((g) => roundPt(project(g.lat, g.lon), coordDecimals));

    if (tags.amenity && rawPts.length >= 4 && !tags.building) {
      const a = tags.amenity;
      const name = (tags['name:ko'] || tags.name || '').trim();
      const k =
        a === 'school' ? 'sch'
        : a === 'university' ? 'uni'
        : a === 'hospital' ? 'hos'
        : a === 'marketplace' ? 'mkt'
        : a === 'library' || a === 'townhall' ? 'pub'
        : null;
      if (k && name && polyArea(rawPts) >= minAmenityArea) {
        pushLandmark(name, k, rawPts);
      }
    }

    if (tags.building) {
      if (rawPts.length < 4) continue;
      // 24개 이하 꼭짓점의 아파트/건물은 직각 형태 보존을 위해 원본 좌표 유지 (단순화로 깨지는 현상 방지)
      const pts = areaCfg.cityWide && rawPts.length <= 24 ? rawPts.slice() : rdpSimplify(rawPts, buildingEps);
      if (pts.length > 3 && pts[0][0] === pts[pts.length - 1][0] && pts[0][1] === pts[pts.length - 1][1]) {
        pts.pop();
      }
      if (pts.length < 3) continue;
      const area = polyArea(pts);
      if (area < minBuildingArea) continue;
      const bh = parseBuildingHeight(tags);
      const k = classifyBuilding(tags);
      const name = (tags['name:ko'] || tags.name || '').trim() || undefined;
      buildings.push({
        h: bh,
        ...(k ? { k } : {}),
        ...(name && (k === 'sch' || k === 'hos' || k === 'pub' || area >= minNamedBuildingArea) ? { n: name } : {}),
        p: pts,
      });
      if (name && area >= minLandmarkArea) {
        if (k === 'sch') pushLandmark(name, 'sch', pts);
        else if (k === 'hos') pushLandmark(name, 'hos', pts);
        else if (k === 'pub') pushLandmark(name, 'pub', pts);
      }
      continue;
    }

    if (tags.highway) {
      const hw = tags.highway;
      // 주차장 내부 통로나 진입로는 제외해 노이즈 방지
      if (hw === 'service' && (tags.service === 'parking_aisle' || tags.service === 'driveway')) continue;
      const tier = roadTier(hw);
      const pts = rdpSimplify(rawPts, tier >= 3 ? localRoadEps : 0.7);
      if (pts.length < 2) continue;
      const isLink = hw.endsWith('_link');
      const layerNum = Number(tags.layer);
      const isBridge =
        tags.bridge === 'yes' ||
        tags.bridge === 'viaduct' ||
        tags.bridge === 'cantilever' ||
        tags.man_made === 'bridge' ||
        (Number.isFinite(layerNum) && layerNum > 0);
      const isTunnel =
        tags.tunnel === 'yes' ||
        tags.tunnel === 'building_passage' ||
        tags.tunnel === 'covered' ||
        (Number.isFinite(layerNum) && layerNum < 0);
      const widthM = parseRoadWidthMeters(tags, tier, isLink);
      const name = (tags['name:ko'] || tags.name || '').trim() || undefined;
      if (name && tier <= 2) {
        roadNameCounts.set(name, (roadNameCounts.get(name) ?? 0) + 1);
      }
      roads.push({
        t: tier,
        ...(isBridge ? { br: 1 } : {}),
        ...(isTunnel ? { tn: 1 } : {}),
        ...(isLink ? { lk: 1 } : {}),
        ...(widthM ? { w: widthM } : {}),
        ...(name ? { n: name } : {}),
        p: pts,
      });
      continue;
    }

    if (tags.railway) {
      const pts = rdpSimplify(rawPts, 0.9);
      if (pts.length < 2) continue;
      const isTunnel = tags.tunnel === 'yes' || Number(tags.layer) < 0;
      const isBridge = tags.bridge === 'yes' || Number(tags.layer) > 0;
      railways.push({
        t: tags.railway === 'subway' ? 1 : 2,
        ...(isTunnel ? { tn: 1 } : {}),
        ...(isBridge ? { br: 1 } : {}),
        ...(tags['name:ko'] || tags.name ? { n: (tags['name:ko'] || tags.name).trim() } : {}),
        p: pts,
      });
      continue;
    }

    if (tags.waterway) {
      const pts = rdpSimplify(rawPts, 0.85);
      if (pts.length < 2) continue;
      waterways.push({
        ...(tags['name:ko'] || tags.name ? { n: (tags['name:ko'] || tags.name).trim() } : {}),
        w: parseWaterwayWidth(tags),
        p: pts,
      });
      continue;
    }

    if (tags.natural === 'water') {
      const pts = rdpSimplify(rawPts, 0.85);
      if (pts.length > 3 && pts[0][0] === pts[pts.length - 1][0] && pts[0][1] === pts[pts.length - 1][1]) {
        pts.pop();
      }
      if (pts.length >= 3 && polyArea(pts) >= minWaterArea) {
        waterPolys.push({ n: (tags['name:ko'] || tags.name || '').trim() || undefined, p: pts });
      }
      continue;
    }

    if (tags.leisure === 'park' || tags.landuse || tags.natural === 'wood') {
      const pts = rdpSimplify(rawPts, 0.9);
      if (pts.length > 3 && pts[0][0] === pts[pts.length - 1][0] && pts[0][1] === pts[pts.length - 1][1]) {
        pts.pop();
      }
      if (pts.length >= 3 && polyArea(pts) >= minParkArea) {
        const name = (tags['name:ko'] || tags.name || '').trim() || undefined;
        parks.push({ n: name, p: pts });
        if (name && polyArea(pts) >= minParkLandmarkArea) pushLandmark(name, 'park', pts);
      }
    }
  }

  // 도로명 라벨(가장 긴 직선 구간 중앙에 각도 맞춰 배치, 중복 제거, 최소 거리 확보)
  const streetLabels = [];
  const labelSeen = new Set();
  const candidates = roads
    .filter((r) => r.n && (r.t ?? 3) <= 2 && !r.lk && r.p.length >= 2)
    .sort((a, b) => (a.t ?? 3) - (b.t ?? 3) || b.p.length - a.p.length);
  for (const r of candidates) {
    if (!r.n || labelSeen.has(r.n)) continue;
    let bestSeg = null;
    let bestLen = -1;
    for (let k = 1; k < r.p.length; k++) {
      const p0 = r.p[k - 1];
      const p1 = r.p[k];
      const mx = (p0[0] + p1[0]) / 2;
      const my = (p0[1] + p1[1]) / 2;
      if (!isInsideViewport([mx, my], 46)) continue;
      const segLen = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
      if (segLen > bestLen) {
        bestLen = segLen;
        bestSeg = { p0, p1, mx, my };
      }
    }
    if (!bestSeg) continue;
    const tooClose = streetLabels.some((sl) => Math.hypot(sl.x - bestSeg.mx, sl.y - bestSeg.my) < minStreetGap);
    if (tooClose) continue;
    let angle = (Math.atan2(bestSeg.p1[1] - bestSeg.p0[1], bestSeg.p1[0] - bestSeg.p0[0]) * 180) / Math.PI;
    if (angle > 90) angle -= 180;
    if (angle < -90) angle += 180;
    labelSeen.add(r.n);
    streetLabels.push({
      name: r.n,
      x: Number(bestSeg.mx.toFixed(1)),
      y: Number(bestSeg.my.toFixed(1)),
      t: r.t,
      angle: Number(angle.toFixed(1)),
    });
    if (streetLabels.length >= 28) break;
  }

  // 건물: 화면 내부 + 주요 시설 우선, 상한 8,000개로 확장해 전 상권 100% 실제 건물 보존
  buildings.sort((a, b) => {
    const aPri = a.k === 'sch' || a.k === 'hos' || a.k === 'pub' ? 1 : 0;
    const bPri = b.k === 'sch' || b.k === 'hos' || b.k === 'pub' ? 1 : 0;
    if (aPri !== bPri) return bPri - aPri;
    return polyArea(b.p) - polyArea(a.p);
  });
  const trimmedBuildings = buildings.slice(0, 8000);

  // 지명(행정동) 정리: 상위 행정단위(suburb > quarter > neighbourhood) 우선, 근접 중복 제거
  districts.sort((a, b) => a.p - b.p);
  const dedupedDistricts = [];
  const districtGap = areaCfg.cityWide ? 24 : 36;
  const districtLimit = areaCfg.cityWide ? 64 : 24;
  for (const d of districts) {
    if (dedupedDistricts.some((prev) => Math.hypot(prev.x - d.x, prev.y - d.y) < districtGap)) continue;
    dedupedDistricts.push({ name: d.name, x: d.x, y: d.y });
    if (dedupedDistricts.length >= districtLimit) break;
  }

  // 랜드마크 정리 (서로 너무 가까운 라벨 중복 제거)
  const dedupedLandmarks = [];
  const landmarkLimit = areaCfg.cityWide ? 56 : 32;
  for (const lm of landmarks) {
    if (dedupedLandmarks.some((prev) => Math.hypot(prev.x - lm.x, prev.y - lm.y) < minLandmarkGap)) continue;
    dedupedLandmarks.push(lm);
    if (dedupedLandmarks.length >= landmarkLimit) break;
  }

  const bridgeCount = roads.filter((r) => r.br === 1).length;
  const tunnelCount = roads.filter((r) => r.tn === 1).length;

  return {
    area: areaCfg.key,
    label: areaCfg.label,
    source: 'OpenStreetMap (ODbL)',
    fetchedAt: new Date().toISOString().slice(0, 10),
    bbox: {
      south: Number(bbox.south.toFixed(6)),
      west: Number(bbox.west.toFixed(6)),
      north: Number(bbox.north.toFixed(6)),
      east: Number(bbox.east.toFixed(6)),
    },
    coreBbox: {
      south: Number(coreBbox.south.toFixed(6)),
      west: Number(coreBbox.west.toFixed(6)),
      north: Number(coreBbox.north.toFixed(6)),
      east: Number(coreBbox.east.toFixed(6)),
    },
    coreZoom,
    size: [MAP_W, MAP_H],
    counts: {
      buildings: trimmedBuildings.length,
      buildingsTotal: buildings.length,
      roads: roads.length,
      bridges: bridgeCount,
      tunnels: tunnelCount,
      railways: railways.length,
      waterways: waterways.length,
      waterPolys: waterPolys.length,
      parks: parks.length,
      stations: stations.length,
      districts: dedupedDistricts.length,
      landmarks: dedupedLandmarks.length,
    },
    parks,
    waterPolys,
    waterways,
    railways,
    roads,
    buildings: trimmedBuildings,
    stations,
    districts: dedupedDistricts,
    streetLabels,
    landmarks: dedupedLandmarks,
    _pois: pois,
  };
}

async function main() {
  mkdirSync(OUT_DIR, { recursive: true });
  const only = process.argv[2];
  const targets = only ? AREAS.filter((a) => a.key === only) : AREAS;
  if (targets.length === 0) throw new Error(`Unknown area: ${only}`);
  const allPois = {};
  for (const cfg of targets) {
    const coreBbox = metersToBbox(cfg.lat, cfg.lng, cfg.coreHalfH, cfg.coreHalfW);
    const bbox = metersToBbox(cfg.lat, cfg.lng, cfg.macroHalfH ?? MACRO_HALF_H, cfg.macroHalfW ?? MACRO_HALF_W);
    console.log(`[OSM] Fetching ${cfg.key} (${cfg.label}) ${cfg.cityWide ? 'city-wide' : 'core + macro'}...`);
    const macroJson = await fetchOverpass(buildMacroQuery(bbox));
    const coreJson = await fetchOverpass(buildCoreQuery(coreBbox, Boolean(cfg.cityWide)));
    const extraElements = [];
    if (cfg.cityWide) {
      const midLat = (bbox.south + bbox.north) / 2;
      const midLng = (bbox.west + bbox.east) / 2;
      const tiles = [
        { south: bbox.south, north: midLat, west: bbox.west, east: midLng },
        { south: bbox.south, north: midLat, west: midLng, east: bbox.east },
        { south: midLat, north: bbox.north, west: bbox.west, east: midLng },
        { south: midLat, north: bbox.north, west: midLng, east: bbox.east },
      ];
      for (let i = 0; i < tiles.length; i++) {
        console.log(`[OSM] Fetching ${cfg.key} major buildings tile ${i + 1}/4...`);
        const tileJson = await fetchOverpass(buildCityBuildingsQuery(tiles[i]));
        extraElements.push(...(tileJson.elements ?? []));
      }
    }
    const seen = new Set();
    const elements = [];
    for (const el of [...(macroJson.elements ?? []), ...(coreJson.elements ?? []), ...extraElements]) {
      const k = `${el.type}:${el.id}`;
      if (seen.has(k)) continue;
      seen.add(k);
      elements.push(el);
    }
    const data = convertOsmToMap(cfg, bbox, coreBbox, { elements });
    allPois[cfg.key] = data._pois;
    delete data._pois;
    const outPath = resolve(OUT_DIR, `${cfg.key}.json`);
    const text = JSON.stringify(data);
    writeFileSync(outPath, text, 'utf8');
    const kb = (Buffer.byteLength(text, 'utf8') / 1024).toFixed(1);
    console.log(`[OSM] Saved ${cfg.key}.json (${kb} KB) [coreZoom: ${data.coreZoom}, POIs: ${allPois[cfg.key].length}]`, data.counts);
  }
  const poiPath = resolve(OUT_DIR, 'pois.json');
  const existingPois = only && existsSync(poiPath) ? JSON.parse(readFileSync(poiPath, 'utf8')) : {};
  const mergedPois = { ...existingPois, ...allPois };
  const poiText = JSON.stringify(mergedPois);
  writeFileSync(poiPath, poiText, 'utf8');
  console.log(`[OSM] Saved pois.json (${(Buffer.byteLength(poiText, 'utf8') / 1024).toFixed(1)} KB)`);
}

main().catch((err) => {
  console.error('[OSM] FAILED:', err);
  process.exit(1);
});
