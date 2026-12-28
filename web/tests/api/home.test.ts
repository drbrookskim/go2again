// M3 홈 지역 목록·초기 기록자·장소 상세·저장·신고 (REQ-04, REQ-06 AC-3·AC-4·AC-6, REQ-07 AC-1, REQ-10 AC-5, D-15-a)
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { prisma, seedDb } from '../helpers/db';
import { eventsByName } from '../helpers/fixtures';
import { callRoute } from '../helpers/route';
import { setSessionUser } from '../helpers/session-mock';
import type { AreaFriendPlacesResult, PlaceDetailResult, SaveResult, SeederPlacesResult } from '@/types/api';

vi.mock('@/server/auth-session', async () => (await import('../helpers/session-mock')).sessionMockModule);

const { GET: areaGET } = await import('@/app/api/areas/[area]/friend-places/route');
const { GET: seedersGET } = await import('@/app/api/seeder-places/route');
const { GET: detailGET } = await import('@/app/api/places/[placeId]/route');
const { POST: reportPOST } = await import('@/app/api/places/[placeId]/reports/route');
const { POST: savePOST } = await import('@/app/api/saves/route');
const { DELETE: saveDELETE } = await import('@/app/api/saves/[placeId]/route');

const DAY = 24 * 60 * 60 * 1000;
const NOW = new Date('2026-11-22T03:00:00.000Z'); // seedDb 기준 시각

async function area(userId: string, a: string) {
  setSessionUser(userId);
  return callRoute<AreaFriendPlacesResult>(areaGET, `/api/areas/${a}/friend-places`, { params: { area: a } });
}
async function detail(userId: string, placeId: string) {
  setSessionUser(userId);
  return callRoute<PlaceDetailResult>(detailGET, `/api/places/${placeId}`, { params: { placeId } });
}
async function report(userId: string, placeId: string) {
  setSessionUser(userId);
  return callRoute(reportPOST, `/api/places/${placeId}/reports`, { method: 'POST', body: {}, params: { placeId } });
}
describe('M3 지역 목록', () => {
  beforeEach(async () => {
    await seedDb(NOW);
  });

  test('REQ-04 AC-2: 맞팔 친구의 visitCount>=2만, 1회·저장만·친구 아님 제외', async () => {
    // 민수가 sn_09를 저장만, 도윤(친구 아님)·하나(요청만)의 내 맛집, 민수 sn_06은 1회
    await prisma.save.create({ data: { userId: 'usr_minsu', placeId: 'pl_sn_09', source: 'friend_list' } });
    const res = await area('usr_me', 'seongsu');
    const ids = res.json.data!.items.map((i) => i.place.placeId);
    expect(ids).not.toContain('pl_sn_06'); // 1회
    expect(ids).not.toContain('pl_sn_10'); // 도윤(친구 아님)
    expect(ids).not.toContain('pl_sn_09'); // 저장만 + 유나(나만 보기)
    for (const item of res.json.data!.items) {
      for (const f of item.friends) {
        expect(['usr_minsu', 'usr_jieun']).toContain(f.userId);
        expect(f.visitCount).toBeGreaterThanOrEqual(2);
      }
    }
    // 나 자신의 내 맛집은 나오지 않는다(me는 연남 yn_06 2회)
    expect((await area('usr_me', 'yeonnam')).json.data!.items.map((i) => i.place.placeId)).not.toContain('pl_yn_06');
  });

  test('REQ-04 AC-2: visibility=private 친구 장소는 지역 목록에 없음', async () => {
    // 유나(나만 보기, 맞팔)는 sn_09 3회. 지은을 나만 보기로 바꾸면 지은 기록도 빠진다
    expect((await area('usr_me', 'seongsu')).json.data!.items.some((i) => i.place.placeId === 'pl_sn_09')).toBe(false);
    await prisma.user.update({ where: { id: 'usr_jieun' }, data: { visibility: 'private' } });
    const res = await area('usr_me', 'seongsu');
    for (const item of res.json.data!.items) expect(item.friends.map((f) => f.userId)).toEqual(['usr_minsu']);
    expect(res.json.data!.items.map((i) => i.place.placeId)).not.toContain('pl_sn_04'); // 지은만 간 곳
  });

  test('REQ-04 AC-3: 친구 방문 합계 내림차순, 동률은 최근 방문일 최신순(D-05)', async () => {
    const res = await area('usr_me', 'seongsu');
    // 시드 기대 순서: sn_01(7) > sn_03(4) > sn_04(3, 6일 전) > sn_02(3, 12일 전) > sn_07(2, 4일 전) > sn_08(2, 8일 전) > sn_05(2, 38일 전)
    expect(res.json.data!.items.map((i) => i.place.placeId)).toEqual([
      'pl_sn_01',
      'pl_sn_03',
      'pl_sn_04',
      'pl_sn_02',
      'pl_sn_07',
      'pl_sn_08',
      'pl_sn_05',
    ]);
    // 카드 안 친구는 방문 횟수 순
    expect(res.json.data!.items[0].friends.map((f) => [f.name, f.visitCount])).toEqual([
      ['민수', 4],
      ['지은', 3],
    ]);
  });

  test('REQ-04 AC-4: initialLimit 5, 6곳 이상이면 hasMore', async () => {
    const res = await area('usr_me', 'seongsu');
    expect(res.json.data!.initialLimit).toBe(5);
    expect(res.json.data!.items.length).toBeGreaterThan(5); // 화면은 items.length > initialLimit일 때 [ 더 보기 ]
    const yn = await area('usr_me', 'yeonnam');
    expect(yn.json.data!.items.length).toBeLessThanOrEqual(5);
  });

  test('REQ-04 AC-5: 응답 항목에 친구 이름·횟수 외 수치 필드 없음', async () => {
    const res = await area('usr_me', 'seongsu');
    expect(Object.keys(res.json.data!).sort()).toEqual(['area', 'initialLimit', 'items', 'seeders']);
    for (const item of res.json.data!.items) {
      expect(Object.keys(item).sort()).toEqual(['friends', 'place', 'saved']);
      expect(Object.keys(item.place).sort()).toEqual(['area', 'category', 'name', 'placeId']);
      for (const f of item.friends) expect(Object.keys(f).sort()).toEqual(['lastVisitedAt', 'name', 'userId', 'visitCount']);
    }
    expect(JSON.stringify(res.json)).not.toMatch(/total|sum|saveCount|friendCount|rating|score|rank/i);
  });

  test('REQ-04 AC-7: 친구 목록 0곳이면 동의한 초기 기록자만, 미동의 제외', async () => {
    const res = await area('usr_me', 'euljiro');
    expect(res.json.data!.items).toEqual([]);
    const seeders = res.json.data!.seeders;
    expect(seeders.map((s) => [s.user.userId, s.place.placeId, s.visitCount])).toEqual([
      ['usr_seoyeon', 'pl_ej_01', 3],
      ['usr_seoyeon', 'pl_ej_02', 2],
    ]);
    expect(seeders.some((s) => s.user.userId === 'usr_junho')).toBe(false); // 미동의
    for (const s of seeders) expect(Object.keys(s).sort()).toEqual(['lastVisitedAt', 'place', 'user', 'visitCount']);
    // 친구 목록이 있으면 초기 기록자를 싣지 않는다
    expect((await area('usr_me', 'seongsu')).json.data!.seeders).toEqual([]);
    // 동의했어도 나만 보기로 바꾸면 빠진다
    await prisma.user.update({ where: { id: 'usr_seoyeon' }, data: { visibility: 'private' } });
    expect((await area('usr_me', 'euljiro')).json.data!.seeders).toEqual([]);
  });

  test('REQ-04 AC-7: GET /api/seeder-places는 area 없으면 3개 상권 최대 5행, 잘못된 상권은 INVALID_AREA', async () => {
    setSessionUser('usr_me');
    const all = await callRoute<SeederPlacesResult>(seedersGET, '/api/seeder-places');
    expect(all.json.data!.items.length).toBeLessThanOrEqual(5);
    expect(all.json.data!.items[0]).toMatchObject({ user: { userId: 'usr_seoyeon' }, place: { placeId: 'pl_sn_03' }, visitCount: 5 });
    expect(all.json.data!.items.every((i) => ['usr_seoyeon', 'usr_dohyun'].includes(i.user.userId))).toBe(true);
    const yn = await callRoute<SeederPlacesResult>(seedersGET, '/api/seeder-places?area=yeonnam');
    expect(yn.json.data!.items.map((i) => i.place.placeId)).toEqual(['pl_yn_05', 'pl_yn_04']);
    const bad = await callRoute(seedersGET, '/api/seeder-places?area=outside');
    expect([bad.status, bad.json.error?.code]).toEqual([400, 'INVALID_AREA']);
    const badArea = await area('usr_me', 'gangnam');
    expect([badArea.status, badArea.json.error?.code]).toEqual([400, 'INVALID_AREA']);
  });

  test('REQ-04 D-15-a: 미인증 체크인은 지역 목록·장소 상세 친구 기록·초기 기록자 횟수에 들어가지 않는다', async () => {
    // 민수가 sn_10에 미인증 3건 → PlaceStat 없음 → 목록·상세에 없음
    for (let i = 0; i < 3; i++) {
      await prisma.visit.create({
        data: {
          userId: 'usr_minsu',
          placeId: 'pl_sn_10',
          method: 'search',
          status: 'unverified',
          occurredAt: new Date(NOW.getTime() - (i + 1) * DAY),
          deviceId: 'd',
          clientCheckinId: `unv-${i}-xxxxxxxx`,
        },
      });
    }
    expect((await area('usr_me', 'seongsu')).json.data!.items.map((i) => i.place.placeId)).not.toContain('pl_sn_10');
    expect((await detail('usr_me', 'pl_sn_10')).json.data!.friendRecords).toEqual([]);
    // 지은 sn_01 3회(인증)에 미인증 2건을 더해도 카드·상세는 3회 그대로
    for (let i = 0; i < 2; i++) {
      await prisma.visit.create({
        data: { userId: 'usr_jieun', placeId: 'pl_sn_01', method: 'search', status: 'unverified', occurredAt: NOW, deviceId: 'd', clientCheckinId: `unv-j-${i}-xxxxxx` },
      });
    }
    const card = (await area('usr_me', 'seongsu')).json.data!.items.find((i) => i.place.placeId === 'pl_sn_01')!;
    expect(card.friends.find((f) => f.userId === 'usr_jieun')?.visitCount).toBe(3);
    expect((await detail('usr_me', 'pl_sn_01')).json.data!.friendRecords.find((f) => f.userId === 'usr_jieun')?.visitCount).toBe(3);
    // 초기 기록자: 서연 ej_01 인증 3회 + 미인증 4건 → 여전히 3회, 미인증만 있는 ej_09는 행이 없다
    for (let i = 0; i < 4; i++) {
      for (const placeId of ['pl_ej_01', 'pl_ej_09']) {
        await prisma.visit.create({
          data: { userId: 'usr_seoyeon', placeId, method: 'search', status: 'unverified', occurredAt: NOW, deviceId: 'd', clientCheckinId: `unv-s-${placeId}-${i}-xx` },
        });
      }
    }
    const seeders = (await area('usr_me', 'euljiro')).json.data!.seeders;
    expect(seeders.map((s) => [s.place.placeId, s.visitCount])).toEqual([
      ['pl_ej_01', 3],
      ['pl_ej_02', 2],
    ]);
  });

  test('M3: saved는 내 저장(해제 안 된 것)만 반영', async () => {
    await prisma.save.create({ data: { userId: 'usr_me', placeId: 'pl_sn_03', source: 'friend_list' } });
    await prisma.save.create({ data: { userId: 'usr_me', placeId: 'pl_sn_04', source: 'friend_list', removedAt: NOW } });
    await prisma.save.create({ data: { userId: 'usr_minsu', placeId: 'pl_sn_01', source: 'friend_list' } });
    const saved = Object.fromEntries((await area('usr_me', 'seongsu')).json.data!.items.map((i) => [i.place.placeId, i.saved]));
    expect(saved).toMatchObject({ pl_sn_01: false, pl_sn_03: true, pl_sn_04: false });
  });
});

describe('M3 장소 상세·저장·신고', () => {
  beforeEach(async () => {
    await seedDb(NOW);
  });

  test('REQ-04 AC-8: 장소 상세 친구 기록은 2회 이상·나만 보기 제외, 없으면 빈 배열', async () => {
    const d = (await detail('usr_me', 'pl_sn_01')).json.data!;
    expect(d.friendRecords.map((f) => [f.name, f.visitCount])).toEqual([
      ['민수', 4],
      ['지은', 3],
    ]);
    expect(d.place).toMatchObject({ placeId: 'pl_sn_01', area: 'seongsu', lat: expect.any(Number), lng: expect.any(Number) });
    expect((await detail('usr_me', 'pl_sn_06')).json.data!.friendRecords).toEqual([]); // 민수 1회
    expect((await detail('usr_me', 'pl_sn_10')).json.data!.friendRecords).toEqual([]); // 도윤 친구 아님
    expect((await detail('usr_me', 'pl_ej_01')).json.data!.friendRecords).toEqual([]); // 초기 기록자는 친구 기록이 아님
    // 내 기록: 방문 0회면 null, 있으면 횟수·최근 방문일
    expect((await detail('usr_me', 'pl_sn_01')).json.data!.myRecord).toBeNull();
    expect((await detail('usr_me', 'pl_yn_06')).json.data!.myRecord).toMatchObject({ visitCount: 2 });
    const nf = await detail('usr_me', 'pl_nope');
    expect([nf.status, nf.json.error?.code]).toEqual([404, 'PLACE_NOT_FOUND']);
  });

  test('REQ-06 AC-6: 나만 보기 친구는 상세 응답에 흔적 없음', async () => {
    // 유나(맞팔, 나만 보기)만 간 sn_09: 친구 기록이 없는 장소와 같은 응답
    const yuna = (await detail('usr_me', 'pl_sn_09')).json.data!;
    const none = (await detail('usr_me', 'pl_sn_10')).json.data!;
    expect(yuna.friendRecords).toEqual([]);
    expect(Object.keys(yuna).sort()).toEqual(Object.keys(none).sort());
    expect(JSON.stringify(yuna)).not.toMatch(/usr_yuna|유나|private|visibility|hidden/);
    // 지은을 나만 보기로 바꾸면 sn_01 상세에서 지은만 조용히 빠진다
    await prisma.user.update({ where: { id: 'usr_jieun' }, data: { visibility: 'private' } });
    const d = (await detail('usr_me', 'pl_sn_01')).json.data!;
    expect(d.friendRecords.map((f) => f.userId)).toEqual(['usr_minsu']);
    expect(JSON.stringify(d)).not.toMatch(/usr_jieun|지은|private/);
  });

  test('REQ-07 AC-1: 저장 시 place_saved(source) 1회', async () => {
    setSessionUser('usr_me');
    const save = (source: string) =>
      callRoute<SaveResult>(savePOST, '/api/saves', {
        body: { placeId: 'pl_sn_01', source },
        headers: { 'X-Dasigam-Session': 's_home' },
      });
    expect((await save('friend_list')).json).toEqual({ data: { placeId: 'pl_sn_01', saved: true }, error: null });
    expect((await save('friend_list')).json.data).toEqual({ placeId: 'pl_sn_01', saved: true }); // 이미 저장: 이벤트 없음
    let evts = await eventsByName('place_saved');
    expect(evts).toHaveLength(1);
    expect(evts[0].props).toEqual({
      user_id: 'usr_me',
      place_id: 'pl_sn_01',
      source: 'friend_list',
      session_id: 's_home',
      saved_at: expect.any(String),
    });
    expect((await detail('usr_me', 'pl_sn_01')).json.data!.saved).toBe(true);

    // 해제: 행은 남고 removedAt 기록, 이벤트 없음
    setSessionUser('usr_me');
    const del = await callRoute<SaveResult>(saveDELETE, '/api/saves/pl_sn_01', { method: 'DELETE', params: { placeId: 'pl_sn_01' } });
    expect(del.json.data).toEqual({ placeId: 'pl_sn_01', saved: false });
    const row = await prisma.save.findFirstOrThrow({ where: { userId: 'usr_me', placeId: 'pl_sn_01' } });
    expect(row.removedAt).not.toBeNull();
    expect((await detail('usr_me', 'pl_sn_01')).json.data!.saved).toBe(false);

    // 다시 저장(장소 상세에서): savedAt 새로, 이벤트 1회 더(source=place_detail)
    setSessionUser('usr_me');
    await save('place_detail');
    evts = await eventsByName('place_saved');
    expect(evts.map((e) => e.props.source)).toEqual(['friend_list', 'place_detail']);
    const again = await prisma.save.findFirstOrThrow({ where: { userId: 'usr_me', placeId: 'pl_sn_01' } });
    expect(again.removedAt).toBeNull();
    expect(again.savedAt.getTime()).toBeGreaterThanOrEqual(row.savedAt.getTime());

    // 오류
    setSessionUser('usr_me');
    const bad = await callRoute(savePOST, '/api/saves', { body: { placeId: 'pl_sn_01', source: 'ranking' } });
    expect([bad.status, bad.json.error?.code]).toEqual([400, 'VALIDATION_ERROR']);
    const nf = await callRoute(savePOST, '/api/saves', { body: { placeId: 'pl_nope', source: 'friend_list' } });
    expect([nf.status, nf.json.error?.code]).toEqual([404, 'PLACE_NOT_FOUND']);
  });

  test('REQ-10 AC-5: 같은 사람 반복 신고는 1건, 서로 다른 3명이면 needsCheck', async () => {
    for (let i = 0; i < 3; i++) {
      const r = await report('usr_me', 'pl_sn_02');
      expect(r.json).toEqual({ data: { received: true }, error: null });
    }
    await report('usr_minsu', 'pl_sn_02');
    expect(await prisma.report.count({ where: { placeId: 'pl_sn_02' } })).toBe(2);
    expect((await detail('usr_me', 'pl_sn_02')).json.data!.needsCheck).toBe(false);
    await report('usr_jieun', 'pl_sn_02');
    expect((await detail('usr_me', 'pl_sn_02')).json.data!.needsCheck).toBe(true);
    const nf = await report('usr_me', 'pl_nope');
    expect([nf.status, nf.json.error?.code]).toEqual([404, 'PLACE_NOT_FOUND']);
  });

  test('M3: 로그인하지 않으면 401', async () => {
    setSessionUser(null);
    const r = await callRoute(areaGET, '/api/areas/seongsu/friend-places', { params: { area: 'seongsu' } });
    expect([r.status, r.json.error?.code]).toEqual([401, 'UNAUTHENTICATED']);
  });
});

describe('M3 정적 검사', () => {
  test('REQ-06 AC-4: 홈·지역 목록 코드에 위치 API 호출 없음(정적 검사)', () => {
    const root = process.cwd();
    const targets = [
      'src/server/services/area-list.ts',
      'src/server/services/seeders.ts',
      'src/server/services/place-detail.ts',
      'src/app/api/areas',
      'src/app/api/seeder-places',
      'src/app/(app)/page.tsx',
      'src/components/home',
    ].map((p) => path.join(root, p));
    const files: string[] = [];
    const walk = (p: string) => {
      if (!existsSync(p)) return;
      if (statSync(p).isDirectory()) for (const n of readdirSync(p)) walk(path.join(p, n));
      else if (/\.(ts|tsx)$/.test(p)) files.push(p);
    };
    targets.forEach(walk);
    expect(files.length).toBeGreaterThan(0);
    for (const f of files) {
      const src = readFileSync(f, 'utf8');
      expect(src, f).not.toMatch(/navigator\.geolocation|getCurrentPosition|watchPosition|places\/nearby|lib\/geolocation/);
    }
  });
});
