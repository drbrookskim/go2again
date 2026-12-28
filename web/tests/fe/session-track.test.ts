// @vitest-environment jsdom
// 계측 세션(tech_design 7절)과 클라이언트 track(TD-12)
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { SESSION_IDLE_MS, ensureSession, resetSessionForTest } from '@/lib/session';
import { EVENTS_ENDPOINT, activeSessionId, resetTrackClientForTest, startSession, trackClient } from '@/lib/track-client';

type Sent = { url: string; body: { name: string; props: Record<string, unknown> }; headers: Headers };

let sent: Sent[] = [];

beforeEach(() => {
  sent = [];
  resetSessionForTest();
  resetTrackClientForTest();
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init: RequestInit) => {
      sent.push({ url, body: JSON.parse(String(init.body)), headers: new Headers(init.headers) });
      return new Response(JSON.stringify({ data: { accepted: true }, error: null }));
    }),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('세션', () => {
  test('계측: 30분 안 활동은 같은 세션, 30분을 넘기면 새 세션', () => {
    const t0 = 1_000_000;
    const a = ensureSession(t0);
    expect(a.isNew).toBe(true);
    const b = ensureSession(t0 + SESSION_IDLE_MS);
    expect(b.isNew).toBe(false);
    expect(b.id).toBe(a.id);
    const c = ensureSession(t0 + 2 * SESSION_IDLE_MS + 1);
    expect(c.isNew).toBe(true);
    expect(c.id).not.toBe(a.id);
  });

  test('계측: sessionStorage를 못 써도 세션 id를 돌려준다', () => {
    const spy = vi.spyOn(window, 'sessionStorage', 'get').mockImplementation(() => {
      throw new Error('blocked');
    });
    const a = ensureSession(1);
    const b = ensureSession(2);
    expect(b.id).toBe(a.id);
    spy.mockRestore();
  });
});

describe('trackClient', () => {
  test('계측: session_started(platform=app)는 화면 진입 시 1회만 보낸다', () => {
    startSession('app');
    startSession('app');
    activeSessionId();
    const started = sent.filter((s) => s.body.name === 'session_started');
    expect(started).toHaveLength(1);
    expect(started[0].url).toBe(EVENTS_ENDPOINT);
    expect(started[0].body.props).toEqual({ platform: 'app', started_at: expect.any(String) });
  });

  test('계측: startSession 전에 세션이 생겨도 startSession 때 session_started를 보낸다', () => {
    const early = activeSessionId(); // 자식 화면의 요청이 먼저 세션을 만든 경우
    expect(sent).toHaveLength(0);
    startSession('app');
    expect(sent.map((s) => s.body.name)).toEqual(['session_started']);
    expect(sent[0].headers.get('x-dasigam-session')).toBe(early);
  });

  test('계측: 이벤트에 X-Dasigam-Session 헤더를 붙이고 user_id는 보내지 않는다', () => {
    const sid = startSession('app');
    trackClient('checkin_started', { entry_point: 'home' });
    const ev = sent.find((s) => s.body.name === 'checkin_started')!;
    expect(ev.headers.get('x-dasigam-session')).toBe(sid);
    expect(ev.body.props).toEqual({ entry_point: 'home' });
  });

  test('계측: 30분 무활동 뒤 다음 이벤트 전에 새 session_started를 보낸다', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-22T03:00:00.000Z'));
    startSession('app');
    vi.setSystemTime(new Date('2026-11-22T03:31:00.000Z'));
    trackClient('list_viewed', { list_type: 'area' });
    expect(sent.map((s) => s.body.name)).toEqual(['session_started', 'session_started', 'list_viewed']);
  });

  test('계측: beacon 옵션은 sendBeacon으로 보낸다(external_map_opened)', () => {
    const beacon = vi.fn(() => true);
    vi.stubGlobal('navigator', { ...navigator, sendBeacon: beacon });
    const sid = startSession('app');
    trackClient(
      'external_map_opened',
      { place_id: 'pl_sn_01', target_app: 'kakao', source: 'place_detail', session_id: sid },
      { beacon: true },
    );
    expect(beacon).toHaveBeenCalledTimes(1);
    expect(sent.some((s) => s.body.name === 'external_map_opened')).toBe(false);
  });

  test('계측: 전송 실패는 화면 동작을 막지 않는다', () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new TypeError('offline'))));
    startSession('app');
    expect(() => trackClient('checkin_started', { entry_point: 'record' })).not.toThrow();
  });

  test('계측: 서버 기록 이벤트는 trackClient 타입으로 보낼 수 없다', () => {
    startSession('app');
    // @ts-expect-error checkin_completed는 서버만 기록한다(TD-11)
    trackClient('checkin_completed', { place_id: 'pl_sn_01' });
    // @ts-expect-error session_started는 startSession()으로만 보낸다
    trackClient('session_started', { platform: 'app', started_at: '' });
    expect(true).toBe(true);
  });
});
