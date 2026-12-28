// POST /api/events (api_contract A, TD-12)
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { prisma, resetDb } from '../helpers/db';
import { callRoute } from '../helpers/route';
import { setSessionUser } from '../helpers/session-mock';

vi.mock('@/server/auth-session', async () => (await import('../helpers/session-mock')).sessionMockModule);

const { POST } = await import('@/app/api/events/route');

const VALID: Record<string, Record<string, unknown>> = {
  session_started: { platform: 'app', started_at: '2026-11-22T03:00:00.000Z' },
  checkin_started: { entry_point: 'home' },
  list_viewed: { list_type: 'area' },
  area_list_opened: { area: 'seongsu', session_id: 's_7f3a', opened_at: '2026-11-22T03:00:00.000Z', item_count: 7 },
  external_map_opened: { place_id: 'pl_sn_01', target_app: 'kakao', source: 'place_detail', session_id: 's_7f3a' },
};

const SERVER_EVENTS = [
  'signup_completed',
  'checkin_completed',
  'checkin_held',
  'place_saved',
  'friend_connected',
  'share_link_opened',
  'places_imported',
];

describe('POST /api/events', () => {
  beforeEach(async () => {
    await resetDb();
    await prisma.user.create({ data: { id: 'usr_me', name: '나', handle: 'h_x82kq' } });
    setSessionUser('usr_me');
  });

  test('계측: POST /api/events는 클라이언트 이벤트 5종만 받고 나머지는 EVENT_NOT_ALLOWED', async () => {
    for (const [name, props] of Object.entries(VALID)) {
      const res = await callRoute(POST, '/api/events', { body: { name, props }, cookies: { dg_anon: 'anon_1' } });
      expect(res.status, name).toBe(200);
      expect(res.json).toEqual({ data: { accepted: true }, error: null });
    }
    for (const name of [...SERVER_EVENTS, 'rating_given', '']) {
      const res = await callRoute(POST, '/api/events', { body: { name, props: {} } });
      expect(res.status, name).toBe(400);
      expect(res.json.error?.code).toBe('EVENT_NOT_ALLOWED');
      expect(res.json.data).toBeNull();
    }
    const rows = await prisma.event.findMany({ orderBy: { createdAt: 'asc' } });
    expect(rows.map((r) => r.name).sort()).toEqual(Object.keys(VALID).sort());
  });

  test('계측: user_id는 클라이언트 값을 무시하고 세션 사용자로 채운다', async () => {
    await callRoute(POST, '/api/events', {
      body: { name: 'list_viewed', props: { list_type: 'my_record', user_id: 'usr_hacker' } },
      cookies: { dg_anon: 'anon_9' },
    });
    const row = await prisma.event.findFirstOrThrow({ where: { name: 'list_viewed' } });
    expect(row.userId).toBe('usr_me');
    expect(row.anonId).toBe('anon_9');
    expect(JSON.parse(row.props)).toEqual({ user_id: 'usr_me', list_type: 'my_record' });
  });

  test('계측: 사전에 없는 속성·잘못된 값·누락 속성은 VALIDATION_ERROR', async () => {
    const bad = [
      { name: 'list_viewed', props: { list_type: 'area', lat: 37.5 } },
      { name: 'list_viewed', props: { list_type: 'ranking' } },
      { name: 'area_list_opened', props: { area: 'outside', session_id: 's', opened_at: '2026-11-22T03:00:00.000Z', item_count: 1 } },
      { name: 'area_list_opened', props: { area: 'seongsu', session_id: 's', opened_at: '2026-11-22T03:00:00.000Z' } },
      { name: 'external_map_opened', props: { place_id: 'p', target_app: 'tmap', source: 'place_detail', session_id: 's' } },
      { name: 'session_started', props: { platform: 'app', started_at: 'yesterday' } },
      { name: 'checkin_started', props: null },
    ];
    for (const body of bad) {
      const res = await callRoute(POST, '/api/events', { body });
      expect(res.status, JSON.stringify(body)).toBe(400);
      expect(res.json.error?.code).toBe('VALIDATION_ERROR');
    }
    expect(await prisma.event.count()).toBe(0);
  });

  test('계측: 세션 id는 area_list_opened는 props.session_id, 그 밖은 X-Dasigam-Session 헤더', async () => {
    await callRoute(POST, '/api/events', {
      body: { name: 'checkin_started', props: { entry_point: 'record' } },
      headers: { 'X-Dasigam-Session': 's_head' },
    });
    await callRoute(POST, '/api/events', { body: { name: 'area_list_opened', props: VALID.area_list_opened } });
    const rows = await prisma.event.findMany({ orderBy: { name: 'asc' } });
    expect(rows.map((r) => [r.name, r.sessionId])).toEqual([
      ['area_list_opened', 's_7f3a'],
      ['checkin_started', 's_head'],
    ]);
  });

  test('계측: 비로그인 요청도 받되 user_id는 null', async () => {
    setSessionUser(null);
    const res = await callRoute(POST, '/api/events', { body: { name: 'session_started', props: VALID.session_started } });
    expect(res.status).toBe(200);
    const row = await prisma.event.findFirstOrThrow();
    expect(row.userId).toBeNull();
  });

  test('계측: JSON이 아닌 본문은 VALIDATION_ERROR', async () => {
    const res = await callRoute(POST, '/api/events', { body: 'not-json', headers: { 'content-type': 'application/json' } });
    expect(res.status).toBe(400);
    expect(res.json.error?.code).toBe('VALIDATION_ERROR');
  });
});
