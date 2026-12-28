// M1 체크인·재방문 집계·예외 가드 (REQ-01, REQ-02, REQ-07 AC-2, REQ-10 AC-2~4, REQ-12)
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { prisma } from '../helpers/db';
import { baseFixture, eventsByName, newCheckinId, placeById } from '../helpers/fixtures';
import { callRoute } from '../helpers/route';
import { setSessionUser } from '../helpers/session-mock';
import { issueLocationProof } from '@/server/location-proof';
import type { CheckinResult, NearbyResult } from '@/types/api';

vi.mock('@/server/auth-session', async () => (await import('../helpers/session-mock')).sessionMockModule);

const { POST: nearbyPOST } = await import('@/app/api/places/nearby/route');
const { POST: checkinPOST } = await import('@/app/api/checkins/route');
const { PATCH: memoPATCH } = await import('@/app/api/visits/[visitId]/memo/route');

const H = 60 * 60 * 1000;
const T0 = new Date('2026-11-22T03:00:00.000Z'); // KST 12:00

function setNow(d: Date) {
  vi.setSystemTime(d);
}

async function nearby(userId: string, placeId: string) {
  setSessionUser(userId);
  const p = placeById(placeId);
  const res = await callRoute<NearbyResult>(nearbyPOST, '/api/places/nearby', { body: { lat: p.lat, lng: p.lng } });
  expect(res.status).toBe(200);
  return res.json.data!;
}

async function checkinByLocation(
  userId: string,
  placeId: string,
  opts: { device?: string; clientCheckinId?: string; extra?: Record<string, unknown> } = {},
) {
  const { locationProof } = await nearby(userId, placeId);
  setSessionUser(userId);
  return callRoute<CheckinResult>(checkinPOST, '/api/checkins', {
    body: {
      clientCheckinId: opts.clientCheckinId ?? newCheckinId(),
      placeId,
      method: 'location',
      locationProof,
      receiptId: null,
      tapCount: 3,
      entryPoint: 'home',
      wasOffline: false,
      ...opts.extra,
    },
    cookies: { dg_device: opts.device ?? `dev_${userId}`, dg_anon: 'anon_t' },
    headers: { 'X-Dasigam-Session': 's_test' },
  });
}

describe('POST /api/checkins', () => {
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    setNow(T0);
    await baseFixture();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  test('REQ-01 AC-4: placeId 없으면 PLACE_REQUIRED, Visit 미생성', async () => {
    setSessionUser('usr_me');
    for (const placeId of [undefined, null, '']) {
      const res = await callRoute(checkinPOST, '/api/checkins', {
        body: { clientCheckinId: newCheckinId(), placeId, method: 'location', locationProof: 'x.y' },
      });
      expect(res.status).toBe(400);
      expect(res.json.error?.code).toBe('PLACE_REQUIRED');
    }
    expect(await prisma.visit.count()).toBe(0);
    expect(await prisma.event.count()).toBe(0);
  });

  test('M1: 로그인하지 않으면 401 UNAUTHENTICATED', async () => {
    setSessionUser(null);
    const res = await callRoute(checkinPOST, '/api/checkins', { body: { placeId: 'pl_sn_01' } });
    expect(res.status).toBe(401);
    expect(res.json.error?.code).toBe('UNAUTHENTICATED');
  });

  test('M1: 없는 장소는 PLACE_NOT_FOUND', async () => {
    setSessionUser('usr_me');
    const res = await callRoute(checkinPOST, '/api/checkins', {
      body: { clientCheckinId: newCheckinId(), placeId: 'pl_nope', method: 'location', locationProof: 'x.y' },
    });
    expect(res.status).toBe(404);
    expect(res.json.error?.code).toBe('PLACE_NOT_FOUND');
  });

  test('REQ-02 AC-6: 1회째 응답 visitCount 1, promoted false', async () => {
    const res = await checkinByLocation('usr_me', 'pl_sn_01');
    expect(res.status).toBe(200);
    expect(res.json.data).toMatchObject({
      placeId: 'pl_sn_01',
      placeName: placeById('pl_sn_01').name,
      area: 'seongsu',
      status: 'counted',
      heldReason: null,
      visitCount: 1,
      lastVisitedAt: T0.toISOString(),
      promoted: false,
      replayed: false,
    });
  });

  test('REQ-02 AC-1: 같은 장소 재체크인은 visitCount+1, PlaceStat 행 1개 유지', async () => {
    await checkinByLocation('usr_me', 'pl_sn_01');
    setNow(new Date(T0.getTime() + 24 * H));
    const res = await checkinByLocation('usr_me', 'pl_sn_01');
    expect(res.json.data?.visitCount).toBe(2);
    expect(res.json.data?.lastVisitedAt).toBe(new Date(T0.getTime() + 24 * H).toISOString());
    const stats = await prisma.placeStat.findMany({ where: { userId: 'usr_me', placeId: 'pl_sn_01' } });
    expect(stats).toHaveLength(1);
    expect(stats[0].visitCount).toBe(2);
    expect(await prisma.visit.count({ where: { userId: 'usr_me', placeId: 'pl_sn_01' } })).toBe(2);
  });

  test('REQ-02 AC-2: 2회째만 promoted true, 3회째 false', async () => {
    const r1 = await checkinByLocation('usr_me', 'pl_sn_01');
    setNow(new Date(T0.getTime() + 24 * H));
    const r2 = await checkinByLocation('usr_me', 'pl_sn_01');
    setNow(new Date(T0.getTime() + 48 * H));
    const r3 = await checkinByLocation('usr_me', 'pl_sn_01');
    expect([r1, r2, r3].map((r) => [r.json.data?.visitCount, r.json.data?.promoted])).toEqual([
      [1, false],
      [2, true],
      [3, false],
    ]);
    const evts = await eventsByName('checkin_completed');
    expect(evts.map((e) => [e.props.visit_count, e.props.is_promoted])).toEqual([
      [1, false],
      [2, true],
      [3, false],
    ]);
  });

  test('REQ-10 AC-2: 이미 기록한 장소 재체크인이 막히지 않는다', async () => {
    for (let i = 0; i < 4; i++) {
      setNow(new Date(T0.getTime() + i * 24 * H));
      const res = await checkinByLocation('usr_me', 'pl_yn_02');
      expect(res.status).toBe(200);
      expect(res.json.error).toBeNull();
      expect(res.json.data?.status).toBe('counted');
    }
    expect((await prisma.placeStat.findFirstOrThrow({ where: { userId: 'usr_me', placeId: 'pl_yn_02' } })).visitCount).toBe(4);
  });

  test('REQ-10 AC-4: 같은 사용자·장소 4시간 이내(정각 포함) held same_user_within_4h, 4시간 1초 뒤 counted', async () => {
    await checkinByLocation('usr_me', 'pl_sn_01');
    setNow(new Date(T0.getTime() + 4 * H));
    const held = await checkinByLocation('usr_me', 'pl_sn_01');
    expect(held.json.data).toMatchObject({ status: 'held', heldReason: 'same_user_within_4h', visitCount: 1, promoted: false });

    // 보류 방문(4h 시점)과 4시간 1초 떨어진 시각. 상태 무관하게 직전 방문 기준이므로 8h+1s
    setNow(new Date(T0.getTime() + 8 * H + 1000));
    const counted = await checkinByLocation('usr_me', 'pl_sn_01');
    expect(counted.json.data).toMatchObject({ status: 'counted', heldReason: null, visitCount: 2, promoted: true });
  });

  test('REQ-10 AC-4: 첫 방문 뒤 4시간 1초는 counted', async () => {
    await checkinByLocation('usr_me', 'pl_sn_01');
    setNow(new Date(T0.getTime() + 4 * H + 1000));
    const res = await checkinByLocation('usr_me', 'pl_sn_01');
    expect(res.json.data).toMatchObject({ status: 'counted', visitCount: 2 });
  });

  test('REQ-02 AC-3: held 체크인은 visitCount·lastVisitedAt 불변', async () => {
    await checkinByLocation('usr_me', 'pl_sn_01');
    const before = await prisma.placeStat.findFirstOrThrow({ where: { userId: 'usr_me', placeId: 'pl_sn_01' } });
    setNow(new Date(T0.getTime() + H));
    const res = await checkinByLocation('usr_me', 'pl_sn_01');
    expect(res.json.data?.status).toBe('held');
    expect(res.json.data?.visitCount).toBe(1);
    expect(res.json.data?.lastVisitedAt).toBe(T0.toISOString());
    const after = await prisma.placeStat.findFirstOrThrow({ where: { userId: 'usr_me', placeId: 'pl_sn_01' } });
    expect(after.visitCount).toBe(before.visitCount);
    expect(after.lastVisitedAt).toEqual(before.lastVisitedAt);
    // 보류도 지우지 않고 행으로 남긴다
    expect(await prisma.visit.count({ where: { status: 'held' } })).toBe(1);
  });

  test('REQ-10 AC-4: 같은 기기 같은 날 3번째 계정부터 held device_multi_account, 앞선 2계정 소급 없음', async () => {
    const device = 'dev_shared';
    const results: Array<[string, string | undefined, string | null | undefined]> = [];
    for (const [i, u] of ['usr_a', 'usr_b', 'usr_c', 'usr_d'].entries()) {
      setNow(new Date(T0.getTime() + i * 10 * 60 * 1000));
      const r = await checkinByLocation(u, 'pl_ej_01', { device });
      results.push([u, r.json.data?.status, r.json.data?.heldReason]);
    }
    expect(results).toEqual([
      ['usr_a', 'counted', null],
      ['usr_b', 'counted', null],
      ['usr_c', 'held', 'device_multi_account'],
      ['usr_d', 'held', 'device_multi_account'],
    ]);
    // 앞선 두 계정은 그대로 counted, 집계도 유지
    const visits = await prisma.visit.findMany({ where: { placeId: 'pl_ej_01' }, orderBy: { occurredAt: 'asc' } });
    expect(visits.map((v) => [v.userId, v.status])).toEqual([
      ['usr_a', 'counted'],
      ['usr_b', 'counted'],
      ['usr_c', 'held'],
      ['usr_d', 'held'],
    ]);
    expect(await prisma.placeStat.count({ where: { placeId: 'pl_ej_01' } })).toBe(2);

    // 다른 장소·다음 날(KST)은 따로 센다
    setNow(new Date(T0.getTime() + H));
    expect((await checkinByLocation('usr_c', 'pl_ej_02', { device })).json.data?.status).toBe('counted');
    setNow(new Date('2026-11-22T15:00:00.000Z')); // KST 11-23 00:00
    expect((await checkinByLocation('usr_c', 'pl_ej_01', { device })).json.data?.status).toBe('counted');
  });

  test('REQ-10 AC-4: held면 checkin_held만 기록되고 checkin_completed 없음', async () => {
    await checkinByLocation('usr_me', 'pl_sn_01');
    setNow(new Date(T0.getTime() + H));
    await checkinByLocation('usr_me', 'pl_sn_01');
    const completed = await eventsByName('checkin_completed');
    const held = await eventsByName('checkin_held');
    expect(completed).toHaveLength(1);
    expect(held).toHaveLength(1);
    expect(held[0].props).toEqual({ user_id: 'usr_me', place_id: 'pl_sn_01', reason: 'same_user_within_4h' });
  });

  test('REQ-10 AC-3: 같은 clientCheckinId 재전송은 replayed, 방문·이벤트 중복 없음', async () => {
    const id = newCheckinId();
    const { locationProof } = await nearby('usr_me', 'pl_sn_03');
    const body = { clientCheckinId: id, placeId: 'pl_sn_03', method: 'location', locationProof, tapCount: 3, wasOffline: true };
    // 오프라인 큐: 2일 뒤 반영되면 방문 시각은 서버 수신 시각(D-15-b). 큐에 담은 시각은 참고값으로만
    setNow(new Date(T0.getTime() + 48 * H));
    setSessionUser('usr_me');
    const queued = { ...body, capturedAt: T0.toISOString() };
    const first = await callRoute<CheckinResult>(checkinPOST, '/api/checkins', { body: queued, cookies: { dg_device: 'dev_me' } });
    const again = await callRoute<CheckinResult>(checkinPOST, '/api/checkins', { body: queued, cookies: { dg_device: 'dev_me' } });
    expect(first.json.data).toMatchObject({
      visitCount: 1,
      replayed: false,
      lastVisitedAt: new Date(T0.getTime() + 48 * H).toISOString(),
    });
    expect((await prisma.visit.findFirstOrThrow()).clientCapturedAt).toEqual(T0);
    expect(again.json.data).toEqual({ ...first.json.data, replayed: true });
    expect(await prisma.visit.count()).toBe(1);
    const evts = await eventsByName('checkin_completed');
    expect(evts).toHaveLength(1);
    expect(evts[0].props.was_offline).toBe(true);
    expect((await prisma.visit.findFirstOrThrow()).wasOffline).toBe(true);
  });

  test('REQ-10 AC-3: 승격 체크인 재전송도 같은 결과(promoted true)를 돌려준다', async () => {
    await checkinByLocation('usr_me', 'pl_sn_01');
    setNow(new Date(T0.getTime() + 24 * H));
    const id = newCheckinId();
    const first = await checkinByLocation('usr_me', 'pl_sn_01', { clientCheckinId: id });
    setNow(new Date(T0.getTime() + 72 * H));
    await checkinByLocation('usr_me', 'pl_sn_01');
    const replay = await checkinByLocation('usr_me', 'pl_sn_01', { clientCheckinId: id });
    expect(replay.json.data).toEqual({ ...first.json.data, replayed: true });
  });

  test('M1: locationProof 서명 불일치·남의 proof·7일 초과는 LOCATION_PROOF_INVALID, 후보 밖 장소는 LOCATION_TOO_FAR', async () => {
    setSessionUser('usr_me');
    const send = (locationProof: string | null, placeId = 'pl_sn_01') =>
      callRoute(checkinPOST, '/api/checkins', {
        body: { clientCheckinId: newCheckinId(), placeId, method: 'location', locationProof },
      });
    const mine = issueLocationProof('usr_me', ['pl_sn_01'], T0);
    const [body, sig] = mine.split('.');
    expect((await send(null)).json.error?.code).toBe('LOCATION_PROOF_INVALID');
    expect((await send(`${body}.${sig.slice(0, -2)}xx`)).json.error?.code).toBe('LOCATION_PROOF_INVALID');
    expect((await send(issueLocationProof('usr_a', ['pl_sn_01'], T0))).json.error?.code).toBe('LOCATION_PROOF_INVALID');
    expect((await send(issueLocationProof('usr_me', ['pl_sn_01'], new Date(T0.getTime() - 7 * 24 * H - 1000)))).json.error?.code).toBe(
      'LOCATION_PROOF_INVALID',
    );
    const far = await send(mine, 'pl_yn_01');
    expect(far.status).toBe(400);
    expect(far.json.error?.code).toBe('LOCATION_TOO_FAR');
    expect(await prisma.visit.count()).toBe(0);
  });

  test('EX-11: 상권 밖 장소도 같은 처리(area outside)', async () => {
    const res = await checkinByLocation('usr_me', 'pl_out_03');
    expect(res.json.data).toMatchObject({ status: 'counted', area: 'outside', visitCount: 1 });
    expect((await eventsByName('checkin_completed'))[0].props.area).toBe('outside');
  });

  test('REQ-07 AC-2: 저장 후 30일 안 체크인은 saved_within_30d true', async () => {
    await prisma.save.create({
      data: { userId: 'usr_me', placeId: 'pl_sn_01', source: 'friend_list', savedAt: new Date(T0.getTime() - 10 * 24 * H) },
    });
    await prisma.save.create({
      data: { userId: 'usr_me', placeId: 'pl_sn_02', source: 'friend_list', savedAt: new Date(T0.getTime() - 31 * 24 * H) },
    });
    await prisma.save.create({
      data: {
        userId: 'usr_me',
        placeId: 'pl_sn_03',
        source: 'place_detail',
        savedAt: new Date(T0.getTime() - 2 * 24 * H),
        removedAt: new Date(T0.getTime() - 24 * H),
      },
    });
    await checkinByLocation('usr_me', 'pl_sn_01');
    await checkinByLocation('usr_me', 'pl_sn_02');
    await checkinByLocation('usr_me', 'pl_sn_03');
    await checkinByLocation('usr_me', 'pl_sn_04');
    const evts = await eventsByName('checkin_completed');
    expect(Object.fromEntries(evts.map((e) => [e.props.place_id, e.props.saved_within_30d]))).toEqual({
      pl_sn_01: true,
      pl_sn_02: false,
      pl_sn_03: false,
      pl_sn_04: false,
    });
  });

  test('M1: checkin_completed 속성은 사전 9개 그대로이고 클라이언트 횟수 값을 받지 않는다', async () => {
    await checkinByLocation('usr_me', 'pl_sn_01', { extra: { visitCount: 99, tapCount: 2 } });
    const [e] = await eventsByName('checkin_completed');
    expect(e.props).toEqual({
      user_id: 'usr_me',
      place_id: 'pl_sn_01',
      area: 'seongsu',
      method: 'location',
      visit_count: 1,
      is_promoted: false,
      tap_count: 2,
      saved_within_30d: false,
      was_offline: false,
    });
    expect(e.sessionId).toBe('s_test');
    expect(e.anonId).toBe('anon_t');
  });

  test('REQ-12 AC-1: 메모 없이 체크인이 완료되고 memo는 null', async () => {
    const res = await checkinByLocation('usr_me', 'pl_sn_01');
    expect(res.json.data?.status).toBe('counted');
    expect((await prisma.visit.findFirstOrThrow()).memo).toBeNull();
  });

  test('REQ-12 AC-2: 41자 메모는 MEMO_TOO_LONG', async () => {
    const res = await checkinByLocation('usr_me', 'pl_sn_01');
    const visitId = res.json.data!.visitId;
    const patch = (memo: unknown, user = 'usr_me', id = visitId) => {
      setSessionUser(user);
      return callRoute(memoPATCH, `/api/visits/${id}/memo`, { method: 'PATCH', body: { memo }, params: { visitId: id } });
    };
    const tooLong = await patch('가'.repeat(41));
    expect(tooLong.status).toBe(400);
    expect(tooLong.json.error?.code).toBe('MEMO_TOO_LONG');
    expect((await prisma.visit.findUniqueOrThrow({ where: { id: visitId } })).memo).toBeNull();

    const okRes = await patch('국물 진함');
    expect(okRes.json).toEqual({ data: { visitId, memo: '국물 진함' }, error: null });
    expect((await patch('', 'usr_me')).json.data).toEqual({ visitId, memo: null });

    const other = await patch('남의 메모', 'usr_a');
    expect(other.status).toBe(404);
    expect(other.json.error?.code).toBe('NOT_FOUND');
  });
});
