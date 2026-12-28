// @vitest-environment jsdom
// 화면용 API 호출 도우미: api_contract C-1(응답 형식)·C-4(세션 헤더), WF 0-4(5초 → 오류)
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { API_TIMEOUT_MS, apiFetch } from '@/lib/fetch-api';
import { resetSessionForTest } from '@/lib/session';
import { resetTrackClientForTest } from '@/lib/track-client';

function respond(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
}

beforeEach(() => {
  resetSessionForTest();
  resetTrackClientForTest();
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('apiFetch', () => {
  test('C-1: 성공 응답의 data를 돌려주고 C-4 세션 헤더를 붙인다', async () => {
    const f = vi.fn(async () => respond(200, { data: { saved: true }, error: null }));
    vi.stubGlobal('fetch', f);
    const r = await apiFetch<{ saved: boolean }>('/api/saves', { method: 'POST', body: { placeId: 'pl_sn_01' } });
    expect(r).toEqual({ ok: true, data: { saved: true } });
    const init = (f.mock.calls[0] as unknown as [string, RequestInit])[1];
    const headers = new Headers(init.headers);
    expect(headers.get('x-dasigam-session')).toMatch(/^s_/);
    expect(headers.get('content-type')).toBe('application/json');
    expect(init.body).toBe(JSON.stringify({ placeId: 'pl_sn_01' }));
  });

  test('C-1: 4xx는 client와 오류 코드', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => respond(400, { data: null, error: { code: 'PLACE_REQUIRED', message: 'x' } })));
    expect(await apiFetch('/api/checkins')).toEqual({ ok: false, kind: 'client', status: 400, code: 'PLACE_REQUIRED' });
  });

  test('WF 0-4: 5xx·형식 오류는 server', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('oops', { status: 500 })));
    expect(await apiFetch('/api/x')).toEqual({ ok: false, kind: 'server', status: 500, code: null });
  });

  test('WF 0-4: fetch 예외는 network', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new TypeError('Failed to fetch'))));
    expect(await apiFetch('/api/x')).toEqual({ ok: false, kind: 'network', status: null, code: null });
  });

  test('WF 0-4: 5초가 넘으면 오류(network) 상태로 간다', async () => {
    vi.useFakeTimers();
    vi.stubGlobal(
      'fetch',
      vi.fn(
        (_: string, init: RequestInit) =>
          new Promise((_, reject) => init.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')))),
      ),
    );
    const p = apiFetch('/api/slow');
    await vi.advanceTimersByTimeAsync(API_TIMEOUT_MS);
    expect(await p).toEqual({ ok: false, kind: 'network', status: null, code: null });
    expect(API_TIMEOUT_MS).toBe(5000);
  });
});
