// D-15 미인증 체크인·서버 수신 시각 (정오표 D-15-a·b, api_contract v3.1, QA M1 D-1)
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { afterAll, afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { rmSync } from 'node:fs';
import { prisma } from '../helpers/db';
import { baseFixture, eventsByName, newCheckinId, placeById } from '../helpers/fixtures';
import { callRoute } from '../helpers/route';
import { setSessionUser } from '../helpers/session-mock';
import type { CheckinRequest, CheckinResult, NearbyResult, ReceiptUploadResult } from '@/types/api';

vi.mock('@/server/auth-session', async () => (await import('../helpers/session-mock')).sessionMockModule);

const { POST: nearbyPOST } = await import('@/app/api/places/nearby/route');
const { POST: receiptsPOST } = await import('@/app/api/receipts/route');
const { POST: checkinPOST } = await import('@/app/api/checkins/route');

const H = 60 * 60 * 1000;
const T0 = new Date('2026-11-22T03:00:00.000Z');
const UNREADABLE = readFileSync(path.resolve(process.cwd(), 'fixtures/receipts/unreadable.jpg'));
const STORAGE_ROOT = path.resolve(process.cwd(), process.env.RECEIPT_STORAGE_DIR ?? 'storage/test-receipts');

const setNow = (d: Date) => vi.setSystemTime(d);

async function unreadableReceipt(userId: string, capturedAt?: string) {
  setSessionUser(userId);
  const fd = new FormData();
  fd.set('image', new File([new Uint8Array(UNREADABLE)], 'photo.jpg', { type: 'image/jpeg' }));
  if (capturedAt) fd.set('capturedAt', capturedAt);
  const r = await callRoute<ReceiptUploadResult>(receiptsPOST, '/api/receipts', { body: fd });
  expect(r.json.data?.status).toBe('unreadable');
  return r.json.data!.receiptId;
}

async function checkin(userId: string, body: Partial<CheckinRequest>) {
  setSessionUser(userId);
  return callRoute<CheckinResult>(checkinPOST, '/api/checkins', {
    body: { clientCheckinId: newCheckinId(), tapCount: 3, ...body },
    cookies: { dg_device: `dev_${userId}` },
  });
}

async function searchCheckin(userId: string, placeId: string, capturedAt?: string) {
  const receiptId = await unreadableReceipt(userId, capturedAt);
  return checkin(userId, { placeId, method: 'search', receiptId, capturedAt });
}

async function locationCheckin(userId: string, placeId: string, capturedAt?: string) {
  setSessionUser(userId);
  const p = placeById(placeId);
  const near = await callRoute<NearbyResult>(nearbyPOST, '/api/places/nearby', { body: { lat: p.lat, lng: p.lng } });
  return checkin(userId, { placeId, method: 'location', locationProof: near.json.data!.locationProof, capturedAt });
}

describe('D-15 미인증 체크인과 서버 수신 시각', () => {
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    setNow(T0);
    await baseFixture();
  });
  afterEach(() => {
    vi.useRealTimers();
  });
  afterAll(() => {
    rmSync(STORAGE_ROOT, { recursive: true, force: true });
  });

  test('REQ-02 D-15-a: 인식 실패 영수증 2장 + 같은 장소 search 2회는 promoted false(QA M1 D-1 S2·S3)', async () => {
    // QA 재현: 아무 사진 두 장 → 검색으로 같은 장소 2회, 촬영 시각을 하루 떨어뜨려 보내도
    const r1 = await searchCheckin('usr_me', 'pl_sn_01', new Date(T0.getTime() - 48 * H).toISOString());
    setNow(new Date(T0.getTime() + 10 * 60 * 1000));
    const r2 = await searchCheckin('usr_me', 'pl_sn_01', new Date(T0.getTime() - 24 * H).toISOString());
    for (const r of [r1, r2]) {
      expect(r.json.data).toMatchObject({ status: 'unverified', heldReason: null, visitCount: 0, lastVisitedAt: null, promoted: false });
    }
    expect(await prisma.placeStat.count({ where: { userId: 'usr_me' } })).toBe(0);
    expect(await prisma.visit.count({ where: { userId: 'usr_me', status: 'unverified' } })).toBe(2);
    const evts = await eventsByName('checkin_completed');
    expect(evts.map((e) => [e.props.method, e.props.visit_count, e.props.is_promoted])).toEqual([
      ['search', 0, false],
      ['search', 0, false],
    ]);
    expect(await eventsByName('checkin_held')).toHaveLength(0);
  });

  test('REQ-02 D-15-a: search 체크인은 unverified, PlaceStat 불변', async () => {
    await locationCheckin('usr_me', 'pl_sn_01');
    setNow(new Date(T0.getTime() + 24 * H));
    const u = await searchCheckin('usr_me', 'pl_sn_01');
    expect(u.json.data).toMatchObject({ status: 'unverified', visitCount: 1, lastVisitedAt: T0.toISOString(), promoted: false });
    const stat = await prisma.placeStat.findFirstOrThrow({ where: { userId: 'usr_me', placeId: 'pl_sn_01' } });
    expect([stat.visitCount, stat.lastVisitedAt]).toEqual([1, T0]);

    // 다음 인증 체크인이 2회째 → 승격(미인증은 횟수에도, 4시간 '직전 방문'에도 들어가지 않는다)
    setNow(new Date(T0.getTime() + 24 * H + 30 * 60 * 1000));
    const c = await locationCheckin('usr_me', 'pl_sn_01');
    expect(c.json.data).toMatchObject({ status: 'counted', visitCount: 2, promoted: true });
  });

  test('REQ-02 D-15-a: unverified면 checkin_completed(method=search, is_promoted=false) 1회, checkin_held 없음', async () => {
    await locationCheckin('usr_me', 'pl_sn_01');
    setNow(new Date(T0.getTime() + H)); // 4시간 이내지만 미인증은 보류 판정을 하지 않는다
    const u = await searchCheckin('usr_me', 'pl_sn_01');
    expect(u.json.data).toMatchObject({ status: 'unverified', heldReason: null, promoted: false });
    expect(await eventsByName('checkin_held')).toHaveLength(0);
    const search = (await eventsByName('checkin_completed')).filter((e) => e.props.method === 'search');
    expect(search.map((e) => [e.props.is_promoted, e.props.visit_count])).toEqual([[false, 1]]);
  });

  test('REQ-10 AC-4: unverified 방문은 4시간 직전 방문·기기 계정 수에서 빠진다(search 직후 location은 counted)', async () => {
    // 같은 사용자: search 직후(10분) location → counted
    await searchCheckin('usr_me', 'pl_sn_01');
    setNow(new Date(T0.getTime() + 10 * 60 * 1000));
    expect((await locationCheckin('usr_me', 'pl_sn_01')).json.data).toMatchObject({ status: 'counted', visitCount: 1 });
    // 같은 기기: 미인증 2계정 뒤 세 번째 계정의 location은 인증 계정 1번째라 counted
    const device = 'dev_shared';
    for (const u of ['usr_a', 'usr_b']) {
      setSessionUser(u);
      const receiptId = await unreadableReceipt(u);
      setSessionUser(u);
      await callRoute(checkinPOST, '/api/checkins', {
        body: { clientCheckinId: newCheckinId(), placeId: 'pl_ej_01', method: 'search', receiptId },
        cookies: { dg_device: device },
      });
    }
    setSessionUser('usr_c');
    const p = placeById('pl_ej_01');
    const near = await callRoute<NearbyResult>(nearbyPOST, '/api/places/nearby', { body: { lat: p.lat, lng: p.lng } });
    const r = await callRoute<CheckinResult>(checkinPOST, '/api/checkins', {
      body: { clientCheckinId: newCheckinId(), placeId: 'pl_ej_01', method: 'location', locationProof: near.json.data!.locationProof },
      cookies: { dg_device: device },
    });
    expect(r.json.data).toMatchObject({ status: 'counted', heldReason: null });
  });

  test('REQ-10 D-15-b: occurredAt은 서버 수신 시각, capturedAt을 50시간 전으로 보내도 clientCapturedAt에만 저장', async () => {
    const back = new Date(T0.getTime() - 50 * H);
    const r = await locationCheckin('usr_me', 'pl_sn_01', back.toISOString());
    expect(r.json.data?.lastVisitedAt).toBe(T0.toISOString());
    const v = await prisma.visit.findFirstOrThrow({ where: { userId: 'usr_me' } });
    expect(v.occurredAt).toEqual(T0);
    expect(v.clientCapturedAt).toEqual(back);
  });

  test('REQ-10 D-15-b: 오프라인 재전송 체크인도 occurredAt = 서버 수신 시각', async () => {
    // 오프라인 중 proof를 받아 큐에 넣고 2일 뒤 연결되어 전송
    const p = placeById('pl_yn_01');
    setSessionUser('usr_me');
    const near = await callRoute<NearbyResult>(nearbyPOST, '/api/places/nearby', { body: { lat: p.lat, lng: p.lng } });
    const later = new Date(T0.getTime() + 48 * H);
    setNow(later);
    const r = await checkin('usr_me', {
      placeId: 'pl_yn_01',
      method: 'location',
      locationProof: near.json.data!.locationProof,
      wasOffline: true,
      capturedAt: T0.toISOString(),
    });
    expect(r.json.data).toMatchObject({ status: 'counted', lastVisitedAt: later.toISOString() });
    const v = await prisma.visit.findFirstOrThrow({ where: { userId: 'usr_me' } });
    expect([v.occurredAt, v.evidenceAt, v.clientCapturedAt, v.wasOffline]).toEqual([later, T0, T0, true]);
  });

  test('REQ-10 AC-4 Q-14(a): 같은 proof를 4시간 뒤 다시 보내도 증거 시각이 같아 held', async () => {
    // 한 번 받은 proof(유효 7일)로 4시간 넘겨 재전송하는 우회(tech_design Q-14)
    const p = placeById('pl_sn_01');
    setSessionUser('usr_me');
    const near = await callRoute<NearbyResult>(nearbyPOST, '/api/places/nearby', { body: { lat: p.lat, lng: p.lng } });
    const proof = near.json.data!.locationProof;
    expect((await checkin('usr_me', { placeId: 'pl_sn_01', method: 'location', locationProof: proof })).json.data?.status).toBe('counted');
    setNow(new Date(T0.getTime() + 5 * H));
    const replay = await checkin('usr_me', { placeId: 'pl_sn_01', method: 'location', locationProof: proof });
    expect(replay.json.data).toMatchObject({ status: 'held', heldReason: 'same_user_within_4h', visitCount: 1, promoted: false });
    // 같은 자리에서 몇 분 간격으로 받아 둔 다른 proof도 마찬가지
    setNow(T0);
    const near2 = await callRoute<NearbyResult>(nearbyPOST, '/api/places/nearby', { body: { lat: p.lat, lng: p.lng } });
    setNow(new Date(T0.getTime() + 9 * H));
    const other = await checkin('usr_me', { placeId: 'pl_sn_01', method: 'location', locationProof: near2.json.data!.locationProof });
    expect(other.json.data).toMatchObject({ status: 'held', heldReason: 'same_user_within_4h' });
    expect((await prisma.placeStat.findFirstOrThrow({ where: { userId: 'usr_me', placeId: 'pl_sn_01' } })).visitCount).toBe(1);
    // 보류 방문(9시간 시점)에서도 4시간 넘게 떨어진 새 proof는 counted → 승격
    setNow(new Date(T0.getTime() + 13 * H + 1000));
    const fresh = await locationCheckin('usr_me', 'pl_sn_01');
    expect(fresh.json.data).toMatchObject({ status: 'counted', visitCount: 2, promoted: true });
  });

  test('REQ-10 AC-4 Q-14(a): 영수증 증거 시각은 업로드 시각, 같은 시각대 영수증 2장을 늦게 써도 held', async () => {
    const fixture = readFileSync(path.resolve(process.cwd(), 'fixtures/receipts/pl_sn_01.jpg'));
    const upload = async () => {
      setSessionUser('usr_me');
      const fd = new FormData();
      fd.set('image', new File([new Uint8Array(fixture)], 'pl_sn_01.jpg', { type: 'image/jpeg' }));
      return (await callRoute<ReceiptUploadResult>(receiptsPOST, '/api/receipts', { body: fd })).json.data!.receiptId;
    };
    const r1 = await upload();
    const r2 = await upload();
    expect((await checkin('usr_me', { placeId: 'pl_sn_01', method: 'receipt', receiptId: r1 })).json.data?.status).toBe('counted');
    setNow(new Date(T0.getTime() + 6 * H));
    const late = await checkin('usr_me', { placeId: 'pl_sn_01', method: 'receipt', receiptId: r2 });
    expect(late.json.data).toMatchObject({ status: 'held', heldReason: 'same_user_within_4h' });
    const v = await prisma.visit.findMany({ where: { userId: 'usr_me' }, orderBy: { createdAt: 'asc' } });
    expect(v.map((x) => x.evidenceAt?.getTime())).toEqual([T0.getTime(), T0.getTime()]);
  });

  test('D-15-b: 4시간 규칙은 서버 시각으로 판정하고 클라이언트 capturedAt은 무시한다', async () => {
    // 첫 체크인: 클라이언트가 10시간 전이라고 보내도 방문 시각은 서버 시각 T0
    const first = await locationCheckin('usr_me', 'pl_sn_01', new Date(T0.getTime() - 10 * H).toISOString());
    expect(first.json.data?.lastVisitedAt).toBe(T0.toISOString());
    // 1시간 뒤: 클라이언트가 5시간 뒤라고 보내도 서버 시각 기준 1시간 → 보류
    setNow(new Date(T0.getTime() + H));
    const held = await locationCheckin('usr_me', 'pl_sn_01', new Date(T0.getTime() + 5 * H).toISOString());
    expect(held.json.data).toMatchObject({ status: 'held', heldReason: 'same_user_within_4h' });
    // 서버 시각 5시간 1초 뒤(보류 방문에서 4시간 1초): 클라이언트가 1시간 뒤라고 보내도 counted
    setNow(new Date(T0.getTime() + 5 * H + 1000));
    const ok = await locationCheckin('usr_me', 'pl_sn_01', new Date(T0.getTime() + H).toISOString());
    expect(ok.json.data).toMatchObject({ status: 'counted', visitCount: 2 });

    const visits = await prisma.visit.findMany({ where: { userId: 'usr_me' }, orderBy: { occurredAt: 'asc' } });
    expect(visits.map((v) => v.occurredAt.getTime() - T0.getTime())).toEqual([0, H, 5 * H + 1000]);
    expect(visits.map((v) => v.clientCapturedAt?.getTime() ?? null)).toEqual([
      T0.getTime() - 10 * H,
      T0.getTime() + 5 * H,
      T0.getTime() + H,
    ]);
  });

  test('D-15-b: 잘못된 capturedAt은 오류 없이 무시한다', async () => {
    const r = await checkin('usr_me', {
      placeId: 'pl_sn_01',
      method: 'location',
      locationProof: (await (async () => {
        const p = placeById('pl_sn_01');
        setSessionUser('usr_me');
        return (await callRoute<NearbyResult>(nearbyPOST, '/api/places/nearby', { body: { lat: p.lat, lng: p.lng } })).json.data!
          .locationProof;
      })())!,
      capturedAt: 'yesterday',
    });
    expect(r.json.data?.status).toBe('counted');
    expect((await prisma.visit.findFirstOrThrow()).clientCapturedAt).toBeNull();
  });

  test('D-15-a: 미인증 체크인 재전송도 replayed, 상태 unverified 유지', async () => {
    const receiptId = await unreadableReceipt('usr_me');
    const body = { clientCheckinId: newCheckinId(), placeId: 'pl_sn_02', method: 'search' as const, receiptId };
    const a = await checkin('usr_me', body);
    const b = await checkin('usr_me', body);
    expect(b.json.data).toEqual({ ...a.json.data, replayed: true });
    expect(a.json.data?.status).toBe('unverified');
    expect(await eventsByName('checkin_completed')).toHaveLength(1);
  });
});
