// 다시감 온톨로지 도메인 모델 (개체 · 범주 · 속성 · 관계) + 추론 엔진
// - 공간·길찾기는 외부 지도(네이버·카카오·구글)에 위임하고,
//   서비스 내부는 '나 ↔ 친구 ↔ 맛집 ↔ 동네/범주'의 관계 네트워크로 표현한다.
import { AREA_LABELS, AREA_SHORT_LABELS, PROMOTION_MIN_VISITS, isOneOf, MVP_AREAS } from './constants';
import { shortRegionFromAddress } from './format';
import type { Area, Visibility } from '@/types/api';

// ───────── 1. 개체 (Entity) ─────────
export type OntologyEntityKind = 'person' | 'place' | 'area' | 'category';

// ───────── 2. 범주 (Category / Taxonomy) ─────────
/** 개인 기록이 관계 네트워크의 공동 맛집으로 승화되는 4단계 */
export type PlaceTier =
  | 'planned' // 방문예정 (저장/담음만)
  | 'solo'    // 나만의 맛집 (나만 태깅)
  | 'friend'  // 친구 맛집 (친구만 태깅, 내가 아직 안 감 → 다음 가볼 곳 후보)
  | 'shared'  // 공동 맛집 (나 + 친구 1명 이상 함께 태깅)
  | 'hub';    // 단골 허브 (네트워크 내 3명 이상 태깅 또는 총 5회+ 재방문)

export const PLACE_TIER_LABELS: Record<PlaceTier, string> = {
  planned: '방문예정',
  solo: '나만의 맛집',
  friend: '친구의 맛집',
  shared: '공동 맛집',
  hub: '단골 허브',
};

// ───────── 3. 속성 (Property) ─────────
export type PersonNode = {
  id: string; // `person:${userId}`
  kind: 'person';
  label: string;
  props: {
    userId: string;
    isMe: boolean;
    handle: string;
    circle?: string;           // 관계 범주: 직장동료 | 대학동기 | 동네친구 | 지인
    taggedPlaceCount: number;
    sharedWithMeCount: number; // 나와 겹치는 공동 맛집 수 (입맛 궁합)
    tasteAffinity: number;     // 0..1
    channel?: string;          // invite_link | contacts | request
  };
};

export type PlaceMemoEntry = {
  userId: string;
  userName: string;
  userImage?: string | null;
  isMe: boolean;
  memo: string;
  updatedAt: string | null;
};

export type PlaceNode = {
  id: string; // `place:${placeId}`
  kind: 'place';
  label: string;
  props: {
    placeId: string;
    area: Area;
    areaLabel: string;
    category: string;
    occasions: string[];       // 상황/맥락 범주: 해장 | 회식 | 데이트 | 혼밥 | 2차 등
    lat: number;
    lng: number;
    address: string | null;
    tier: PlaceTier;
    myVisitCount: number;
    myVerified: boolean;
    myTagged: boolean;
    myPlanned: boolean;
    plannedOrigin?: 'picked' | 'saved';
    friendTaggers: Array<{
      userId: string;
      name: string;
      visitCount: number;
      lastVisitedAt: string | null;
      memo: string | null;
    }>;
    myMemo: string | null;
    /** 이 장소에 적용된 내 공유 범위(장소별 설정 ?? 계정 기본값) */
    myVisibility?: Visibility;
    /** 사용자별 최신 한줄 메모(최신순 정렬: 0번이 가장 마지막에 남긴 사용자의 메모) */
    memos?: PlaceMemoEntry[];
    totalTaggers: number;
    totalVisits: number;
    nextGoToScore: number; // 친구들이 인정했지만 내가 아직 안 간 집 추천 점수
  };
};

export type AreaNode = {
  id: string; // `area:${areaCode}`
  kind: 'area';
  label: string;
  props: {
    area: Area;
    fullLabel: string;
    placeCount: number;
  };
};

export type CategoryNode = {
  id: string; // `cat:${category}`
  kind: 'category';
  label: string;
  props: {
    category: string;
    placeCount: number;
  };
};

export type OntologyNode = PersonNode | PlaceNode | AreaNode | CategoryNode;

// ───────── 4. 관계 (Relation) ─────────
export type OntologyRelationKind =
  | 'connected_to' // Person ↔ Person (지인/친구)
  | 'tagged'       // Person → Place (방문·맛있음 태깅)
  | 'wants_to_go'  // Person → Place (저장/담음)
  | 'located_in'   // Place → Area (소속 생활권)
  | 'has_category'; // Place → Category (음식 범주)

export const RELATION_LABELS: Record<OntologyRelationKind, string> = {
  connected_to: '지인 연결',
  tagged: '맛있음 태깅',
  wants_to_go: '가볼 곳',
  located_in: '소속 동네',
  has_category: '음식 범주',
};

export type OntologyEdge = {
  id: string;
  source: string;
  target: string;
  relation: OntologyRelationKind;
  weight: number;
  props?: {
    visitCount?: number;
    verified?: boolean;
    memo?: string | null;
    sharedPlaceCount?: number;
  };
};

export type OntologySummary = {
  totalPlaces: number;
  soloCount: number;
  sharedCount: number; // shared + hub
  friendOnlyCount: number;
  plannedCount: number;
  friendCount: number;
  areaCount: number;
  categoryCount: number;
};

export type OntologyGraph = {
  meId: string;
  nodes: OntologyNode[];
  edges: OntologyEdge[];
  summary: OntologySummary;
};

// ───────── 추론 입력 & 빌더 ─────────
export type RawPersonInput = {
  userId: string;
  name: string;
  handle: string;
  image?: string | null;
  isMe: boolean;
  circle?: string;
  channel?: string;
};

export type RawPlaceInput = {
  placeId: string;
  name: string;
  area: string;
  category: string;
  occasions?: string[];
  lat: number;
  lng: number;
  address: string | null;
  myVisibility?: Visibility;
};

export type RawTagInput = {
  userId: string;
  placeId: string;
  visitCount: number;
  verified: boolean;
  lastVisitedAt: string | null;
  memo: string | null;
  memoUpdatedAt?: string | null;
};

export type RawPlanInput = {
  userId: string;
  placeId: string;
  origin: 'picked' | 'saved';
};

function areaLabelsFor(rawArea: string, address?: string | null): { area: Area; shortLabel: string; fullLabel: string } {
  if (isOneOf(MVP_AREAS, rawArea) && rawArea !== 'suwon_all') {
    return {
      area: rawArea,
      shortLabel: AREA_SHORT_LABELS[rawArea],
      fullLabel: AREA_LABELS[rawArea],
    };
  }
  const fromAddress = shortRegionFromAddress(address);
  if (fromAddress) {
    return {
      area: isOneOf(MVP_AREAS, rawArea) ? rawArea : 'outside',
      shortLabel: fromAddress,
      fullLabel: fromAddress,
    };
  }
  if (isOneOf(MVP_AREAS, rawArea)) {
    return {
      area: rawArea,
      shortLabel: AREA_SHORT_LABELS[rawArea],
      fullLabel: AREA_LABELS[rawArea],
    };
  }
  return { area: 'outside', shortLabel: '기타 지역', fullLabel: '기타 지역' };
}

/**
 * 개체·범주·속성·관계로부터 온톨로지 그래프와 파생 지표(공동 맛집, 입맛 궁합, 다음 가볼 곳)를 추론한다.
 */
export function buildOntologyGraph(input: {
  meUserId: string;
  persons: RawPersonInput[];
  places: RawPlaceInput[];
  tags: RawTagInput[];
  plans: RawPlanInput[];
}): OntologyGraph {
  const { meUserId, persons, places, tags, plans } = input;
  const personById = new Map(persons.map((p) => [p.userId, p]));
  const placeById = new Map(places.map((p) => [p.placeId, p]));

  // 사용자별 태깅 장소 집합 (입맛 궁합 계산용)
  const taggedByUser = new Map<string, Set<string>>();
  for (const t of tags) {
    if (!placeById.has(t.placeId)) continue;
    let set = taggedByUser.get(t.userId);
    if (!set) {
      set = new Set();
      taggedByUser.set(t.userId, set);
    }
    set.add(t.placeId);
  }
  const myTaggedSet = taggedByUser.get(meUserId) ?? new Set<string>();

  // 장소별 태깅·방문예정 집계
  const tagsByPlace = new Map<string, RawTagInput[]>();
  for (const t of tags) {
    if (!placeById.has(t.placeId)) continue;
    const arr = tagsByPlace.get(t.placeId) ?? [];
    arr.push(t);
    tagsByPlace.set(t.placeId, arr);
  }
  const myPlanByPlace = new Map<string, RawPlanInput>();
  for (const pl of plans) {
    if (pl.userId !== meUserId || !placeById.has(pl.placeId)) continue;
    if (!myPlanByPlace.has(pl.placeId)) myPlanByPlace.set(pl.placeId, pl);
  }

  // 친구별 입맛 궁합(Jaccard + 공유 비중)
  const affinityByFriend = new Map<string, { shared: number; affinity: number }>();
  for (const p of persons) {
    if (p.isMe) continue;
    const fSet = taggedByUser.get(p.userId) ?? new Set<string>();
    let shared = 0;
    for (const pid of fSet) {
      if (myTaggedSet.has(pid)) shared++;
    }
    const union = myTaggedSet.size + fSet.size - shared;
    const affinity = union > 0 ? Number((shared / union).toFixed(2)) : 0;
    affinityByFriend.set(p.userId, { shared, affinity });
  }

  const nodes: OntologyNode[] = [];
  const edges: OntologyEdge[] = [];

  // 1) Person 노드 + CONNECTED_TO 엣지
  for (const p of persons) {
    const aff = affinityByFriend.get(p.userId);
    const nodeId = `person:${p.userId}`;
    nodes.push({
      id: nodeId,
      kind: 'person',
      label: p.name,
      props: {
        userId: p.userId,
        isMe: p.isMe,
        handle: p.handle,
        circle: p.circle,
        taggedPlaceCount: taggedByUser.get(p.userId)?.size ?? 0,
        sharedWithMeCount: aff?.shared ?? 0,
        tasteAffinity: aff?.affinity ?? 0,
        channel: p.channel,
      },
    });
    if (!p.isMe) {
      edges.push({
        id: `conn:${meUserId}:${p.userId}`,
        source: `person:${meUserId}`,
        target: nodeId,
        relation: 'connected_to',
        weight: 1 + (aff?.shared ?? 0) * 0.6,
        props: { sharedPlaceCount: aff?.shared ?? 0 },
      });
    }
  }

  // 2) Place 노드 + Area/Category 집계 + TAGGED / WANTS_TO_GO / LOCATED_IN / HAS_CATEGORY 엣지
  const areaCountMap = new Map<Area, { shortLabel: string; fullLabel: string; count: number }>();
  const categoryCountMap = new Map<string, number>();

  let soloCount = 0;
  let sharedCount = 0;
  let friendOnlyCount = 0;
  let plannedCount = 0;

  for (const pl of places) {
    const pTags = tagsByPlace.get(pl.placeId) ?? [];
    const myTag = pTags.find((t) => t.userId === meUserId);
    const friendTags = pTags.filter((t) => t.userId !== meUserId && personById.has(t.userId));
    const myPlan = myPlanByPlace.get(pl.placeId);

    // 네트워크 어디에도 연결되지 않은 고립 장소는 제외
    if (!myTag && friendTags.length === 0 && !myPlan) continue;

    const totalTaggers = (myTag ? 1 : 0) + friendTags.length;
    const totalVisits = (myTag ? Math.max(1, myTag.visitCount) : 0) + friendTags.reduce((s, f) => s + Math.max(1, f.visitCount), 0);

    // 맛집 상태 범주(PlaceTier) 추론
    let tier: PlaceTier;
    if (totalTaggers >= 3 || (totalTaggers >= 2 && totalVisits >= 5)) {
      tier = 'hub';
      sharedCount++;
    } else if (myTag && friendTags.length >= 1) {
      tier = 'shared';
      sharedCount++;
    } else if (myTag) {
      tier = 'solo';
      soloCount++;
    } else if (friendTags.length >= 1) {
      tier = 'friend';
      friendOnlyCount++;
    } else {
      tier = 'planned';
      plannedCount++;
    }

    // 다음 가볼 곳 추천 점수: 내가 아직 태깅 안 한 친구 맛집 중 입맛 궁합·재방문 가중 합
    let nextGoToScore = 0;
    if (!myTag && friendTags.length > 0) {
      for (const ft of friendTags) {
        const aff = affinityByFriend.get(ft.userId)?.affinity ?? 0;
        const repeatBoost = ft.visitCount >= PROMOTION_MIN_VISITS ? 1.5 : 1;
        nextGoToScore += (1 + aff * 2) * repeatBoost;
      }
      nextGoToScore = Number(nextGoToScore.toFixed(2));
    }

    const { area, shortLabel, fullLabel } = areaLabelsFor(pl.area, pl.address);
    const areaEntry = areaCountMap.get(area) ?? { shortLabel, fullLabel, count: 0 };
    areaEntry.count += 1;
    areaCountMap.set(area, areaEntry);

    const cat = pl.category || '기타';
    categoryCountMap.set(cat, (categoryCountMap.get(cat) ?? 0) + 1);

    const memos: PlaceMemoEntry[] = [...(myTag ? [myTag] : []), ...friendTags]
      .filter((t) => Boolean(t.memo?.trim()))
      .map((t) => {
        const person = personById.get(t.userId);
        return {
          userId: t.userId,
          userName: person?.name ?? (t.userId === meUserId ? '나' : '친구'),
          ...(person?.image ? { userImage: person.image } : {}),
          isMe: t.userId === meUserId,
          memo: t.memo!.trim(),
          updatedAt: t.memoUpdatedAt ?? t.lastVisitedAt ?? null,
        };
      })
      .sort((a, b) => {
        const ta = a.updatedAt ? Date.parse(a.updatedAt) : 0;
        const tb = b.updatedAt ? Date.parse(b.updatedAt) : 0;
        return tb - ta;
      });

    const placeNodeId = `place:${pl.placeId}`;
    nodes.push({
      id: placeNodeId,
      kind: 'place',
      label: pl.name,
      props: {
        placeId: pl.placeId,
        area,
        areaLabel: fullLabel,
        category: cat,
        occasions: pl.occasions ?? [],
        lat: pl.lat,
        lng: pl.lng,
        address: pl.address,
        tier,
        myVisitCount: myTag?.visitCount ?? 0,
        myVerified: myTag?.verified ?? false,
        myTagged: Boolean(myTag),
        myPlanned: !myTag && Boolean(myPlan),
        plannedOrigin: myPlan?.origin,
        myMemo: myTag?.memo ?? null,
        ...(pl.myVisibility ? { myVisibility: pl.myVisibility } : {}),
        memos,
        friendTaggers: friendTags.map((ft) => ({
          userId: ft.userId,
          name: personById.get(ft.userId)?.name ?? '친구',
          visitCount: ft.visitCount,
          lastVisitedAt: ft.lastVisitedAt,
          memo: ft.memo,
        })),
        totalTaggers,
        totalVisits,
        nextGoToScore,
      },
    });

    if (myTag) {
      edges.push({
        id: `tag:${meUserId}:${pl.placeId}`,
        source: `person:${meUserId}`,
        target: placeNodeId,
        relation: 'tagged',
        weight: Math.max(1, myTag.visitCount),
        props: { visitCount: myTag.visitCount, verified: myTag.verified, memo: myTag.memo },
      });
    } else if (myPlan) {
      edges.push({
        id: `plan:${meUserId}:${pl.placeId}`,
        source: `person:${meUserId}`,
        target: placeNodeId,
        relation: 'wants_to_go',
        weight: 0.7,
      });
    }

    for (const ft of friendTags) {
      edges.push({
        id: `tag:${ft.userId}:${pl.placeId}`,
        source: `person:${ft.userId}`,
        target: placeNodeId,
        relation: 'tagged',
        weight: Math.max(1, ft.visitCount),
        props: { visitCount: ft.visitCount, verified: ft.verified, memo: ft.memo },
      });
    }

    edges.push({
      id: `loc:${pl.placeId}:${area}`,
      source: placeNodeId,
      target: `area:${area}`,
      relation: 'located_in',
      weight: 0.5,
    });

    edges.push({
      id: `cat:${pl.placeId}:${cat}`,
      source: placeNodeId,
      target: `cat:${cat}`,
      relation: 'has_category',
      weight: 0.5,
    });
  }

  // 3) Area 노드
  for (const [area, meta] of areaCountMap.entries()) {
    nodes.push({
      id: `area:${area}`,
      kind: 'area',
      label: meta.shortLabel,
      props: { area, fullLabel: meta.fullLabel, placeCount: meta.count },
    });
  }

  // 4) Category 노드
  for (const [cat, count] of categoryCountMap.entries()) {
    nodes.push({
      id: `cat:${cat}`,
      kind: 'category',
      label: cat,
      props: { category: cat, placeCount: count },
    });
  }

  return {
    meId: `person:${meUserId}`,
    nodes,
    edges,
    summary: {
      totalPlaces: soloCount + sharedCount + friendOnlyCount + plannedCount,
      soloCount,
      sharedCount,
      friendOnlyCount,
      plannedCount,
      friendCount: persons.filter((p) => !p.isMe).length,
      areaCount: areaCountMap.size,
      categoryCount: categoryCountMap.size,
    },
  };
}
