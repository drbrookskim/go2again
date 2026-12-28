// 오프라인 OSM 도로 LineString 병합 스크립트 (B안)
// 같은 위계/속성(t, br, tn, lk, 폭)의 인접 분절 선분을 하나로 이어 붙여
// 이음새·꺾임 틈·겹침을 줄이고 렌더링 성능을 개선한다.
// 실행: node web/scripts/merge-osm-roads.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MAPS_DIR = path.resolve(__dirname, '../src/data/osm-maps');
const SNAP = 0.2; // 980x600 좌표계에서 동일 정점 판정 오차

function keyOfPt(pt) {
  return `${Math.round(pt[0] / SNAP)},${Math.round(pt[1] / SNAP)}`;
}

function ptsClose(a, b) {
  return Math.hypot(a[0] - b[0], a[1] - b[1]) <= SNAP * 1.6;
}

function dist(a, b) {
  return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

function styleKey(r) {
  const t = r.t ?? 3;
  const br = r.br === 1 ? 1 : 0;
  const tn = r.tn === 1 ? 1 : 0;
  const lk = r.lk === 1 ? 1 : 0;
  const w = r.w ? Math.round(r.w * 2) / 2 : 0;
  return `${t}|${br}|${tn}|${lk}|${w}`;
}

function unitVec(from, to) {
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  const len = Math.hypot(dx, dy);
  if (len < 1e-6) return [0, 0];
  return [dx / len, dy / len];
}

// 연속 중복 점 제거 + 거의 일직선인 중간 점만 가볍게 정리(교차점 끝점 보존)
function cleanupLine(pts) {
  const dedup = [];
  for (const pt of pts) {
    if (dedup.length === 0 || dist(dedup[dedup.length - 1], pt) >= 0.04) {
      dedup.push([Number(pt[0].toFixed(2)), Number(pt[1].toFixed(2))]);
    }
  }
  if (dedup.length <= 2) return dedup;
  const out = [dedup[0]];
  for (let i = 1; i < dedup.length - 1; i++) {
    const a = out[out.length - 1];
    const b = dedup[i];
    const c = dedup[i + 1];
    const abLen = dist(a, c);
    if (abLen < 1e-6) continue;
    const area2 = Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
    const perp = area2 / abLen;
    if (perp >= 0.035) out.push(b);
  }
  out.push(dedup[dedup.length - 1]);
  return out;
}

function mergeGroup(roads) {
  // 각 선분을 복사하고 양 끝점 인덱스 구축
  const segs = roads.map((r) => ({
    ...r,
    p: r.p.map((pt) => [pt[0], pt[1]]),
    alive: true,
  }));

  const adj = new Map(); // ptKey -> Set<segIndex>
  const addEnd = (idx, pt) => {
    const k = keyOfPt(pt);
    let set = adj.get(k);
    if (!set) {
      set = new Set();
      adj.set(k, set);
    }
    set.add(idx);
  };
  const removeEnds = (idx) => {
    const p = segs[idx].p;
    for (const pt of [p[0], p[p.length - 1]]) {
      const k = keyOfPt(pt);
      const set = adj.get(k);
      if (set) {
        set.delete(idx);
        if (set.size === 0) adj.delete(k);
      }
    }
  };

  for (let i = 0; i < segs.length; i++) {
    const p = segs[i].p;
    if (p.length < 2) {
      segs[i].alive = false;
      continue;
    }
    addEnd(i, p[0]);
    addEnd(i, p[p.length - 1]);
  }

  // 두 선분 a, b가 끝점 공유 시 이어 붙일 방향과 각도 점수 계산
  const scoreJoin = (aIdx, aEndIsTail, bIdx) => {
    const a = segs[aIdx];
    const b = segs[bIdx];
    if (!a.alive || !b.alive || aIdx === bIdx) return null;
    const ap = a.p;
    const bp = b.p;
    const joinPt = aEndIsTail ? ap[ap.length - 1] : ap[0];
    const bMatchHead = ptsClose(joinPt, bp[0]);
    const bMatchTail = ptsClose(joinPt, bp[bp.length - 1]);
    if (!bMatchHead && !bMatchTail) return null;

    // 이미 고리(closed loop)를 이루는 자기 자신 연결은 제외
    const aOther = aEndIsTail ? ap[0] : ap[ap.length - 1];
    const bOther = bMatchHead ? bp[bp.length - 1] : bp[0];
    if (ptsClose(aOther, bOther)) return null;

    // a의 진행 방향(접합점 바깥쪽을 향하는 벡터)과 b의 접합점 출발 방향 벡터
    const vA = aEndIsTail
      ? unitVec(ap[ap.length - 2], ap[ap.length - 1])
      : unitVec(ap[1], ap[0]);
    const vB = bMatchHead
      ? unitVec(bp[0], bp[1])
      : unitVec(bp[bp.length - 1], bp[bp.length - 2]);
    const dot = vA[0] * vB[0] + vA[1] * vB[1];
    const sameName = Boolean(a.n && b.n && a.n === b.n);
    // 같은 이름이면 더 공격적으로 연결, 다른 이름이면 직진성이 높을 때만 연결
    const minDot = sameName ? 0.15 : 0.72;
    return {
      bIdx,
      bMatchHead,
      dot,
      sameName,
      score: dot + (sameName ? 1.5 : 0),
      ok: dot >= minDot,
    };
  };

  let merges = 0;
  let changed = true;
  while (changed) {
    changed = false;
    for (let i = 0; i < segs.length; i++) {
      if (!segs[i].alive) continue;
      for (const aEndIsTail of [true, false]) {
        if (!segs[i].alive) break;
        const ap = segs[i].p;
        const joinPt = aEndIsTail ? ap[ap.length - 1] : ap[0];
        const k = keyOfPt(joinPt);
        const neighbors = adj.get(k);
        if (!neighbors || neighbors.size < 2) continue;

        const isDegree2 = neighbors.size === 2;
        let best = null;
        for (const nIdx of neighbors) {
          if (nIdx === i) continue;
          const cand = scoreJoin(i, aEndIsTail, nIdx);
          if (!cand) continue;
          // 2차 정점(막힌 중간 끊김)은 급커브가 아닌 이상 무조건 병합
          if (!cand.ok && !(isDegree2 && cand.dot >= -0.35)) continue;
          if (!best || cand.score > best.score) best = cand;
        }
        if (!best) continue;

        const b = segs[best.bIdx];
        removeEnds(i);
        removeEnds(best.bIdx);

        const bPts = best.bMatchHead ? b.p : [...b.p].reverse();
        if (aEndIsTail) {
          segs[i].p = [...segs[i].p, ...bPts.slice(1)];
        } else {
          segs[i].p = [...bPts.reverse(), ...segs[i].p.slice(1)];
        }
        if (!segs[i].n && b.n) segs[i].n = b.n;
        b.alive = false;
        addEnd(i, segs[i].p[0]);
        addEnd(i, segs[i].p[segs[i].p.length - 1]);
        merges++;
        changed = true;
      }
    }
  }

  return {
    merged: segs
      .filter((s) => s.alive && s.p.length >= 2)
      .map((s) => {
        const out = { p: cleanupLine(s.p) };
        if (s.n !== undefined) out.n = s.n;
        if (s.t !== undefined) out.t = s.t;
        if (s.br !== undefined) out.br = s.br;
        if (s.tn !== undefined) out.tn = s.tn;
        if (s.lk !== undefined) out.lk = s.lk;
        if (s.w !== undefined) out.w = s.w;
        return out;
      })
      .filter((s) => s.p.length >= 2),
    merges,
  };
}

function processFile(filePath) {
  const raw = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  if (!Array.isArray(raw.roads)) return null;

  const groups = new Map();
  for (const r of raw.roads) {
    const k = styleKey(r);
    let arr = groups.get(k);
    if (!arr) {
      arr = [];
      groups.set(k, arr);
    }
    arr.push(r);
  }

  const nextRoads = [];
  let totalMerges = 0;
  for (const arr of groups.values()) {
    const { merged, merges } = mergeGroup(arr);
    totalMerges += merges;
    nextRoads.push(...merged);
  }

  const before = raw.roads.length;
  const after = nextRoads.length;
  raw.roads = nextRoads;
  if (raw.counts) {
    raw.counts.roads = after;
    raw.counts.bridges = nextRoads.filter((r) => r.br === 1).length;
    raw.counts.tunnels = nextRoads.filter((r) => r.tn === 1).length;
  }

  fs.writeFileSync(filePath, JSON.stringify(raw));
  return { file: path.basename(filePath), before, after, totalMerges };
}

const files = fs
  .readdirSync(MAPS_DIR)
  .filter((f) => f.endsWith('.json') && f !== 'pois.json')
  .sort();

console.log('Merging adjacent OSM road LineStrings...');
for (const f of files) {
  const res = processFile(path.join(MAPS_DIR, f));
  if (res) {
    const pct = res.before > 0 ? ((1 - res.after / res.before) * 100).toFixed(1) : '0.0';
    console.log(`  ${res.file.padEnd(22)} ${String(res.before).padStart(6)} -> ${String(res.after).padStart(6)} (-${pct}%, ${res.totalMerges} merges)`);
  }
}
