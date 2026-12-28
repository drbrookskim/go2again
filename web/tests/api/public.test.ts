// M5 공개 범위·공유 링크·비회원 공개 지도·친구 지도 (REQ-05, REQ-06 AC-2·AC-3·AC-6, REQ-14, D-15-a, Q-15)
import { readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { prisma, seedDb } from '../helpers/db';
import { eventsByName } from '../helpers/fixtures';
import { callRoute } from '../helpers/route';
import { setSessionUser } from '../helpers/session-mock';
import { getPublicMap, utmFromSearchParams, type PublicMapViewer } from '@/server/services/public-map';
import type { AreaFriendPlacesResult, FriendMapResult, MeResult, PlaceDetailResult, ShareLinkResult } from '@/types/api';

vi.mock('@/server/auth-session', async () => (await import('../helpers/session-mock')).sessionMockModule);

const { GET: meGET } = await import('@/app/api/me/route');
const { PATCH: visPATCH } = await import('@/app/api/me/visibility/route');
const { POST: sharePOST } = await import('@/app/api/share-links/route');
const { GET: friendMapGET } = await import('@/app/api/friends/[userId]/places/route');
const { GET: areaGET } = await import('@/app/api/areas/[area]/friend-places/route');
const { GET: detailGET } = await import('@/app/api/places/[placeId]/route');

const NOW = new Date('2026-11-22T03:00:00.000Z');
const as = (u: string | null) => setSessionUser(u);
const guest = (utm: Partial<PublicMapViewer['utm']> = {}): PublicMapViewer => ({
  userId: null,
  anonId: 'anon_guest',
  utm: { utm_source: null, utm_medium: null, utm_campaign: null, ...utm },
});

async function friendMap(viewer: string, friendId: string) {
  as(viewer);
  return callRoute<FriendMapResult>(friendMapGET, `/api/friends/${friendId}/places`, { params: { userId: friendId } });
}
async function setVis(userId: string, visibility: unknown) {
  as(userId);
  return callRoute<MeResult>(visPATCH, '/api/me/visibility', { method: 'PATCH', body: { visibility } });
}

describe('M5 공개 범위·공유 링크', () => {
  beforeEach(async () => {
    await seedDb(NOW);
  });

  test('REQ-06 AC-3: visibility 3값만 허용, 그 외 INVALID_VISIBILITY', async () => {
    as('usr_me');
    expect((await callRoute<MeResult>(meGET, '/api/me')).json.data).toEqual({
      userId: 'usr_me',
      name: '나',
      handle: 'h_x82kq',
      visibility: 'friends',
    });
    for (const v of ['private', 'link', 'friends'] as const) {
      const r = await setVis('usr_me', v);
      expect(r.json.data?.visibility).toBe(v);
    }
    for (const v of ['public', '', null, 'LINK']) {
      const r = await setVis('usr_me', v);
      expect([r.status, r.json.error?.code], String(v)).toEqual([400, 'INVALID_VISIBILITY']);
    }
    expect((await prisma.user.findUniqueOrThrow({ where: { id: 'usr_me' } })).visibility).toBe('friends');
  });

  test('REQ-05 AC-2: share-links는 link 공개가 아니면 VISIBILITY_NOT_LINK', async () => {
    as('usr_me');
    const no = await callRoute(sharePOST, '/api/share-links', { method: 'POST', body: {} });
    expect([no.status, no.json.error?.code]).toEqual([403, 'VISIBILITY_NOT_LINK']);
    await setVis('usr_me', 'link');
    as('usr_me');
    const yes = await callRoute<ShareLinkResult>(sharePOST, '/api/share-links', { method: 'POST', body: {} });
    const { code, url } = yes.json.data!;
    expect(code).toMatch(/^sl_[a-z2-9]{6}$/);
    expect(url).toBe(`http://localhost:3000/m/h_x82kq?utm_source=share&utm_medium=link&utm_campaign=${code}&ref=h_x82kq`);
    expect(await prisma.shareLink.count({ where: { userId: 'usr_me', code } })).toBe(1);
  });

  test('REQ-05 AC-1: 링크 공개 사용자의 /m/{handle}은 로그인 없이 visitCount>=2 목록', async () => {
    // 지은(link): 성수 sn_01 3·sn_03 2·sn_04 3·sn_08 2, 연남 yn_02 2, 상권 밖 out_01 2. yn_03 1회는 제외
    const view = await getPublicMap('h_j7e2u', guest());
    expect(view.state).toBe('open');
    expect(view.owner).toEqual({ userId: 'usr_jieun', name: '지은' });
    expect(view.viewerIsMember).toBe(false);
    const ids = view.items.map((i) => i.place.placeId);
    expect(ids).toEqual(expect.arrayContaining(['pl_sn_01', 'pl_sn_03', 'pl_sn_04', 'pl_sn_08', 'pl_yn_02', 'pl_out_01']));
    expect(ids).not.toContain('pl_yn_03');
    expect(view.items.every((i) => i.visitCount >= 2)).toBe(true);
    for (const i of view.items) expect(Object.keys(i).sort()).toEqual(['lastVisitedAt', 'place', 'visitCount']);
    // 회원이 열면 viewerIsMember true
    expect((await getPublicMap('h_j7e2u', { ...guest(), userId: 'usr_me' })).viewerIsMember).toBe(true);
  });

  test('REQ-05 AC-2: 열람 시 share_link_opened에 utm_source·utm_medium·utm_campaign 그대로', async () => {
    const utm = utmFromSearchParams({ utm_source: 'share', utm_medium: 'link', utm_campaign: 'sl_7d2p', ref: 'h_j7e2u' });
    await getPublicMap('h_j7e2u', guest(utm));
    await getPublicMap('h_x82kq', { ...guest(utm), userId: 'usr_minsu' }); // 닫힌 지도도 분모로 기록(state 무관)
    await getPublicMap('h_nobody', guest(utm)); // 없는 handle은 기록 없음
    const evts = await eventsByName('share_link_opened');
    expect(evts.map((e) => e.props)).toEqual([
      { link_owner_id: 'usr_jieun', anon_id: 'anon_guest', is_member: false, utm_source: 'share', utm_medium: 'link', utm_campaign: 'sl_7d2p' },
      { link_owner_id: 'usr_me', anon_id: 'anon_guest', is_member: true, utm_source: 'share', utm_medium: 'link', utm_campaign: 'sl_7d2p' },
    ]);
  });

  test('REQ-05 AC-4: friends·private 사용자의 링크는 EX-10 상태, 목록 없음', async () => {
    const closed = { state: 'closed', owner: null, items: [], viewerIsMember: false };
    expect(await getPublicMap('h_x82kq', guest())).toEqual(closed); // friends(기본)
    expect(await getPublicMap('h_y6n2a', guest())).toEqual(closed); // private
    expect(await getPublicMap('h_nobody', guest())).toEqual(closed); // 없는 handle도 구분하지 않음
    expect(await getPublicMap('../etc', guest())).toEqual(closed);
    // link → friends로 바꾸면 이미 보낸 링크가 바로 닫힌다
    expect((await getPublicMap('h_j7e2u', guest())).state).toBe('open');
    await setVis('usr_jieun', 'friends');
    expect(await getPublicMap('h_j7e2u', guest())).toEqual(closed);
  });

  test('REQ-05 AC-5: 파일 내보내기 라우트 없음', () => {
    const root = path.resolve(process.cwd(), 'src/app');
    const routes: string[] = [];
    const walk = (dir: string) => {
      for (const n of readdirSync(dir)) {
        const full = path.join(dir, n);
        if (statSync(full).isDirectory()) walk(full);
        else if (/^(route|page)\.(ts|tsx)$/.test(n)) routes.push(path.relative(root, full));
      }
    };
    walk(root);
    expect(routes.filter((r) => /export|download|csv|xlsx|pdf|backup|dump/i.test(r))).toEqual([]);
  });
});

describe('M5 친구 지도·나만 보기', () => {
  beforeEach(async () => {
    await seedDb(NOW);
  });

  test('REQ-14 AC-2: 맞팔 아닌 사용자 지도는 NOT_FRIEND', async () => {
    for (const target of ['usr_doyun', 'usr_hana', 'usr_nobody', 'usr_me']) {
      const r = await friendMap('usr_me', target);
      expect([r.status, r.json.error?.code], target).toEqual([403, 'NOT_FRIEND']);
    }
  });

  test('REQ-14 AC-1: 상권 구분 없이 visitCount>=2만, 0·1회 제외', async () => {
    await prisma.placeStat.create({ data: { userId: 'usr_jieun', placeId: 'pl_ej_09', visitCount: 0, pickedAt: NOW } }); // 담기만
    const r = await friendMap('usr_me', 'usr_jieun');
    expect(r.json.data!.friend).toEqual({ userId: 'usr_jieun', name: '지은' });
    const ids = r.json.data!.items.map((i) => i.place.placeId);
    expect(ids).toContain('pl_out_01'); // 상권 밖 포함
    expect(ids).toContain('pl_yn_02');
    expect(ids).not.toContain('pl_yn_03'); // 1회
    expect(ids).not.toContain('pl_ej_09'); // 0회(담기)
    expect(r.json.data!.items.every((i) => i.visitCount >= 2)).toBe(true);
  });

  test('REQ-14 AC-4: 방문 횟수 내림차순, 동률 최근 방문일순', async () => {
    const r = await friendMap('usr_me', 'usr_minsu');
    // 민수: sn_01 4(17일 전), sw_01 3(7일 전), sn_02 3(12일 전), sn_07 2(4일 전), yn_01 2(14일 전), sw_02 2(15일 전), sn_03 2(22일 전), sn_05 2(38일 전)
    expect(r.json.data!.items.map((i) => [i.place.placeId, i.visitCount])).toEqual([
      ['pl_sn_01', 4],
      ['pl_sw_01', 3],
      ['pl_sn_02', 3],
      ['pl_sn_07', 2],
      ['pl_yn_01', 2],
      ['pl_sw_02', 2],
      ['pl_sn_03', 2],
      ['pl_sn_05', 2],
    ]);
  });

  test('REQ-06 AC-6: 나만 보기 친구의 지도 응답 = 기록 없는 친구 응답', async () => {
    // 유나(맞팔, 나만 보기, sn_09 3회) vs 내 맛집이 없는 맞팔 친구(새로 맞팔한 도윤에게 기록이 없는 경우를 만든다)
    await prisma.user.create({ data: { id: 'usr_empty', name: '빈친구', handle: 'h_emptyx' } });
    await prisma.friendship.create({ data: { userLowId: 'usr_empty', userHighId: 'usr_me', channel: 'invite_link' } });
    const yuna = await friendMap('usr_me', 'usr_yuna');
    const empty = await friendMap('usr_me', 'usr_empty');
    expect(yuna.status).toBe(empty.status);
    expect(yuna.json.data!.items).toEqual([]);
    expect(Object.keys(yuna.json.data!).sort()).toEqual(Object.keys(empty.json.data!).sort());
    expect(Object.keys(yuna.json.data!.friend).sort()).toEqual(['name', 'userId']);
    expect(JSON.stringify(yuna.json)).not.toMatch(/private|visibility|hidden/);
  });

  test('REQ-06 AC-3: 나만 보기로 바꾸면 지역 목록·상세·친구 지도·링크 모두에서 빠짐', async () => {
    // 지은(link)을 나만 보기로
    expect((await getPublicMap('h_j7e2u', guest())).state).toBe('open');
    await setVis('usr_jieun', 'private');
    as('usr_me');
    const area = await callRoute<AreaFriendPlacesResult>(areaGET, '/api/areas/seongsu/friend-places', { params: { area: 'seongsu' } });
    expect(area.json.data!.items.flatMap((i) => i.friends.map((f) => f.userId))).not.toContain('usr_jieun');
    as('usr_me');
    const d = await callRoute<PlaceDetailResult>(detailGET, '/api/places/pl_sn_04', { params: { placeId: 'pl_sn_04' } });
    expect(d.json.data!.friendRecords).toEqual([]);
    expect((await friendMap('usr_me', 'usr_jieun')).json.data!.items).toEqual([]);
    expect((await getPublicMap('h_j7e2u', guest())).state).toBe('closed');
    // 다시 친구 공개로 바꾸면 목록·상세·친구 지도는 돌아오고, 링크는 여전히 닫힘
    await setVis('usr_jieun', 'friends');
    expect((await friendMap('usr_me', 'usr_jieun')).json.data!.items.length).toBeGreaterThan(0);
    expect((await getPublicMap('h_j7e2u', guest())).state).toBe('closed');
  });

  test('REQ-14 D-15-a: 친구 지도·/m/[handle]의 visitCount에 미인증 방문이 없고 unverifiedCount 필드도 없다', async () => {
    // 지은 sn_08(인증 2회)에 미인증 3건·보류 1건, yn_09에는 미인증만 5건
    const add = (placeId: string, status: string, i: number) =>
      prisma.visit.create({
        data: {
          userId: 'usr_jieun', placeId, method: status === 'unverified' ? 'search' : 'location', status,
          heldReason: status === 'held' ? 'same_user_within_4h' : null,
          occurredAt: NOW, deviceId: 'd', clientCheckinId: `x-${placeId}-${status}-${i}-xxxx`,
        },
      });
    for (let i = 0; i < 3; i++) await add('pl_sn_08', 'unverified', i);
    await add('pl_sn_08', 'held', 0);
    for (let i = 0; i < 5; i++) await add('pl_yn_09', 'unverified', i);

    const fm = (await friendMap('usr_me', 'usr_jieun')).json;
    const pm = await getPublicMap('h_j7e2u', guest());
    for (const items of [fm.data!.items, pm.items]) {
      expect(items.find((i) => i.place.placeId === 'pl_sn_08')?.visitCount).toBe(2);
      expect(items.some((i) => i.place.placeId === 'pl_yn_09')).toBe(false);
    }
    expect(JSON.stringify([fm, pm])).not.toMatch(/unverifiedCount|heldCount|unverified|held/);
  });

  test('M5: 로그인하지 않으면 401', async () => {
    as(null);
    for (const [h, url] of [
      [meGET, '/api/me'],
      [sharePOST, '/api/share-links'],
    ] as const) {
      const r = await callRoute(h, url, url.includes('share') ? { method: 'POST', body: {} } : {});
      expect([r.status, r.json.error?.code]).toEqual([401, 'UNAUTHENTICATED']);
    }
  });
});
