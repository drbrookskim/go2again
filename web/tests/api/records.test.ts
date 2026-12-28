// M4 기록 탭·컬렉션·가본 곳 고르기 (REQ-02 AC-4·AC-5, REQ-08, REQ-09, REQ-12, D-15-a)
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { prisma, seedDb } from '../helpers/db';
import { eventsByName, newCheckinId, placeById } from '../helpers/fixtures';
import { callRoute } from '../helpers/route';
import { setSessionUser } from '../helpers/session-mock';
import type {
  AreaFriendPlacesResult,
  CheckinResult,
  CollectionDetailResult,
  CollectionSummary,
  CollectionsResult,
  MyRecordsResult,
  NearbyResult,
  PickResult,
  PlaceDetailResult,
  SeedPlacesResult,
} from '@/types/api';

vi.mock('@/server/auth-session', async () => (await import('../helpers/session-mock')).sessionMockModule);

const { GET: recordsGET } = await import('@/app/api/me/records/route');
const { GET: colListGET, POST: colPOST } = await import('@/app/api/collections/route');
const { GET: colGET } = await import('@/app/api/collections/[collectionId]/route');
const { POST: itemPOST } = await import('@/app/api/collections/[collectionId]/items/route');
const { DELETE: itemDELETE } = await import('@/app/api/collections/[collectionId]/items/[placeId]/route');
const { GET: seedPlacesGET } = await import('@/app/api/seed-places/route');
const { POST: picksPOST } = await import('@/app/api/picks/route');
const { GET: areaGET } = await import('@/app/api/areas/[area]/friend-places/route');
const { GET: detailGET } = await import('@/app/api/places/[placeId]/route');
const { POST: nearbyPOST } = await import('@/app/api/places/nearby/route');
const { POST: checkinPOST } = await import('@/app/api/checkins/route');

const DAY = 24 * 60 * 60 * 1000;
const NOW = new Date('2026-11-22T03:00:00.000Z');

const as = (u: string | null) => setSessionUser(u);
async function records(userId = 'usr_me') {
  as(userId);
  return (await callRoute<MyRecordsResult>(recordsGET, '/api/me/records')).json.data!;
}
async function pick(userId: string, placeIds: unknown) {
  as(userId);
  return callRoute<PickResult>(picksPOST, '/api/picks', { body: { placeIds } });
}
async function locationCheckin(userId: string, placeId: string) {
  as(userId);
  const p = placeById(placeId);
  const near = await callRoute<NearbyResult>(nearbyPOST, '/api/places/nearby', { body: { lat: p.lat, lng: p.lng } });
  return callRoute<CheckinResult>(checkinPOST, '/api/checkins', {
    body: { clientCheckinId: newCheckinId(), placeId, method: 'location', locationProof: near.json.data!.locationProof, tapCount: 3 },
    cookies: { dg_device: `dev_${userId}` },
  });
}
async function newCollection(userId: string, name: string) {
  as(userId);
  return callRoute<CollectionSummary>(colPOST, '/api/collections', { body: { name } });
}
async function addItem(userId: string, collectionId: string, placeId: string) {
  as(userId);
  return callRoute(itemPOST, `/api/collections/${collectionId}/items`, { body: { placeId }, params: { collectionId } });
}

describe('M4 내 기록', () => {
  beforeEach(async () => {
    await seedDb(NOW);
  });

  test('REQ-02 AC-4: 내 기록은 장소당 1행, 방문 건별 나열 없음', async () => {
    const r = await records();
    // 시드: me는 yn_06 2회(내 맛집), sn_06 1회, out_03 1회
    expect(r.myPlaces.map((x) => [x.place.placeId, x.visitCount])).toEqual([['pl_yn_06', 2]]);
    const all = [...r.myPlaces, ...r.oncePlaces, ...r.zeroPlaces].map((x) => x.place.placeId);
    expect(new Set(all).size).toBe(all.length);
    expect(await prisma.visit.count({ where: { userId: 'usr_me' } })).toBe(4); // 방문은 4건이지만 행은 3개
    expect(all).toHaveLength(3);
    for (const row of r.myPlaces) {
      expect(Object.keys(row).sort()).toEqual(['heldCount', 'lastVisitedAt', 'memo', 'place', 'unverifiedCount', 'visitCount']);
    }
  });

  test('REQ-02 AC-5: visitCount 1 장소는 oncePlaces에만', async () => {
    const r = await records();
    // 정렬: 최근 방문 순(sn_06 3일 전, out_03 27일 전)
    expect(r.oncePlaces.map((x) => [x.place.placeId, x.visitCount])).toEqual([
      ['pl_sn_06', 1],
      ['pl_out_03', 1],
    ]);
    expect(r.myPlaces.map((x) => x.place.placeId)).not.toContain('pl_sn_06');
    expect(r.zeroPlaces).toEqual([]);
  });

  test('REQ-12 AC-1: 메모 없는 기록 행은 memo null', async () => {
    let r = await records();
    expect([...r.myPlaces, ...r.oncePlaces].every((x) => x.memo === null)).toBe(true);
    // 가장 최근 방문의 메모가 행 메모가 된다
    const visits = await prisma.visit.findMany({ where: { userId: 'usr_me', placeId: 'pl_yn_06' }, orderBy: { occurredAt: 'asc' } });
    await prisma.visit.update({ where: { id: visits[0].id }, data: { memo: '예전 메모' } });
    await prisma.visit.update({ where: { id: visits[1].id }, data: { memo: '국물 진함' } });
    r = await records();
    expect(r.myPlaces[0].memo).toBe('국물 진함');
  });

  test('REQ-02 D-15-a: 미인증 기록만 있는 장소는 zeroPlaces(origin unverified, unverifiedCount N), 인증 1회 + 미인증 1회는 oncePlaces', async () => {
    // 인증 1회(sn_06 시드) + 미인증 1회 → oncePlaces, unverifiedCount 1
    await prisma.visit.create({
      data: { userId: 'usr_me', placeId: 'pl_sn_06', method: 'search', status: 'unverified', occurredAt: NOW, deviceId: 'd', clientCheckinId: 'unv-me-sn06-xx' },
    });
    for (let i = 0; i < 2; i++) {
      await prisma.visit.create({
        data: {
          userId: 'usr_me', placeId: 'pl_ej_05', method: 'search', status: 'unverified',
          occurredAt: new Date(NOW.getTime() - (i + 1) * DAY), deviceId: 'd', clientCheckinId: `unv-me-${i}-xxxx`, memo: i === 0 ? '다음엔 영수증' : null,
        },
      });
    }
    // 내 맛집에도 미인증 1건 추가(묶음은 인증 visitCount로만)
    await prisma.visit.create({
      data: { userId: 'usr_me', placeId: 'pl_yn_06', method: 'search', status: 'unverified', occurredAt: NOW, deviceId: 'd', clientCheckinId: 'unv-me-yn06-xx' },
    });
    const r = await records();
    expect(r.zeroPlaces).toEqual([
      {
        place: { placeId: 'pl_ej_05', name: placeById('pl_ej_05').name, area: 'euljiro', category: placeById('pl_ej_05').category },
        visitCount: 0,
        lastVisitedAt: null,
        memo: '다음엔 영수증',
        origin: 'unverified',
        unverifiedCount: 2,
        heldCount: 0,
      },
    ]);
    expect(r.myPlaces.find((x) => x.place.placeId === 'pl_yn_06')).toMatchObject({ visitCount: 2, unverifiedCount: 1 });
    expect(r.oncePlaces.map((x) => [x.place.placeId, x.visitCount, x.unverifiedCount])).toEqual([
      ['pl_sn_06', 1, 1],
      ['pl_out_03', 1, 0],
    ]);
  });

  test('Q-15: 보류만 있는 장소는 0회 묶음 origin=held, heldCount는 본인 응답에만', async () => {
    const held = (placeId: string, i: number, status = 'held') =>
      prisma.visit.create({
        data: {
          userId: 'usr_me', placeId, method: 'location', status, heldReason: status === 'held' ? 'same_user_within_4h' : null,
          occurredAt: new Date(NOW.getTime() - i * 60 * 1000), deviceId: 'd', clientCheckinId: `held-${placeId}-${i}-xxxx`,
        },
      });
    await held('pl_ej_07', 1); // 보류만
    await held('pl_ej_08', 2); // 보류 + 미인증 → held 우선
    await held('pl_ej_08', 3, 'unverified');
    await held('pl_yn_06', 4); // 내 맛집에 보류 1건 → 묶음은 인증 visitCount 그대로
    const r = await records();
    expect(r.zeroPlaces.map((x) => [x.place.placeId, x.origin, x.visitCount, x.heldCount, x.unverifiedCount])).toEqual([
      ['pl_ej_07', 'held', 0, 1, 0],
      ['pl_ej_08', 'held', 0, 1, 1],
    ]);
    expect(r.myPlaces.find((x) => x.place.placeId === 'pl_yn_06')).toMatchObject({ visitCount: 2, heldCount: 1 });
    // 친구·공개 응답에는 heldCount·unverifiedCount가 없다
    as('usr_minsu');
    const d = await callRoute<PlaceDetailResult>(detailGET, '/api/places/pl_yn_06', { params: { placeId: 'pl_yn_06' } });
    expect(JSON.stringify(d.json)).not.toMatch(/heldCount|unverifiedCount/);
  });

  test('M4: 0회 묶음 origin 우선순위 unverified > picked > saved, 담은·저장 시각 최신순', async () => {
    await prisma.save.create({ data: { userId: 'usr_me', placeId: 'pl_sn_02', source: 'friend_list', savedAt: new Date(NOW.getTime() - 2 * DAY) } });
    await prisma.save.create({ data: { userId: 'usr_me', placeId: 'pl_yn_04', source: 'friend_list', savedAt: new Date(NOW.getTime() - 5 * DAY) } });
    await prisma.placeStat.create({ data: { userId: 'usr_me', placeId: 'pl_yn_04', visitCount: 0, pickedAt: new Date(NOW.getTime() - DAY) } });
    await prisma.save.create({ data: { userId: 'usr_me', placeId: 'pl_ej_09', source: 'friend_list', removedAt: NOW } }); // 해제됨
    const r = await records();
    expect(r.zeroPlaces.map((x) => [x.place.placeId, x.origin])).toEqual([
      ['pl_yn_04', 'picked'],
      ['pl_sn_02', 'saved'],
    ]);
  });
});

describe('M4 가본 곳 고르기', () => {
  beforeEach(async () => {
    await seedDb(NOW);
  });

  test('REQ-08 AC-2: 담은 장소는 visitCount 0, Visit 미생성', async () => {
    as('usr_me');
    const list = await callRoute<SeedPlacesResult>(seedPlacesGET, '/api/seed-places?area=yeonnam');
    expect(list.json.data!.items).toHaveLength(10);
    expect(list.json.data!.items.find((i) => i.place.placeId === 'pl_yn_06')?.alreadyMine).toBe(true); // 이미 방문
    const visitsBefore = await prisma.visit.count();

    const res = await pick('usr_me', ['pl_yn_01', 'pl_yn_02', 'pl_yn_06']);
    expect(res.json).toEqual({ data: { importedCount: 2 }, error: null }); // yn_06은 이미 있어 건너뜀
    expect(await prisma.visit.count()).toBe(visitsBefore);
    const stats = await prisma.placeStat.findMany({ where: { userId: 'usr_me', placeId: { in: ['pl_yn_01', 'pl_yn_02'] } } });
    expect(stats.map((s) => [s.visitCount, s.lastVisitedAt, s.pickedAt !== null])).toEqual([
      [0, null, true],
      [0, null, true],
    ]);
    expect((await prisma.placeStat.findFirstOrThrow({ where: { userId: 'usr_me', placeId: 'pl_yn_06' } })).visitCount).toBe(2);
    expect(await eventsByName('checkin_completed')).toHaveLength(0);
    // 기록 탭에는 방문 0회(picked)로
    const r = await records();
    expect(r.zeroPlaces.map((x) => [x.place.placeId, x.origin, x.visitCount]).sort()).toEqual([
      ['pl_yn_01', 'picked', 0],
      ['pl_yn_02', 'picked', 0],
    ]);
    as('usr_me');
    const again = await callRoute<SeedPlacesResult>(seedPlacesGET, '/api/seed-places?area=yeonnam');
    expect(again.json.data!.items.filter((i) => i.alreadyMine).map((i) => i.place.placeId).sort()).toEqual(['pl_yn_01', 'pl_yn_02', 'pl_yn_06']);
  });

  test('REQ-08 AC-3: 담은 장소는 지역 목록·친구 지도·공개 지도에 없음', async () => {
    // 민수(나와 맞팔)가 을지로 3곳을 담기만 함 → 내 을지로 목록·상세 친구 기록에 없음
    await pick('usr_minsu', ['pl_ej_04', 'pl_ej_05', 'pl_ej_06']);
    as('usr_me');
    const area = await callRoute<AreaFriendPlacesResult>(areaGET, '/api/areas/euljiro/friend-places', { params: { area: 'euljiro' } });
    expect(area.json.data!.items).toEqual([]);
    as('usr_me');
    const d = await callRoute<PlaceDetailResult>(detailGET, '/api/places/pl_ej_04', { params: { placeId: 'pl_ej_04' } });
    expect(d.json.data!.friendRecords).toEqual([]);
    // 친구 지도(M5): 담은 장소 없음
    const { getFriendMap } = await import('@/server/services/friend-map');
    const fm = await getFriendMap('usr_me', 'usr_minsu');
    expect(fm.items.map((i) => i.place.placeId).filter((id) => id.startsWith('pl_ej_'))).toEqual([]);
    // 공개 지도(M5): 민수를 링크 공개로 바꿔 열어도 담은 장소 없음
    await prisma.user.update({ where: { id: 'usr_minsu' }, data: { visibility: 'link' } });
    const { getPublicMap } = await import('@/server/services/public-map');
    const pm = await getPublicMap('h_m3n8a', { userId: null, anonId: null, utm: { utm_source: null, utm_medium: null, utm_campaign: null } });
    expect(pm.state).toBe('open');
    expect(pm.items.map((i) => i.place.placeId).filter((id) => id.startsWith('pl_ej_'))).toEqual([]);
  });

  test('REQ-08 AC-4: 담은 장소 첫 체크인 시 visitCount 1', async () => {
    await pick('usr_me', ['pl_sn_02']);
    const res = await locationCheckin('usr_me', 'pl_sn_02');
    expect(res.json.data).toMatchObject({ status: 'counted', visitCount: 1, promoted: false });
    const stat = await prisma.placeStat.findFirstOrThrow({ where: { userId: 'usr_me', placeId: 'pl_sn_02' } });
    expect(stat.visitCount).toBe(1);
    expect(stat.pickedAt).not.toBeNull();
    expect(await prisma.placeStat.count({ where: { userId: 'usr_me', placeId: 'pl_sn_02' } })).toBe(1);
    expect((await records()).oncePlaces.map((x) => x.place.placeId)).toContain('pl_sn_02');
  });

  test('REQ-08 AC-2: 미인증 Visit이 있는 장소는 담기에서 건너뛴다', async () => {
    await prisma.visit.create({
      data: { userId: 'usr_me', placeId: 'pl_ej_05', method: 'search', status: 'unverified', occurredAt: NOW, deviceId: 'd', clientCheckinId: 'unv-me-ej05-xx' },
    });
    as('usr_me');
    const list = await callRoute<SeedPlacesResult>(seedPlacesGET, '/api/seed-places?area=euljiro');
    expect(list.json.data!.items.find((i) => i.place.placeId === 'pl_ej_05')?.alreadyMine).toBe(true);
    const res = await pick('usr_me', ['pl_ej_05', 'pl_ej_06']);
    expect(res.json.data).toEqual({ importedCount: 1 });
    expect(await prisma.placeStat.count({ where: { userId: 'usr_me', placeId: 'pl_ej_05' } })).toBe(0);
    const r = await records();
    expect(r.zeroPlaces.find((x) => x.place.placeId === 'pl_ej_05')?.origin).toBe('unverified');
  });

  test('REQ-08 AC-5: 담기 완료 시 places_imported(source=seed_pick, imported_count)', async () => {
    await pick('usr_me', ['pl_ej_01', 'pl_ej_02', 'pl_ej_03']);
    await pick('usr_me', ['pl_ej_01']); // 전부 이미 있음 → 0개, 이벤트 없음
    const evts = await eventsByName('places_imported');
    expect(evts.map((e) => e.props)).toEqual([{ user_id: 'usr_me', source: 'seed_pick', imported_count: 3 }]);
  });

  test('M4: 담기·시드 목록 오류 — 빈 배열·없는 장소·상권 밖 장소·잘못된 상권', async () => {
    expect((await pick('usr_me', [])).json.error?.code).toBe('VALIDATION_ERROR');
    expect((await pick('usr_me', 'pl_sn_01')).json.error?.code).toBe('VALIDATION_ERROR');
    const nf = await pick('usr_me', ['pl_sn_01', 'pl_nope']);
    expect([nf.status, nf.json.error?.code]).toEqual([404, 'PLACE_NOT_FOUND']);
    expect((await pick('usr_me', ['pl_out_01'])).json.error?.code).toBe('PLACE_NOT_FOUND'); // 고르기 목록 밖
    expect(await prisma.placeStat.count({ where: { userId: 'usr_me', placeId: 'pl_sn_01' } })).toBe(0); // 일부만 담지 않음
    as('usr_me');
    const bad = await callRoute(seedPlacesGET, '/api/seed-places?area=outside');
    expect([bad.status, bad.json.error?.code]).toEqual([400, 'INVALID_AREA']);
  });
});

describe('M4 컬렉션', () => {
  beforeEach(async () => {
    await seedDb(NOW);
  });

  test('REQ-09 AC-1: 컬렉션 만들기·넣기·빼기, 항목도 N회 방문 형식', async () => {
    const c = await newCollection('usr_me', '  부모님 모시고 ');
    expect(c.json.data).toEqual({ collectionId: expect.any(String), name: '부모님 모시고', placeCount: 0 });
    const id = c.json.data!.collectionId;
    expect((await addItem('usr_me', id, 'pl_yn_06')).json.data).toEqual({ collectionId: id, placeId: 'pl_yn_06', added: true });
    expect((await addItem('usr_me', id, 'pl_yn_06')).json.data).toEqual({ collectionId: id, placeId: 'pl_yn_06', added: false });
    await addItem('usr_me', id, 'pl_sn_06');

    as('usr_me');
    const detail = await callRoute<CollectionDetailResult>(colGET, `/api/collections/${id}`, { params: { collectionId: id } });
    expect(detail.json.data!.items.map((i) => [i.place.placeId, i.visitCount, typeof i.lastVisitedAt])).toEqual(
      expect.arrayContaining([
        ['pl_yn_06', 2, 'string'],
        ['pl_sn_06', 1, 'string'],
      ]),
    );
    for (const i of detail.json.data!.items) expect(Object.keys(i).sort()).toEqual(['lastVisitedAt', 'place', 'visitCount']);

    as('usr_me');
    const list = await callRoute<CollectionsResult>(colListGET, '/api/collections');
    expect(list.json.data!.items).toEqual([{ collectionId: id, name: '부모님 모시고', placeCount: 2 }]);

    as('usr_me');
    const del = await callRoute(itemDELETE, `/api/collections/${id}/items/pl_sn_06`, {
      method: 'DELETE',
      params: { collectionId: id, placeId: 'pl_sn_06' },
    });
    expect(del.json.data).toEqual({ collectionId: id, placeId: 'pl_sn_06', removed: true });

    // 내 기록에 없는 장소는 넣을 수 없다
    const notMine = await addItem('usr_me', id, 'pl_ej_09');
    expect([notMine.status, notMine.json.error?.code]).toEqual([400, 'PLACE_NOT_IN_RECORDS']);
    // 이름 검증: 빈 값·21자
    expect((await newCollection('usr_me', '   ')).json.error?.code).toBe('COLLECTION_NAME_INVALID');
    expect((await newCollection('usr_me', '가'.repeat(21))).json.error?.code).toBe('COLLECTION_NAME_INVALID');
    expect((await newCollection('usr_me', '가'.repeat(20))).status).toBe(200);
    // 공개 범위 필드 없음
    expect(Object.keys(c.json.data!).sort()).toEqual(['collectionId', 'name', 'placeCount']);
  });

  test('REQ-09 AC-2: 컬렉션 없이도 승격 동작', async () => {
    expect(await prisma.collection.count({ where: { userId: 'usr_me' } })).toBe(0);
    await locationCheckin('usr_me', 'pl_sn_06'); // 시드 1회 + 1 = 2회
    expect((await prisma.placeStat.findFirstOrThrow({ where: { userId: 'usr_me', placeId: 'pl_sn_06' } })).visitCount).toBe(2);
    expect((await records()).myPlaces.map((x) => x.place.placeId)).toContain('pl_sn_06');
  });

  test('REQ-09 AC-3: 다른 사용자 컬렉션 조회는 404', async () => {
    const c = await newCollection('usr_minsu', '민수 컬렉션');
    const id = c.json.data!.collectionId;
    as('usr_me');
    const get = await callRoute(colGET, `/api/collections/${id}`, { params: { collectionId: id } });
    expect([get.status, get.json.error?.code]).toEqual([404, 'NOT_FOUND']);
    expect((await addItem('usr_me', id, 'pl_yn_06')).json.error?.code).toBe('NOT_FOUND');
    as('usr_me');
    const del = await callRoute(itemDELETE, `/api/collections/${id}/items/pl_yn_06`, { method: 'DELETE', params: { collectionId: id, placeId: 'pl_yn_06' } });
    expect(del.json.error?.code).toBe('NOT_FOUND');
    as('usr_me');
    expect((await callRoute<CollectionsResult>(colListGET, '/api/collections')).json.data!.items).toEqual([]);
    const nope = await callRoute(colGET, '/api/collections/cl_nope', { params: { collectionId: 'cl_nope' } });
    expect(nope.json.error?.code).toBe('NOT_FOUND');
  });
});

describe('M4 인증', () => {
  afterEach(() => as(null));
  test('M4: 로그인하지 않으면 401', async () => {
    as(null);
    for (const [h, url] of [
      [recordsGET, '/api/me/records'],
      [colListGET, '/api/collections'],
    ] as const) {
      const r = await callRoute(h, url);
      expect([r.status, r.json.error?.code]).toEqual([401, 'UNAUTHENTICATED']);
    }
  });
});
