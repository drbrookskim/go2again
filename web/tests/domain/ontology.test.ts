import { describe, expect, it } from 'vitest';
import { buildOntologyGraph, type PersonNode, type PlaceNode } from '@/domain/ontology';
import { buildMacroClusters, queryTopKSubgraph } from '@/domain/ontology-query';

describe('buildOntologyGraph (개체·범주·속성·관계 온톨로지 추론)', () => {
  it('개체·범주·속성·관계를 구성하고 공동 맛집·입맛 궁합·다음 가볼 곳을 추론한다', () => {
    const g = buildOntologyGraph({
      meUserId: 'me',
      persons: [
        { userId: 'me', name: '나', handle: 'h_me', isMe: true },
        { userId: 'f1', name: '민수', handle: 'h_f1', isMe: false, channel: 'invite_link' },
        { userId: 'f2', name: '지은', handle: 'h_f2', isMe: false, channel: 'contacts' },
      ],
      places: [
        { placeId: 'p1', name: '공동갈비', area: 'suwon_ingye', category: '한식', lat: 37.26, lng: 127.03, address: null },
        { placeId: 'p2', name: '나만카페', area: 'suwon', category: '카페', lat: 37.28, lng: 127.01, address: null },
        { placeId: 'p3', name: '민수단골', area: 'suwon_ingye', category: '일식', lat: 37.26, lng: 127.03, address: null },
        { placeId: 'p4', name: '가볼분식', area: 'suwon', category: '분식', lat: 37.28, lng: 127.01, address: null },
      ],
      tags: [
        // p1: 나 + 민수 + 지은 = 단골 허브(hub)
        { userId: 'me', placeId: 'p1', visitCount: 2, verified: true, lastVisitedAt: '2026-12-20T00:00:00Z', memo: '육즙 최고' },
        { userId: 'f1', placeId: 'p1', visitCount: 3, verified: true, lastVisitedAt: '2026-12-21T00:00:00Z', memo: null },
        { userId: 'f2', placeId: 'p1', visitCount: 1, verified: true, lastVisitedAt: '2026-12-22T00:00:00Z', memo: null },
        // p2: 나만 태깅 = 나만의 맛집(solo)
        { userId: 'me', placeId: 'p2', visitCount: 1, verified: true, lastVisitedAt: '2026-12-20T00:00:00Z', memo: null },
        // p3: 민수만 2회 태깅 = 친구 맛집(friend, 다음 가볼 곳 점수 > 0)
        { userId: 'f1', placeId: 'p3', visitCount: 2, verified: true, lastVisitedAt: '2026-12-21T00:00:00Z', memo: '웨이팅 필수' },
      ],
      plans: [
        // p4: 내가 저장만 함 = 방문예정(planned)
        { userId: 'me', placeId: 'p4', origin: 'saved' },
      ],
    });

    const place = (id: string) => g.nodes.find((n): n is PlaceNode => n.kind === 'place' && n.props.placeId === id)!;
    const person = (id: string) => g.nodes.find((n): n is PersonNode => n.kind === 'person' && n.props.userId === id)!;

    expect(place('p1').props.tier).toBe('hub');
    expect(place('p2').props.tier).toBe('solo');
    expect(place('p3').props.tier).toBe('friend');
    expect(place('p3').props.nextGoToScore).toBeGreaterThan(0);
    expect(place('p4').props.tier).toBe('planned');

    // 민수는 나와 p1을 공유 (me={p1,p2}, f1={p1,p3} -> Jaccard 1/3 = 0.33)
    expect(person('f1').props.sharedWithMeCount).toBe(1);
    expect(person('f1').props.tasteAffinity).toBe(0.33);

    expect(g.summary).toEqual({
      totalPlaces: 4,
      soloCount: 1,
      sharedCount: 1,
      friendOnlyCount: 1,
      plannedCount: 1,
      friendCount: 2,
      areaCount: 2,
      categoryCount: 4,
    });

    // 4개 관계 유형이 모두 존재해야 한다
    const relTypes = new Set(g.edges.map((e) => e.relation));
    expect(relTypes.has('connected_to')).toBe(true);
    expect(relTypes.has('tagged')).toBe(true);
    expect(relTypes.has('wants_to_go')).toBe(true);
    expect(relTypes.has('located_in')).toBe(true);
    expect(relTypes.has('has_category')).toBe(true);
  });

  it('Top-K 서브그래프·페이지네이션·매크로 성단 집계가 정상 동작한다', () => {
    const areas = ['suwon_ingye', 'suwon_yeongtong', 'suwon', 'suwon_station'] as const;
    const circles = ['직장동료', '대학동기', '동네친구'] as const;
    const persons = [
      { userId: 'me', name: '나', handle: 'h_me', isMe: true, circle: '나' },
      ...Array.from({ length: 12 }, (_, i) => ({
        userId: `f_${i}`,
        name: `친구${i}`,
        handle: `h_${i}`,
        isMe: false,
        circle: circles[i % circles.length],
        channel: 'invite_link',
      })),
    ];
    const places = Array.from({ length: 24 }, (_, i) => ({
      placeId: `p_${i}`,
      name: `맛집${i}`,
      area: areas[i % areas.length],
      category: i % 2 === 0 ? '한식' : '일식',
      lat: 37.26,
      lng: 127.03,
      address: null,
      occasions: i % 2 === 0 ? ['해장'] : ['회식'],
    }));
    const tags = places.flatMap((pl, i) => [
      { userId: 'me', placeId: pl.placeId, visitCount: (i % 3) + 1, verified: true, lastVisitedAt: '2026-12-20T00:00:00Z', memo: null },
      { userId: `f_${i % 12}`, placeId: pl.placeId, visitCount: 2, verified: true, lastVisitedAt: '2026-12-21T00:00:00Z', memo: null },
    ]);
    const g = buildOntologyGraph({ meUserId: 'me', persons, places, tags, plans: [] });

    const areaClusters = buildMacroClusters(g, 'area');
    const circleClusters = buildMacroClusters(g, 'circle');
    expect(areaClusters.length).toBe(4);
    expect(circleClusters.length).toBe(3);

    const slice = queryTopKSubgraph(g, {
      area: 'suwon_ingye',
      occasion: '해장',
      maxPlaces: 10,
      maxFriends: 6,
    });
    expect(slice.places.length).toBeLessThanOrEqual(10);
    expect(slice.friends.length).toBeLessThanOrEqual(6);
    expect(slice.places.length).toBeGreaterThan(0);

    const page1 = queryTopKSubgraph(g, { maxPlaces: 10, offset: 0 });
    const page2 = queryTopKSubgraph(g, { maxPlaces: 10, offset: 10 });
    expect(page1.places[0].rank).toBe(1);
    expect(page2.places[0].rank).toBe(11);
    expect(page1.places[0].node.id).not.toBe(page2.places[0].node.id);
  });
});
