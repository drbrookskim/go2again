// M1 근처 후보·영수증·장소 검색·좌표 미저장 (REQ-01 AC-1·3·5·6, REQ-06 AC-1·5, EX-05·06)
import { existsSync, readFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import { afterAll, afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { prisma } from '../helpers/db';
import { baseFixture, dumpAllTables, eventsByName, newCheckinId, placeById } from '../helpers/fixtures';
import { callRoute } from '../helpers/route';
import { setSessionUser } from '../helpers/session-mock';
import { haversineMeters } from '@/domain/geo';
import { purgeExpiredReceipts } from '@/server/services/receipts';
import type { CheckinRequest, CheckinResult, NearbyResult, PlaceSearchResult, ReceiptUploadResult } from '@/types/api';

vi.mock('@/server/auth-session', async () => (await import('../helpers/session-mock')).sessionMockModule);

const { POST: nearbyPOST } = await import('@/app/api/places/nearby/route');
const { GET: searchGET } = await import('@/app/api/places/search/route');
const { POST: receiptsPOST } = await import('@/app/api/receipts/route');
const { POST: checkinPOST } = await import('@/app/api/checkins/route');

const STORAGE_ROOT = path.resolve(process.cwd(), process.env.RECEIPT_STORAGE_DIR ?? 'storage/test-receipts');
const FIXTURES = path.resolve(process.cwd(), 'fixtures/receipts');
const DAY = 24 * 60 * 60 * 1000;
const M_PER_DEG_LAT = (6_371_000 * Math.PI) / 180;

function receiptForm(fileName: string, opts: { type?: string; data?: Buffer; capturedAt?: string } = {}) {
  const fd = new FormData();
  const data = opts.data ?? readFileSync(path.join(FIXTURES, existsSync(path.join(FIXTURES, fileName)) ? fileName : 'unreadable.jpg'));
  fd.set('image', new File([new Uint8Array(data)], fileName, { type: opts.type ?? 'image/jpeg' }));
  if (opts.capturedAt) fd.set('capturedAt', opts.capturedAt);
  return fd;
}

async function upload(userId: string, fileName: string, opts: Parameters<typeof receiptForm>[1] = {}) {
  setSessionUser(userId);
  return callRoute<ReceiptUploadResult>(receiptsPOST, '/api/receipts', { body: receiptForm(fileName, opts) });
}

async function checkin(userId: string, body: Partial<CheckinRequest>) {
  setSessionUser(userId);
  return callRoute<CheckinResult>(checkinPOST, '/api/checkins', {
    body: { clientCheckinId: newCheckinId(), tapCount: 3, ...body },
    cookies: { dg_device: `dev_${userId}` },
  });
}

describe('근처 후보·영수증·검색', () => {
  beforeEach(async () => {
    await baseFixture();
    setSessionUser('usr_me');
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });
  afterAll(() => {
    rmSync(STORAGE_ROOT, { recursive: true, force: true });
  });

  test('REQ-01 AC-5: 150m 이내 장소만 후보, 151m는 제외', async () => {
    // 외딴 지점에 시험 장소를 둔다(시드 장소와 섞이지 않게)
    const origin = { lat: 37.3, lng: 127.3 };
    const north = (m: number) => ({ lat: origin.lat + m / M_PER_DEG_LAT, lng: origin.lng });
    const inside = north(149.99);
    const outside = north(151);
    expect(haversineMeters(origin, inside)).toBeLessThanOrEqual(150);
    expect(haversineMeters(origin, outside)).toBeGreaterThan(150);
    await prisma.place.createMany({
      data: [
        { id: 'pl_t_in', name: '시험 안쪽', area: 'outside', category: '한식', ...inside },
        { id: 'pl_t_out', name: '시험 바깥', area: 'outside', category: '한식', ...outside },
      ],
    });
    const res = await callRoute<NearbyResult>(nearbyPOST, '/api/places/nearby', { body: origin });
    expect(res.status).toBe(200);
    expect(res.json.data?.candidates).toEqual([{ placeId: 'pl_t_in', name: '시험 안쪽', area: 'outside', category: '한식' }]);
    expect(res.json.data?.locationProof).toEqual(expect.any(String));
  });

  test('REQ-01 AC-5: 후보는 가까운 순 최대 5곳이고 거리 값은 응답에 없다', async () => {
    const p = placeById('pl_sn_01');
    const res = await callRoute<NearbyResult>(nearbyPOST, '/api/places/nearby', { body: { lat: p.lat, lng: p.lng } });
    const c = res.json.data!.candidates;
    expect(c[0].placeId).toBe('pl_sn_01');
    expect(c.length).toBeLessThanOrEqual(5);
    expect(c.map((x) => x.placeId).sort()).toEqual(['pl_sn_01', 'pl_sn_02', 'pl_sn_03']);
    for (const item of c) expect(Object.keys(item).sort()).toEqual(['area', 'category', 'name', 'placeId']);
  });

  test('EX-06: 후보가 없으면 candidates [] · locationProof null', async () => {
    const res = await callRoute<NearbyResult>(nearbyPOST, '/api/places/nearby', { body: { lat: 35.1, lng: 129.0 } });
    expect(res.json).toEqual({ data: { candidates: [], locationProof: null }, error: null });
  });

  test('M1: 잘못된 좌표는 INVALID_COORDS', async () => {
    for (const body of [{}, { lat: '37.5', lng: 127 }, { lat: 91, lng: 0 }, { lat: 37, lng: 181 }]) {
      const res = await callRoute(nearbyPOST, '/api/places/nearby', { body });
      expect(res.status).toBe(400);
      expect(res.json.error?.code).toBe('INVALID_COORDS');
    }
  });

  test('REQ-06 AC-5: Visit·Event·로그에 위도·경도 값이 남지 않는다', async () => {
    const logSpies = (['log', 'info', 'warn', 'error', 'debug'] as const).map((m) => vi.spyOn(console, m).mockImplementation(() => {}));
    // 눈에 띄는 자릿수의 좌표(장소 pl_sn_01 근처)
    const lat = 37.54461357;
    const lng = 127.05592468;
    const needles = ['37.5446135', '127.0559246', '5446135', '0559246'];

    const near = await callRoute<NearbyResult>(nearbyPOST, '/api/places/nearby', { body: { lat, lng } });
    const proof = near.json.data!.locationProof!;
    const done = await checkin('usr_me', { placeId: 'pl_sn_01', method: 'location', locationProof: proof, wasOffline: true });
    expect(done.json.data?.status).toBe('counted');

    const haystacks = [
      JSON.stringify(near.json), // 응답
      JSON.stringify(done.json),
      Buffer.from(proof.split('.')[0], 'base64url').toString('utf8'), // proof 내용(오프라인 큐에 담기는 값)
      await dumpAllTables(), // DB 전체
      JSON.stringify(logSpies.flatMap((s) => s.mock.calls)), // 서버 로그
    ];
    for (const h of haystacks) for (const n of needles) expect(h).not.toContain(n);

    // 체크인 본문에 좌표를 실어 보내면 거절한다(좌표는 nearby 본문으로만, C-6)
    const withCoords = await checkin('usr_me', {
      placeId: 'pl_sn_01',
      method: 'location',
      locationProof: proof,
      ...({ lat, lng } as object),
    });
    expect(withCoords.json.error?.code).toBe('VALIDATION_ERROR');
    expect(await dumpAllTables()).not.toContain('5446135');
  });

  test('REQ-06 AC-5: 체크인 요청 타입(오프라인 큐에 저장되는 값)에 좌표 필드가 없다', () => {
    const req: CheckinRequest = { clientCheckinId: 'x', placeId: 'p', method: 'location', locationProof: 'a.b' };
    // @ts-expect-error 좌표 필드는 CheckinRequest에 없다
    const withLat: CheckinRequest = { ...req, lat: 37.5 };
    expect(withLat).toBeDefined();
    const prismaVisitFields = Object.keys(prisma.visit.fields);
    expect(prismaVisitFields.filter((f) => /lat|lng|lon|coord|position/i.test(f))).toEqual([]);
  });

  test('REQ-01 AC-6: method receipt·location·search 각각 checkin_completed 1회', async () => {
    // receipt: 인식 성공 → 추가 입력 없이 체크인
    const rec = await upload('usr_me', 'pl_sn_01.jpg');
    expect(rec.json.data).toMatchObject({ status: 'recognized', place: { placeId: 'pl_sn_01', area: 'seongsu' } });
    const r1 = await checkin('usr_me', { placeId: 'pl_sn_01', method: 'receipt', receiptId: rec.json.data!.receiptId });
    expect(r1.json.data?.status).toBe('counted');

    // location
    const p = placeById('pl_yn_01');
    const near = await callRoute<NearbyResult>(nearbyPOST, '/api/places/nearby', { body: { lat: p.lat, lng: p.lng } });
    const r2 = await checkin('usr_me', { placeId: 'pl_yn_01', method: 'location', locationProof: near.json.data!.locationProof });
    expect(r2.json.data?.status).toBe('counted');

    // search: 인식 실패 영수증 → 검색 → 체크인
    const bad = await upload('usr_me', 'unreadable.jpg');
    expect(bad.json.data).toMatchObject({ status: 'unreadable', place: null });
    setSessionUser('usr_me');
    const found = await callRoute<PlaceSearchResult>(
      searchGET,
      `/api/places/search?q=${encodeURIComponent('을지로 평양')}&receiptId=${bad.json.data!.receiptId}`,
    );
    expect(found.json.data?.items.map((i) => i.placeId)).toEqual(['pl_ej_02']);
    const r3 = await checkin('usr_me', { placeId: 'pl_ej_02', method: 'search', receiptId: bad.json.data!.receiptId });
    expect(r3.json.data?.status).toBe('unverified'); // D-15-a

    const evts = await eventsByName('checkin_completed');
    expect(evts.map((e) => [e.props.place_id, e.props.method])).toEqual([
      ['pl_sn_01', 'receipt'],
      ['pl_yn_01', 'location'],
      ['pl_ej_02', 'search'],
    ]);
    // D-15-b: 영수증 경로도 방문 시각은 서버 수신 시각(영수증 업로드 뒤)
    const v = await prisma.visit.findFirstOrThrow({ where: { placeId: 'pl_sn_01' }, include: { receipt: true } });
    expect(v.occurredAt.getTime()).toBeGreaterThanOrEqual(v.receipt!.createdAt.getTime());
  });

  test('REQ-01 AC-3: search는 본인 unreadable 영수증 없으면 SEARCH_NOT_ALLOWED', async () => {
    const mineOk = await upload('usr_me', 'pl_sn_01.jpg'); // 인식 성공 영수증
    const othersBad = await upload('usr_a', 'unreadable.jpg'); // 남의 실패 영수증
    setSessionUser('usr_me');
    for (const rid of [null, 'rc_nope', mineOk.json.data!.receiptId, othersBad.json.data!.receiptId]) {
      const url = `/api/places/search?q=${encodeURIComponent('성수')}${rid ? `&receiptId=${rid}` : ''}`;
      const s = await callRoute(searchGET, url);
      expect(s.status, String(rid)).toBe(403);
      expect(s.json.error?.code).toBe('SEARCH_NOT_ALLOWED');
      const c = await checkin('usr_me', { placeId: 'pl_sn_02', method: 'search', receiptId: rid });
      expect(c.status, String(rid)).toBe(403);
      expect(c.json.error?.code).toBe('SEARCH_NOT_ALLOWED');
    }
    expect(await prisma.visit.count()).toBe(0);

    // q 빈 값은 VALIDATION_ERROR
    const bad = await upload('usr_me', 'unreadable.jpg');
    setSessionUser('usr_me');
    const empty = await callRoute(searchGET, `/api/places/search?q=&receiptId=${bad.json.data!.receiptId}`);
    expect(empty.json.error?.code).toBe('VALIDATION_ERROR');
    // 결과 없음
    const none = await callRoute<PlaceSearchResult>(searchGET, `/api/places/search?q=zzz&receiptId=${bad.json.data!.receiptId}`);
    expect(none.json).toEqual({ data: { items: [] }, error: null });
  });

  test('M1: 영수증 체크인 오류 — 필수·미인식·장소 불일치·재사용', async () => {
    const ok = await upload('usr_me', 'pl_sn_01.jpg');
    const bad = await upload('usr_me', 'unreadable.jpg');
    const others = await upload('usr_a', 'pl_sn_01.jpg');
    const rid = ok.json.data!.receiptId;
    const code = async (b: Partial<CheckinRequest>) => (await checkin('usr_me', b)).json.error?.code;

    expect(await code({ placeId: 'pl_sn_01', method: 'receipt', receiptId: null })).toBe('RECEIPT_REQUIRED');
    expect(await code({ placeId: 'pl_sn_01', method: 'receipt', receiptId: others.json.data!.receiptId })).toBe('RECEIPT_REQUIRED');
    expect(await code({ placeId: 'pl_sn_01', method: 'receipt', receiptId: bad.json.data!.receiptId })).toBe('RECEIPT_NOT_RECOGNIZED');
    expect(await code({ placeId: 'pl_sn_02', method: 'receipt', receiptId: rid })).toBe('RECEIPT_PLACE_MISMATCH');
    expect((await checkin('usr_me', { placeId: 'pl_sn_01', method: 'receipt', receiptId: rid })).json.data?.status).toBe('counted');
    const reuse = await checkin('usr_me', { placeId: 'pl_sn_01', method: 'receipt', receiptId: rid });
    expect(reuse.status).toBe(409);
    expect(reuse.json.error?.code).toBe('RECEIPT_ALREADY_USED');
  });

  test('REQ-06 AC-1: 위치 없이 영수증만으로 체크인을 끝낼 수 있다', async () => {
    const rec = await upload('usr_me', 'pl_yn_01.jpg');
    const res = await checkin('usr_me', { placeId: 'pl_yn_01', method: 'receipt', receiptId: rec.json.data!.receiptId });
    expect(res.json.data).toMatchObject({ status: 'counted', visitCount: 1 });
  });

  test('REQ-06 AC-5: 영수증 expiresAt = 서버 업로드 시각 + 30일', async () => {
    setSessionUser('usr_me');
    const none = await callRoute(receiptsPOST, '/api/receipts', { body: new FormData() });
    expect(none.json.error?.code).toBe('IMAGE_REQUIRED');
    const big = await upload('usr_me', 'big.jpg', { data: Buffer.alloc(10 * 1024 * 1024 + 1) });
    expect(big.status).toBe(413);
    expect(big.json.error?.code).toBe('IMAGE_TOO_LARGE');
    const gif = await upload('usr_me', 'x.gif', { type: 'image/gif' });
    expect(gif.status).toBe(415);
    expect(gif.json.error?.code).toBe('UNSUPPORTED_IMAGE');

    const captured = new Date(Date.now() - 2 * DAY);
    const before = Date.now();
    const ok = await upload('usr_me', 'pl_ej_01.jpg', { capturedAt: captured.toISOString() });
    const after = Date.now();
    const exp = Date.parse(ok.json.data!.expiresAt);
    expect(exp).toBeGreaterThanOrEqual(before + 30 * DAY);
    expect(exp).toBeLessThanOrEqual(after + 30 * DAY);
    // 촬영 시각은 참고값으로만 저장된다
    const row = await prisma.receipt.findUniqueOrThrow({ where: { id: ok.json.data!.receiptId } });
    expect(row.capturedAt).toEqual(captured);
    expect(row.expiresAt.getTime()).toBe(row.createdAt.getTime() + 30 * DAY);
    expect(await eventsByName('checkin_completed')).toHaveLength(0);
  });

  test('REQ-06 AC-5: 만료 영수증 파일 삭제 후 filePath null', async () => {
    const rec = await upload('usr_me', 'pl_sn_01.jpg');
    const row = await prisma.receipt.findUniqueOrThrow({ where: { id: rec.json.data!.receiptId } });
    expect(row.filePath).toBeTruthy();
    const file = path.join(STORAGE_ROOT, row.filePath!);
    expect(existsSync(file)).toBe(true);

    // 만료 전에는 지우지 않는다
    expect(await purgeExpiredReceipts({ now: new Date(row.expiresAt.getTime() - 1000) })).toBe(0);
    expect(existsSync(file)).toBe(true);

    const n = await purgeExpiredReceipts({ now: new Date(row.expiresAt.getTime() + 1000) });
    expect(n).toBe(1);
    expect(existsSync(file)).toBe(false);
    const after = await prisma.receipt.findUniqueOrThrow({ where: { id: row.id } });
    expect(after.filePath).toBeNull();
    expect(after.deletedAt).not.toBeNull();
    // 다시 돌려도 이미 지운 건은 건너뛴다
    expect(await purgeExpiredReceipts({ now: new Date(row.expiresAt.getTime() + 2000) })).toBe(0);
  });
});
