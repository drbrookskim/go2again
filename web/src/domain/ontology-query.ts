// 대규모 온톨로지(수백 명 × 수백 곳) 대응: Top-K 국소 서브그래프 슬라이서 & 매크로 클러스터 집계
// - 전체 그래프를 한 번에 그리지 않고, 질문/검색/서클/동네/상황 기준으로
//   상위 K개 맛집 + 핵심 지인 M명만 추출해 화면 복잡도를 항상 O(1)로 유지한다.
import {
  type OntologyEdge,
  type OntologyGraph,
  type OntologyNode,
  type PersonNode,
  type PlaceNode,
  type PlaceTier,
} from './ontology';

export type OntologyQuery = {
  search?: string;
  circle?: string | null;
  friendId?: string | null;
  area?: string | null;
  occasion?: string | null;
  lens?: 'all' | 'shared' | 'solo' | 'planned' | 'next';
  maxPlaces?: number;
  offset?: number;
  maxFriends?: number;
};

export type ScoredPlace = {
  node: PlaceNode;
  synergy: number;
  reasons: string[];
  rank: number;
};

export type SubgraphSlice = {
  totalMatchedPlaces: number;
  totalMatchedFriends: number;
  places: ScoredPlace[];
  friends: PersonNode[];
  me: PersonNode | null;
  nodes: OntologyNode[];
  edges: OntologyEdge[];
};

export type MacroCluster = {
  key: string;
  kind: 'area' | 'circle';
  label: string;
  placeCount: number;
  sharedCount: number;
  friendCount: number;
  totalVisits: number;
  topPlaceNames: string[];
};

const TIER_BASE_SCORE: Record<PlaceTier, number> = {
  hub: 48,
  shared: 36,
  friend: 24,
  solo: 18,
  planned: 8,
};

/**
 * 대규모 온톨로지 그래프에서 질문(Query)에 맞는 상위 K개 맛집 + 관련 핵심 지인만 잘라낸다.
 */
export function queryTopKSubgraph(graph: OntologyGraph, q: OntologyQuery = {}): SubgraphSlice {
  const maxPlaces = q.maxPlaces ?? 12;
  const offset = Math.max(0, q.offset ?? 0);
  const maxFriends = q.maxFriends ?? 6;
  const keyword = (q.search ?? '').trim().toLowerCase();

  const me = graph.nodes.find((n): n is PersonNode => n.kind === 'person' && n.props.isMe) ?? null;
  const allFriends = graph.nodes.filter((n): n is PersonNode => n.kind === 'person' && !n.props.isMe);
  const friendById = new Map(allFriends.map((f) => [f.props.userId, f]));

  const circleFriendIds = q.circle
    ? new Set(allFriends.filter((f) => f.props.circle === q.circle).map((f) => f.props.userId))
    : null;

  const allPlaces = graph.nodes.filter((n): n is PlaceNode => n.kind === 'place');
  const matched: Array<{ node: PlaceNode; synergy: number; reasons: string[] }> = [];

  for (const pl of allPlaces) {
    const p = pl.props;

    // 1) 관점(Lens) 필터
    if (q.lens === 'shared' && p.tier !== 'shared' && p.tier !== 'hub') continue;
    if (q.lens === 'solo' && p.tier !== 'solo') continue;
    if (q.lens === 'planned' && p.tier !== 'planned') continue;
    if (q.lens === 'next' && p.nextGoToScore <= 0) continue;

    // 2) 동네 / 상황 필터
    if (q.area && p.area !== q.area) continue;
    if (q.occasion && !p.occasions.includes(q.occasion)) continue;

    // 3) 특정 지인 / 서클 필터
    if (q.friendId && !p.friendTaggers.some((f) => f.userId === q.friendId)) continue;
    if (circleFriendIds && !p.friendTaggers.some((f) => circleFriendIds.has(f.userId))) continue;

    // 4) 텍스트 검색 (상호명 · 동네 · 음식 범주 · 상황 · 메모 · 지인명)
    if (keyword) {
      const hay = [
        pl.label,
        p.areaLabel,
        p.category,
        ...p.occasions,
        p.myMemo ?? '',
        ...p.friendTaggers.map((f) => `${f.name} ${f.memo ?? ''}`),
      ]
        .join(' ')
        .toLowerCase();
      if (!hay.includes(keyword)) continue;
    }

    // 5) 시너지 점수 계산
    let synergy = TIER_BASE_SCORE[p.tier] + Math.min(28, p.totalTaggers * 5) + Math.min(20, p.totalVisits * 1.5);
    const reasons: string[] = [];

    if (q.friendId) {
      const ft = p.friendTaggers.find((f) => f.userId === q.friendId);
      if (ft) {
        synergy += ft.visitCount * 10 + (p.myTagged ? 20 : 12);
        reasons.push(p.myTagged ? `${ft.name}님과 공동` : `${ft.name}님 ${ft.visitCount}회 추천`);
      }
    } else if (circleFriendIds) {
      const inCircle = p.friendTaggers.filter((f) => circleFriendIds.has(f.userId));
      synergy += inCircle.length * 10;
      reasons.push(`${q.circle} ${inCircle.length}명 인정`);
    } else if (p.tier === 'hub' || p.tier === 'shared') {
      reasons.push(`공동 ${p.totalTaggers}명 인정`);
    } else if (p.tier === 'friend') {
      reasons.push(`지인 ${p.friendTaggers.length}명 추천`);
    }

    if (q.area) reasons.push(p.areaLabel.replace(/^수원\s+/, ''));
    if (q.occasion) reasons.push(`#${q.occasion}`);

    matched.push({ node: pl, synergy: Math.min(99, Math.round(synergy)), reasons });
  }

  matched.sort(
    (a, b) =>
      b.synergy - a.synergy ||
      b.node.props.totalTaggers - a.node.props.totalTaggers ||
      b.node.props.totalVisits - a.node.props.totalVisits,
  );

  const safeOffset = offset < matched.length ? offset : 0;
  const topPlaces: ScoredPlace[] = matched.slice(safeOffset, safeOffset + maxPlaces).map((m, idx) => ({
    ...m,
    rank: safeOffset + idx + 1,
  }));

  // 상위 K개 맛집에 가장 강하게 연결된 핵심 지인 M명 선별
  const friendScore = new Map<string, number>();
  for (const tp of topPlaces) {
    for (const ft of tp.node.props.friendTaggers) {
      if (circleFriendIds && !circleFriendIds.has(ft.userId)) continue;
      const baseAff = friendById.get(ft.userId)?.props.tasteAffinity ?? 0;
      friendScore.set(ft.userId, (friendScore.get(ft.userId) ?? 0) + ft.visitCount + baseAff * 4);
    }
  }
  if (q.friendId && friendById.has(q.friendId)) {
    friendScore.set(q.friendId, (friendScore.get(q.friendId) ?? 0) + 1000);
  }

  const rankedFriendIds = [...friendScore.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, maxFriends)
    .map(([uid]) => uid);

  const topFriends = rankedFriendIds
    .map((uid) => friendById.get(uid))
    .filter((f): f is PersonNode => Boolean(f));

  // 선택된 국소 서브그래프 노드 & 엣지 구성
  const keepNodeIds = new Set<string>();
  if (me) keepNodeIds.add(me.id);
  for (const f of topFriends) keepNodeIds.add(f.id);
  for (const tp of topPlaces) keepNodeIds.add(tp.node.id);

  // 연결된 동네·음식 범주 노드만 추가
  for (const e of graph.edges) {
    if (keepNodeIds.has(e.source) && (e.relation === 'located_in' || e.relation === 'has_category')) {
      keepNodeIds.add(e.target);
    }
  }

  const subNodes = graph.nodes.filter((n) => keepNodeIds.has(n.id));
  const subEdges = graph.edges.filter((e) => keepNodeIds.has(e.source) && keepNodeIds.has(e.target));

  return {
    totalMatchedPlaces: matched.length,
    totalMatchedFriends: friendScore.size,
    places: topPlaces,
    friends: topFriends,
    me,
    nodes: subNodes,
    edges: subEdges,
  };
}

/**
 * Atlas View 매크로(Level 1)용 클러스터 집계: 수백 개 맛집/지인을 5~8개 성단으로 압축한다.
 */
export function buildMacroClusters(graph: OntologyGraph, groupBy: 'area' | 'circle'): MacroCluster[] {
  const places = graph.nodes.filter((n): n is PlaceNode => n.kind === 'place');
  const friends = graph.nodes.filter((n): n is PersonNode => n.kind === 'person' && !n.props.isMe);

  if (groupBy === 'area') {
    const map = new Map<
      string,
      { label: string; places: PlaceNode[]; shared: number; visits: number; friends: Set<string> }
    >();
    for (const pl of places) {
      const key = pl.props.area;
      const g = map.get(key) ?? {
        label: pl.props.areaLabel.replace(/^수원\s+/, ''),
        places: [],
        shared: 0,
        visits: 0,
        friends: new Set<string>(),
      };
      g.places.push(pl);
      if (pl.props.tier === 'hub' || pl.props.tier === 'shared') g.shared++;
      g.visits += pl.props.totalVisits;
      for (const f of pl.props.friendTaggers) g.friends.add(f.userId);
      map.set(key, g);
    }
    return [...map.entries()]
      .map(([key, g]) => ({
        key,
        kind: 'area' as const,
        label: g.label,
        placeCount: g.places.length,
        sharedCount: g.shared,
        friendCount: g.friends.size,
        totalVisits: g.visits,
        topPlaceNames: [...g.places]
          .sort((a, b) => b.props.totalTaggers - a.props.totalTaggers || b.props.totalVisits - a.props.totalVisits)
          .slice(0, 3)
          .map((p) => p.label),
      }))
      .sort((a, b) => b.sharedCount - a.sharedCount || b.placeCount - a.placeCount);
  }

  // 관계 서클별 매크로 성단
  const circleMap = new Map<string, Set<string>>();
  for (const f of friends) {
    const c = f.props.circle ?? '지인';
    const set = circleMap.get(c) ?? new Set<string>();
    set.add(f.props.userId);
    circleMap.set(c, set);
  }
  return [...circleMap.entries()]
    .map(([circle, memberIds]) => {
      const memberPlaces = places.filter((pl) => pl.props.friendTaggers.some((f) => memberIds.has(f.userId)));
      const shared = memberPlaces.filter((pl) => pl.props.myTagged).length;
      const visits = memberPlaces.reduce((s, pl) => s + pl.props.totalVisits, 0);
      return {
        key: circle,
        kind: 'circle' as const,
        label: circle,
        placeCount: memberPlaces.length,
        sharedCount: shared,
        friendCount: memberIds.size,
        totalVisits: visits,
        topPlaceNames: [...memberPlaces]
          .sort((a, b) => b.props.totalTaggers - a.props.totalTaggers)
          .slice(0, 3)
          .map((p) => p.label),
      };
    })
    .sort((a, b) => b.sharedCount - a.sharedCount || b.placeCount - a.placeCount);
}
