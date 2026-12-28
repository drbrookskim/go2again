// @vitest-environment jsdom
// M1 FE: S-02 체크인 시트·S-03 결과 모달·오프라인 큐. DB에 접근하지 않는다(fetch를 계약 예시로 흉내 낸다).
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, configure } from '@testing-library/react';

// 전체 테스트를 동시에 돌릴 때 느려져도 흔들리지 않게 비동기 대기 시간을 늘린다
configure({ asyncUtilTimeout: 4000 });
import type { CheckinResult } from '@/types/api';

const trackSpy = vi.fn();
vi.mock('@/lib/track-client', () => ({
  trackClient: (...args: unknown[]) => trackSpy(...args),
  startSession: () => 's_test',
  activeSessionId: () => 's_test',
}));

const { ToastProvider } = await import('@/components/feedback/ToastProvider');
const { CheckinProvider } = await import('@/components/checkin/CheckinProvider');
const { CheckinCta } = await import('@/components/CheckinCta');
const { resultView } = await import('@/components/checkin/CheckinResultModal');
const { clampMemo } = await import('@/components/checkin/MemoInput');
const offline = await import('@/lib/offline-queue');

// ───── 계약 예시 기반 가짜 서버 ─────
type Call = { url: string; method: string; body: unknown };
let calls: Call[] = [];
type Handler = (call: Call) => Response | Promise<Response>;
let handlers: Record<string, Handler> = {};

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const ok = (data: unknown) => json(200, { data, error: null });
const fail = (status: number, code: string) => json(status, { data: null, error: { code, message: code } });

const P1 = { placeId: 'pl_sn_01', name: '성수 OO국수', area: 'seongsu', category: '한식' } as const;
const P2 = { placeId: 'pl_sn_02', name: '성수 XX커피', area: 'seongsu', category: '카페' } as const;

function checkinResult(over: Partial<CheckinResult> = {}): CheckinResult {
  return {
    visitId: 'vs_1',
    placeId: P1.placeId,
    placeName: P1.name,
    area: 'seongsu',
    status: 'counted',
    heldReason: null,
    visitCount: 1,
    lastVisitedAt: '2026-11-22T03:00:00.000Z',
    promoted: false,
    replayed: false,
    ...over,
  };
}

function route(method: string, path: string): string {
  return `${method} ${path}`;
}

beforeEach(() => {
  calls = [];
  trackSpy.mockClear();
  const mem = new Map<string, unknown>();
  offline.setOfflineStoreForTest({
    get: async <T,>(k: string) => mem.get(k) as T | undefined,
    set: async (k: string, v: unknown) => {
      mem.set(k, v);
    },
  });
  handlers = {
    [route('POST', '/api/places/nearby')]: () => ok({ candidates: [P1, P2], locationProof: 'proof.sig' }),
    [route('POST', '/api/checkins')]: () => ok(checkinResult()),
  };
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init: RequestInit = {}) => {
      const method = (init.method ?? 'GET').toUpperCase();
      const path = url.split('?')[0];
      const body = init.body instanceof FormData ? init.body : init.body ? JSON.parse(String(init.body)) : undefined;
      const call = { url, method, body };
      calls.push(call);
      const h = handlers[route(method, path)];
      if (!h) return fail(404, 'NOT_FOUND');
      return h(call);
    }),
  );
  mockGeolocation({ ok: true });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  offline.setOfflineStoreForTest(null);
});

const getCurrentPosition = vi.fn();
function mockGeolocation(mode: { ok: true } | { ok: false; code: number }) {
  getCurrentPosition.mockReset();
  getCurrentPosition.mockImplementation((success: PositionCallback, error: PositionErrorCallback) => {
    if (mode.ok) success({ coords: { latitude: 37.5446, longitude: 127.0559 } } as GeolocationPosition);
    else error({ code: mode.code } as GeolocationPositionError);
  });
  Object.defineProperty(navigator, 'geolocation', { value: { getCurrentPosition }, configurable: true });
}

function renderApp(flushOnMount = false) {
  return render(
    <ToastProvider>
      <CheckinProvider flushOnMount={flushOnMount}>
        <CheckinCta entryPoint="home" />
      </CheckinProvider>
    </ToastProvider>,
  );
}

const callsTo = (method: string, path: string) => calls.filter((c) => c.method === method && c.url.split('?')[0] === path);

async function openSheetAndLocate() {
  fireEvent.click(screen.getByRole('button', { name: '다녀왔어요' })); // 1탭
  fireEvent.click(await screen.findByRole('button', { name: /현재 위치/ })); // 2탭
  return screen.findByRole('button', { name: '성수 OO국수 선택' });
}

describe('S-02 체크인 시트', () => {
  test('REQ-01 AC-1: 영수증·현재 위치 두 방법이 처음부터 함께 보이고 checkin_started(entry_point)가 기록된다', async () => {
    renderApp();
    fireEvent.click(screen.getByRole('button', { name: '다녀왔어요' }));
    expect(await screen.findByText('어디서 다녀왔다고 알려 드릴까요?')).toBeTruthy();
    expect(screen.getByRole('button', { name: /카메라/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /현재 위치/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /수동 입력/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: '닫기' })).toBeTruthy();
    expect(trackSpy).toHaveBeenCalledWith('checkin_started', { entry_point: 'home' });
  });

  test('REQ-06 AC-4: 위치는 `현재 위치`를 누른 뒤에만 1회 요청한다', async () => {
    renderApp();
    fireEvent.click(screen.getByRole('button', { name: '다녀왔어요' }));
    await screen.findByText('어디서 다녀왔다고 알려 드릴까요?');
    expect(getCurrentPosition).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: /현재 위치/ }));
    await screen.findByText('근처에 이런 곳이 있어요');
    expect(getCurrentPosition).toHaveBeenCalledTimes(1);
  });

  test('REQ-01 AC-2: 위치 경로 3탭에 저장(컴포넌트 테스트, tap_count 3)', async () => {
    renderApp();
    const select = await openSheetAndLocate();
    expect(screen.getByText('어디를 다녀왔는지 골라 주세요')).toBeTruthy(); // EX-09
    expect(callsTo('POST', '/api/checkins')).toHaveLength(0);
    fireEvent.click(select); // 3탭
    await screen.findByText('기록했어요');
    const [checkin] = callsTo('POST', '/api/checkins');
    expect(checkin.body).toMatchObject({
      placeId: 'pl_sn_01',
      method: 'location',
      locationProof: 'proof.sig',
      tapCount: 3,
      entryPoint: 'home',
      wasOffline: false,
    });
    expect((checkin.body as { clientCheckinId: string }).clientCheckinId).toMatch(/^[A-Za-z0-9_-]{8,64}$/);
    expect(screen.getByText('성수 OO국수 · 1회 방문 · 최근 11.22')).toBeTruthy();
    expect(screen.queryByText(/내 맛집/)).toBeNull(); // 1회째에는 '내 맛집' 표현 없음(REQ-02 AC-6)
  });

  test('REQ-06 AC-5: 좌표는 nearby 본문에만 있고 체크인 요청에는 없다', async () => {
    renderApp();
    fireEvent.click(await openSheetAndLocate());
    await screen.findByText('기록했어요');
    expect(callsTo('POST', '/api/places/nearby')[0].body).toEqual({ lat: 37.5446, lng: 127.0559 });
    const body = JSON.stringify(callsTo('POST', '/api/checkins')[0].body);
    expect(body).not.toMatch(/lat|lng|latitude|longitude|coords|37\.5446|127\.0559/);
  });

  test('REQ-10 AC-1: 위치 거부 시 촬영 화면과 EX-01 문구', async () => {
    mockGeolocation({ ok: false, code: 1 });
    renderApp();
    fireEvent.click(screen.getByRole('button', { name: '다녀왔어요' }));
    fireEvent.click(await screen.findByRole('button', { name: /현재 위치/ }));
    expect(await screen.findByText('위치 없이도 괜찮아요. 영수증으로 기록할게요')).toBeTruthy();
    expect(screen.getByText('영수증을 화면에 맞춰 찍어 주세요')).toBeTruthy();
    expect(screen.getByText('촬영한 사진은 가게 정보 추출에만 사용하고 저장하지 않아요')).toBeTruthy();
    expect(callsTo('POST', '/api/places/nearby')).toHaveLength(0);
  });

  test('EX-06: 후보가 없으면 영수증 경로로 안내', async () => {
    handlers[route('POST', '/api/places/nearby')] = () => ok({ candidates: [], locationProof: null });
    renderApp();
    fireEvent.click(screen.getByRole('button', { name: '다녀왔어요' }));
    fireEvent.click(await screen.findByRole('button', { name: /현재 위치/ }));
    expect(await screen.findByText('찾는 곳이 없나요? 영수증으로 기록해 주세요')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '영수증으로 기록하기' }));
    expect(await screen.findByText('영수증을 화면에 맞춰 찍어 주세요')).toBeTruthy();
  });

  test('EX-06: LOCATION_TOO_FAR면 후보 없음 안내로 돌아간다', async () => {
    handlers[route('POST', '/api/checkins')] = () => fail(400, 'LOCATION_TOO_FAR');
    renderApp();
    fireEvent.click(await openSheetAndLocate());
    expect(await screen.findByText('찾는 곳이 없나요? 영수증으로 기록해 주세요')).toBeTruthy();
  });

  test('REQ-01 AC-2·REQ-02 AC-2: 영수증 경로 3탭(촬영 = 3번째 탭) 뒤 바로 저장하고 2회째 승격 문구', async () => {
    handlers[route('POST', '/api/receipts')] = () =>
      ok({ receiptId: 'rc_01', status: 'recognized', place: P1, expiresAt: '2026-12-22T03:00:00.000Z' });
    handlers[route('POST', '/api/checkins')] = () => ok(checkinResult({ visitCount: 2, promoted: true }));
    renderApp();
    fireEvent.click(screen.getByRole('button', { name: '다녀왔어요' })); // 1
    fireEvent.click(await screen.findByRole('button', { name: /카메라/ })); // 2
    const input = (await screen.findByTestId('receipt-file')) as HTMLInputElement; // jsdom: 카메라 없음 → 파일 입력
    fireEvent.change(input, { target: { files: [new File(['x'], 'pl_sn_01.jpg', { type: 'image/jpeg' })] } }); // 3
    expect(await screen.findByText('2번째 방문이에요!')).toBeTruthy();
    expect(screen.getByText('공유한 내 맛집에 올라갔어요')).toBeTruthy();
    const upload = callsTo('POST', '/api/receipts')[0].body as FormData;
    expect((upload.get('image') as File).name).toBe('pl_sn_01.jpg');
    expect(typeof upload.get('capturedAt')).toBe('string');
    expect(callsTo('POST', '/api/checkins')[0].body).toMatchObject({ method: 'receipt', receiptId: 'rc_01', tapCount: 3 });
  });

  test('REQ-01 AC-3·EX-05: 영수증 인식 실패 문구(정오표 C-04)와 장소 검색 예외 경로(method=search)', async () => {
    handlers[route('POST', '/api/receipts')] = () =>
      ok({ receiptId: 'rc_02', status: 'unreadable', place: null, expiresAt: '2026-12-22T03:00:00.000Z' });
    handlers[route('POST', '/api/checkins')] = () => ok(checkinResult({ status: 'unverified', visitCount: 0, lastVisitedAt: null }));
    handlers[route('GET', '/api/places/search')] = (c) =>
      c.url.includes('q=%EC%97%86%EC%9D%8C') ? ok({ items: [] }) : ok({ items: [P1] });
    renderApp();
    fireEvent.click(screen.getByRole('button', { name: '다녀왔어요' }));
    fireEvent.click(await screen.findByRole('button', { name: /카메라/ }));
    fireEvent.change(await screen.findByTestId('receipt-file'), {
      target: { files: [new File(['x'], 'receipt.jpg', { type: 'image/jpeg' })] },
    });
    expect(
      await screen.findByText('영수증을 읽지 못했어요. 다시 찍거나, 현재 위치로 기록하거나, 장소를 검색해 주세요'),
    ).toBeTruthy();
    expect(screen.getByRole('button', { name: '다시 찍기' })).toBeTruthy();
    expect(screen.getByRole('button', { name: '현재 위치로 기록' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '장소 검색' }));
    expect(await screen.findByText('어디를 다녀왔나요?')).toBeTruthy();
    const box = screen.getByRole('searchbox', { name: '장소 이름 검색' });
    fireEvent.change(box, { target: { value: '없음' } });
    expect(await screen.findByText('찾는 곳이 없어요. 현재 위치로 기록해 보세요')).toBeTruthy();
    fireEvent.change(box, { target: { value: '국수' } });
    fireEvent.click(await screen.findByRole('button', { name: '성수 OO국수 선택' }));
    // D-15-c: 미인증(search) 체크인은 승격 모달 대신 안내
    await screen.findByText('기록했어요. 영수증이나 위치로 인증하면 공유한 내 맛집 횟수에 들어가요');
    expect(callsTo('GET', '/api/places/search').at(-1)!.url).toContain('receiptId=rc_02');
    expect(callsTo('POST', '/api/checkins')[0].body).toMatchObject({ method: 'search', receiptId: 'rc_02', placeId: 'pl_sn_01' });
  });

  test('저장 실패(네트워크 정상): "기록하지 못했어요" + [ 다시 시도 ]는 같은 clientCheckinId로 다시 보낸다', async () => {
    let n = 0;
    handlers[route('POST', '/api/checkins')] = () => (++n === 1 ? fail(500, 'INTERNAL_ERROR') : ok(checkinResult()));
    renderApp();
    fireEvent.click(await openSheetAndLocate());
    expect(await screen.findByText('기록하지 못했어요')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '다시 시도' }));
    await screen.findByText('기록했어요');
    const [a, b] = callsTo('POST', '/api/checkins').map((c) => (c.body as { clientCheckinId: string }).clientCheckinId);
    expect(a).toBe(b);
  });
});

describe('시트 닫기(QA m-5)', () => {
  test.each([
    ['닫기 버튼', () => fireEvent.click(screen.getByRole('button', { name: '닫기' }))],
    ['Esc', () => fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })],
    ['바깥 탭', () => fireEvent.click(screen.getByTestId('checkin-sheet-backdrop'))],
  ])('REQ-01: %s로 닫은 뒤 CTA를 다시 누르면 checkin_started가 한 번 더 나간다', async (_, close) => {
    renderApp();
    const cta = screen.getByRole('button', { name: '다녀왔어요' });
    fireEvent.click(cta);
    await screen.findByText('어디서 다녀왔다고 알려 드릴까요?');
    close();
    await waitFor(() => expect(screen.queryByTestId('checkin-sheet')).toBeNull());
    fireEvent.click(cta);
    await screen.findByText('어디서 다녀왔다고 알려 드릴까요?');
    expect(trackSpy.mock.calls.filter((c) => c[0] === 'checkin_started')).toHaveLength(2);
  });

  test('REQ-01: 체크인을 마치고 결과를 닫은 뒤에도 CTA가 다시 시트를 연다', async () => {
    renderApp();
    fireEvent.click(await openSheetAndLocate());
    fireEvent.click(await screen.findByRole('button', { name: '확인' }));
    await waitFor(() => expect(screen.queryByTestId('checkin-result')).toBeNull());
    fireEvent.click(screen.getByRole('button', { name: '다녀왔어요' }));
    expect(await screen.findByText('어디서 다녀왔다고 알려 드릴까요?')).toBeTruthy();
    expect(trackSpy.mock.calls.filter((c) => c[0] === 'checkin_started')).toHaveLength(2);
  });
});

describe('EX-03 오프라인', () => {
  test('REQ-10 AC-3: 오프라인 저장 후 온라인 복구 시 큐 비움', async () => {
    let online = false;
    handlers[route('POST', '/api/checkins')] = () => {
      if (!online) throw new TypeError('Failed to fetch');
      return ok(checkinResult({ visitCount: 3 }));
    };
    renderApp();
    fireEvent.click(await openSheetAndLocate());
    expect(await screen.findByText('연결되면 바로 기록할게요')).toBeTruthy(); // 토스트
    await waitFor(() => expect(screen.queryByTestId('checkin-sheet')).toBeNull()); // 시트 닫힘
    expect(screen.queryByTestId('checkin-result')).toBeNull(); // S-03은 지금 열지 않는다
    expect(await offline.pendingCount()).toBe(1);

    online = true;
    await act(async () => {
      await offline.flushOfflineQueue();
    });
    expect(await offline.pendingCount()).toBe(0);
    const sent = callsTo('POST', '/api/checkins');
    expect(sent).toHaveLength(2);
    expect((sent[1].body as { clientCheckinId: string }).clientCheckinId).toBe(
      (sent[0].body as { clientCheckinId: string }).clientCheckinId,
    );
    expect(sent[1].body).toMatchObject({ wasOffline: true, locationProof: 'proof.sig' });
    const outcomes = await offline.takeOfflineOutcomes();
    expect(outcomes).toHaveLength(1);
  });

  test('REQ-06 AC-5: 오프라인 큐에는 좌표 없이 locationProof만 담긴다', async () => {
    const mem = new Map<string, unknown>();
    offline.setOfflineStoreForTest({
      get: async <T,>(k: string) => mem.get(k) as T | undefined,
      set: async (k: string, v: unknown) => {
        mem.set(k, v);
      },
    });
    await offline.enqueueCheckin({
      clientCheckinId: 'abcdef12-0000',
      placeId: 'pl_sn_01',
      method: 'location',
      locationProof: 'proof.sig',
      // 실수로 좌표가 섞여도 큐에는 담기지 않는다
      ...({ lat: 37.5, lng: 127.0 } as object),
    } as Parameters<typeof offline.enqueueCheckin>[0]);
    const stored = JSON.stringify(mem.get('dg_offline_checkins'));
    expect(stored).toContain('proof.sig');
    expect(stored).not.toMatch(/"lat"|"lng"|37\.5|127/);
  });

  test('REQ-10 AC-3(QA M1-FE-1): 복구 때 5xx면 큐에 남기고, 다음 전송에서 성공하면 반영된다', async () => {
    let status = 500;
    handlers[route('POST', '/api/checkins')] = () => (status === 500 ? fail(500, 'INTERNAL_ERROR') : ok(checkinResult()));
    await offline.enqueueCheckin({ clientCheckinId: 'abcdef12-0020', placeId: 'pl_sn_01', method: 'location', locationProof: 'p' });
    expect(await offline.flushOfflineQueue()).toBe(0);
    expect(await offline.pendingCount()).toBe(1);
    expect(await offline.takeOfflineOutcomes()).toEqual([]);
    status = 200;
    expect(await offline.flushOfflineQueue()).toBe(1);
    expect(await offline.pendingCount()).toBe(0);
    expect((await offline.takeOfflineOutcomes())[0]).toMatchObject({ kind: 'result' });
  });

  test('QA M1-FE-1: 5xx가 상한(MAX_SERVER_ATTEMPTS)만큼 이어지면 빼고 저장 실패로 알린다', async () => {
    handlers[route('POST', '/api/checkins')] = () => fail(503, 'INTERNAL_ERROR');
    await offline.enqueueCheckin({ clientCheckinId: 'abcdef12-0021', placeId: 'pl_sn_01', method: 'location', locationProof: 'p' });
    for (let i = 1; i < offline.MAX_SERVER_ATTEMPTS; i++) {
      await offline.flushOfflineQueue();
      expect(await offline.pendingCount()).toBe(1);
    }
    await offline.flushOfflineQueue();
    expect(await offline.pendingCount()).toBe(0);
    expect(await offline.takeOfflineOutcomes()).toEqual([{ kind: 'dropped' }]);
  });

  test('QA M1-FE-1: 오프라인 영수증은 업로드 뒤 체크인이 5xx면 체크인 항목으로 바꿔 남긴다(영수증 재업로드 없음)', async () => {
    let status = 500;
    handlers[route('POST', '/api/receipts')] = () =>
      ok({ receiptId: 'rc_10', status: 'recognized', place: P1, expiresAt: '2026-12-22T03:00:00.000Z' });
    handlers[route('POST', '/api/checkins')] = () => (status === 500 ? fail(500, 'INTERNAL_ERROR') : ok(checkinResult()));
    await offline.enqueueReceipt({
      clientCheckinId: 'abcdef12-0022',
      image: new Blob(['x'], { type: 'image/jpeg' }),
      fileName: 'pl_sn_01.jpg',
      capturedAt: '2026-11-22T02:00:00.000Z',
      tapCount: 3,
      entryPoint: 'home',
    });
    await offline.flushOfflineQueue();
    expect(await offline.pendingCount()).toBe(1);
    status = 200;
    expect(await offline.flushOfflineQueue()).toBe(1);
    expect(callsTo('POST', '/api/receipts')).toHaveLength(1);
    expect(callsTo('POST', '/api/checkins').at(-1)!.body).toMatchObject({ method: 'receipt', receiptId: 'rc_10', clientCheckinId: 'abcdef12-0022' });
  });

  test('EX-03: 네트워크가 계속 끊겨 있으면 큐를 그대로 둔다', async () => {
    handlers[route('POST', '/api/checkins')] = () => {
      throw new TypeError('Failed to fetch');
    };
    await offline.enqueueCheckin({ clientCheckinId: 'abcdef12-0001', placeId: 'pl_sn_01', method: 'location', locationProof: 'p' });
    expect(await offline.flushOfflineQueue()).toBe(0);
    expect(await offline.pendingCount()).toBe(1);
  });

  test('EX-03: 반영된 건은 다음 앱 진입 때 "연결되어 기록했어요"와 함께 S-03으로 보여 준다', async () => {
    handlers[route('POST', '/api/checkins')] = () => ok(checkinResult({ visitCount: 4, lastVisitedAt: '2026-11-22T03:00:00.000Z' }));
    await offline.enqueueCheckin({ clientCheckinId: 'abcdef12-0002', placeId: 'pl_sn_01', method: 'location', locationProof: 'p' });
    renderApp(true);
    expect(await screen.findByText('연결되어 기록했어요')).toBeTruthy();
    expect(screen.getByText('4번째 방문이에요')).toBeTruthy();
    expect(screen.getByText('성수 OO국수 · 4회 방문 · 최근 11.22')).toBeTruthy();
  });

  test('EX-03: 연결 뒤 서버가 거절한 오프라인 건은 큐에서 빼고 다음 진입 때 "오프라인 기록 N건을 저장하지 못했어요"', async () => {
    handlers[route('POST', '/api/checkins')] = () => fail(400, 'LOCATION_PROOF_INVALID');
    await offline.enqueueCheckin({ clientCheckinId: 'abcdef12-0010', placeId: 'pl_sn_01', method: 'location', locationProof: 'old' });
    await offline.enqueueCheckin({ clientCheckinId: 'abcdef12-0011', placeId: 'pl_sn_02', method: 'location', locationProof: 'old' });
    renderApp(true);
    expect(await screen.findByText('오프라인 기록 2건을 저장하지 못했어요')).toBeTruthy();
    expect(await offline.pendingCount()).toBe(0);
    expect(screen.queryByTestId('checkin-result')).toBeNull();
  });

  test('D-15-b·c: 큐는 담은 시각을 capturedAt 참고값으로 보내고, 반영 결과가 unverified면 미인증 안내', async () => {
    handlers[route('POST', '/api/checkins')] = () => ok(checkinResult({ status: 'unverified', visitCount: 0, lastVisitedAt: null }));
    await offline.enqueueCheckin({ clientCheckinId: 'abcdef12-0030', placeId: 'pl_sn_01', method: 'search', receiptId: 'rc_02' });
    renderApp(true);
    expect(await screen.findByText('기록했어요. 영수증이나 위치로 인증하면 공유한 내 맛집 횟수에 들어가요')).toBeTruthy();
    expect(screen.getByText('연결되어 기록했어요')).toBeTruthy();
    const body = callsTo('POST', '/api/checkins')[0].body as { capturedAt: string };
    expect(body.capturedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });

  test('EX-03: 오프라인 영수증은 연결 뒤 업로드하고, 읽지 못했으면 EX-05 단계로 시트를 연다', async () => {
    handlers[route('POST', '/api/receipts')] = () =>
      ok({ receiptId: 'rc_09', status: 'unreadable', place: null, expiresAt: '2026-12-22T03:00:00.000Z' });
    await offline.enqueueReceipt({
      clientCheckinId: 'abcdef12-0003',
      image: new Blob(['x'], { type: 'image/jpeg' }),
      fileName: 'receipt.jpg',
      capturedAt: '2026-11-22T02:00:00.000Z',
      tapCount: 3,
      entryPoint: 'record',
    });
    renderApp(true);
    expect(
      await screen.findByText('영수증을 읽지 못했어요. 다시 찍거나, 현재 위치로 기록하거나, 장소를 검색해 주세요'),
    ).toBeTruthy();
    expect(trackSpy).not.toHaveBeenCalledWith('checkin_started', expect.anything());
  });
});

describe('S-03 결과 모달', () => {
  test('REQ-02 AC-2·EX-02: 2회째만 승격 문구, 3회 이상은 "N번째 방문이에요"', () => {
    expect(resultView(checkinResult({ visitCount: 2, promoted: true }))).toMatchObject({
      title: '2번째 방문이에요!',
      subtitle: '공유한 내 맛집에 올라갔어요',
      body: '성수 OO국수 · 2회 방문 · 최근 11.22',
    });
    expect(resultView(checkinResult({ visitCount: 3 }))).toMatchObject({ title: '3번째 방문이에요', subtitle: null });
    expect(resultView(checkinResult({ visitCount: 1 }))).toMatchObject({
      title: '기록했어요',
      subtitle: '나만의 맛집에 등록했어요 · 인증 2회부터 친구 공개',
    });
  });

  test('D-15-c: 응답 status가 unverified면 승격 문구·횟수 없이 나만의 맛집 등록 안내만', () => {
    const v = resultView(checkinResult({ status: 'unverified', visitCount: 2, promoted: false }));
    expect(v.title).toBe('기록했어요. 영수증이나 위치로 인증하면 공유한 내 맛집 횟수에 들어가요');
    expect(v.subtitle).toBe('나만의 맛집에 등록했어요');
    expect(JSON.stringify(v)).not.toMatch(/내 맛집에 올라갔어요|번째 방문|회 방문/);
  });

  test('REQ-02 AC-3·EX-04: 보류면 횟수·날짜를 보이지 않는다', () => {
    const v = resultView(checkinResult({ status: 'held', heldReason: 'same_user_within_4h', visitCount: 2 }));
    expect(v).toEqual({ title: '방문 기록을 확인하고 있어요', subtitle: null, body: '확인되면 횟수에 반영돼요', canMemo: false });
  });

  test('REQ-12 AC-1·AC-2: 메모는 선택이고 40자에서 멈춘다, 실패 시 안내와 다시 시도', async () => {
    let n = 0;
    handlers[route('PATCH', '/api/visits/vs_1/memo')] = (c) =>
      ++n === 1 ? fail(500, 'INTERNAL_ERROR') : ok({ visitId: 'vs_1', memo: (c.body as { memo: string }).memo });
    renderApp();
    fireEvent.click(await openSheetAndLocate());
    fireEvent.click(await screen.findByRole('button', { name: '한 줄 메모 남기기 (선택)' }));
    const input = screen.getByLabelText('한 줄 메모 (선택)') as HTMLInputElement;
    fireEvent.change(input, { target: { value: '가'.repeat(45) } });
    expect(Array.from(input.value)).toHaveLength(40);
    expect(screen.getByText('40/40')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '저장' }));
    expect(await screen.findByText('메모를 저장하지 못했어요')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '다시 시도' }));
    await waitFor(() => expect(screen.queryByTestId('checkin-result')).toBeNull());
    expect(callsTo('PATCH', '/api/visits/vs_1/memo').at(-1)!.body).toEqual({ memo: '가'.repeat(40) });
  });

  test('REQ-12 AC-2: 메모는 코드포인트 40자·줄바꿈 제거', () => {
    expect(Array.from(clampMemo('😀'.repeat(41)))).toHaveLength(40);
    expect(clampMemo('국물\n진함')).toBe('국물 진함');
  });

  test('REQ-12 AC-1: 메모 없이 [ 확인 ]으로 닫아도 기록은 완료(메모 요청 없음)', async () => {
    renderApp();
    fireEvent.click(await openSheetAndLocate());
    fireEvent.click(await screen.findByRole('button', { name: '확인' }));
    await waitFor(() => expect(screen.queryByTestId('checkin-result')).toBeNull());
    expect(callsTo('PATCH', '/api/visits/vs_1/memo')).toHaveLength(0);
  });
});
