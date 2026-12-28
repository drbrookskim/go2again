// @vitest-environment jsdom
// M5 FE: S-07 /m/[handle], S-08 공개 범위, 6-b 친구 지도. DB 접근 없음.
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { cleanup, configure, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { PublicMapView } from '@/types/api';

configure({ asyncUtilTimeout: 4000 });

const trackSpy = vi.fn();
const startSpy = vi.fn();
vi.mock('@/lib/track-client', () => ({
  trackClient: (...a: unknown[]) => trackSpy(...a),
  startSession: (...a: unknown[]) => startSpy(...a),
  activeSessionId: () => 's_test',
}));
const replace = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ back: vi.fn(), push: vi.fn(), replace }), usePathname: () => '/' }));
vi.mock('next/link', () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));
// S-07 서버 의존
let sessionUser: string | null = null;
let view: PublicMapView;
const getPublicMap = vi.fn(async () => view);
vi.mock('next/headers', () => ({ cookies: async () => ({ get: (k: string) => (k === 'dg_anon' ? { value: 'anon_1' } : undefined) }) }));
vi.mock('@/server/auth-session', () => ({ getSessionUserId: async () => sessionUser }));
vi.mock('@/server/services/public-map', () => ({
  getPublicMap: (...a: unknown[]) => (getPublicMap as (...x: unknown[]) => Promise<PublicMapView>)(...a),
  utmFromSearchParams: (sp: Record<string, string>) => ({
    utm_source: sp.utm_source ?? null,
    utm_medium: sp.utm_medium ?? null,
    utm_campaign: sp.utm_campaign ?? null,
  }),
}));

const { ToastProvider } = await import('@/components/feedback/ToastProvider');
const { VisibilityScreen } = await import('@/components/share/VisibilityScreen');
const { FriendMapScreen } = await import('@/components/share/FriendMapScreen');
const { default: PublicMapPage } = await import('@/app/m/[handle]/page');

type Call = { url: string; method: string; body: unknown };
let calls: Call[] = [];
let handlers: Record<string, (c: Call) => Response | Promise<Response>> = {};
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
const ok = (data: unknown) => json(200, { data, error: null });
const fail = (status: number, code: string) => json(status, { data: null, error: { code, message: code } });
const ME = { userId: 'usr_me', name: '나', handle: 'h_x82kq', visibility: 'friends' };
const item = (id: string, name: string, n: number, d: string) => ({
  place: { placeId: id, name, area: 'seongsu' as const, category: '한식' },
  visitCount: n,
  lastVisitedAt: d,
});

beforeEach(() => {
  calls = [];
  trackSpy.mockClear();
  startSpy.mockClear();
  replace.mockClear();
  getPublicMap.mockClear();
  sessionUser = null;
  handlers = {
    'GET /api/me': () => ok(ME),
    'PATCH /api/me/visibility': (c) => ok({ ...ME, visibility: (c.body as { visibility: string }).visibility }),
    'POST /api/share-links': () =>
      ok({ code: 'sl_7d2p', url: 'http://localhost:3000/m/h_x82kq?utm_source=share&utm_medium=link&utm_campaign=sl_7d2p&ref=h_x82kq' }),
    'GET /api/friends/usr_minsu/places': () =>
      ok({ friend: { userId: 'usr_minsu', name: '민수' }, items: [item('pl_sn_01', '성수 OO국수', 4, '2026-11-05T03:00:00.000Z'), item('pl_yn_02', '연남 △△식당', 2, '2026-10-20T03:00:00.000Z')] }),
  };
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init: RequestInit = {}) => {
      const method = (init.method ?? 'GET').toUpperCase();
      const call = { url, method, body: init.body ? JSON.parse(String(init.body)) : undefined };
      calls.push(call);
      const h = handlers[`${method} ${url.split('?')[0]}`];
      return h ? h(call) : fail(404, 'NOT_FOUND');
    }),
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const wrap = (ui: React.ReactNode) => render(<ToastProvider>{ui}</ToastProvider>);

describe('S-08 공개 범위', () => {
  test('REQ-06 AC-2·AC-3: 3택, 기본 친구 공개, 링크 버튼은 링크 공개일 때만 활성, 위치 안내 2줄', async () => {
    wrap(<VisibilityScreen />);
    expect(await screen.findByText('공유한 내 맛집 목록을 누구에게 보여 줄까요?')).toBeTruthy();
    expect((screen.getByRole('radio', { name: '친구 공개' }) as HTMLInputElement).checked).toBe(true);
    expect(screen.getByText('맞팔 친구만 볼 수 있어요')).toBeTruthy();
    expect(screen.getByText('링크를 가진 누구나 볼 수 있어요')).toBeTruthy();
    expect(screen.getByRole('button', { name: '공유한 내 맛집 지도 링크 만들기' }).hasAttribute('disabled')).toBe(true);
    expect(screen.getByText('링크 공개로 바꾸면 만들 수 있어요')).toBeTruthy();
    expect(screen.getByText('위치는 체크인할 때 한 번만 써요.', { exact: false })).toBeTruthy();
    expect(screen.getByText('이동 경로는 남기지 않아요.', { exact: false })).toBeTruthy();
  });

  test('REQ-05 AC-2: 링크 공개로 직접 켜면 링크를 만들어 공유(없으면 복사 "링크를 복사했어요")', async () => {
    const writeText = vi.fn<(t: string) => Promise<void>>(async () => undefined);
    Object.defineProperty(navigator, 'share', { value: undefined, configurable: true });
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    wrap(<VisibilityScreen />);
    fireEvent.click(await screen.findByRole('radio', { name: '링크 공개' }));
    await waitFor(() => expect(screen.getByRole('button', { name: '공유한 내 맛집 지도 링크 만들기' }).hasAttribute('disabled')).toBe(false));
    expect(calls.find((c) => c.method === 'PATCH')!.body).toEqual({ visibility: 'link' });
    fireEvent.click(screen.getByRole('button', { name: '공유한 내 맛집 지도 링크 만들기' }));
    expect(await screen.findByText('링크를 복사했어요')).toBeTruthy();
    expect(writeText.mock.calls[0][0]).toContain('utm_source=share&utm_medium=link');
  });

  test('REQ-05 AC-2: 공개 범위 저장 중에는 링크 만들기 버튼이 비활성이다(낙관적 링크 공개 상태로 먼저 누르지 못함)', async () => {
    let release: () => void = () => undefined;
    handlers['PATCH /api/me/visibility'] = (c) =>
      new Promise<Response>((resolve) => {
        release = () => resolve(ok({ ...ME, visibility: (c.body as { visibility: string }).visibility }));
      });
    wrap(<VisibilityScreen />);
    fireEvent.click(await screen.findByRole('radio', { name: '링크 공개' }));
    await waitFor(() => expect(calls.some((c) => c.method === 'PATCH')).toBe(true));
    // 화면은 이미 링크 공개로 보이지만 요청이 끝나기 전이다
    expect((screen.getByRole('radio', { name: '링크 공개' }) as HTMLInputElement).checked).toBe(true);
    const btn = screen.getByRole('button', { name: '공유한 내 맛집 지도 링크 만들기' });
    expect(btn.hasAttribute('disabled')).toBe(true);
    fireEvent.click(btn);
    expect(calls.some((c) => c.method === 'POST')).toBe(false);
    release();
    await waitFor(() => expect(screen.getByRole('button', { name: '공유한 내 맛집 지도 링크 만들기' }).hasAttribute('disabled')).toBe(false));
  });

  test('EX-10: 링크 공개를 끄면 "링크 공개를 껐어요…", 나만 보기로 바꾸면 "친구에게도 보이지 않아요"', async () => {
    handlers['GET /api/me'] = () => ok({ ...ME, visibility: 'link' });
    wrap(<VisibilityScreen />);
    fireEvent.click(await screen.findByRole('radio', { name: '친구 공개' }));
    expect(await screen.findByText('링크 공개를 껐어요. 이미 보낸 링크는 열리지 않아요')).toBeTruthy();
    fireEvent.click(screen.getByRole('radio', { name: '나만 보기' }));
    expect(await screen.findByText('친구에게도 보이지 않아요')).toBeTruthy();
  });

  test('리더 결정: 링크 공개에서 바로 나만 보기로 바꾸면 바뀐 뒤 상태의 "친구에게도 보이지 않아요"', async () => {
    handlers['GET /api/me'] = () => ok({ ...ME, visibility: 'link' });
    wrap(<VisibilityScreen />);
    fireEvent.click(await screen.findByRole('radio', { name: '나만 보기' }));
    expect(await screen.findByText('친구에게도 보이지 않아요')).toBeTruthy();
    expect(screen.queryByText('링크 공개를 껐어요. 이미 보낸 링크는 열리지 않아요')).toBeNull();
  });

  test('S-08 저장 실패: "바꾸지 못했어요" + [ 다시 시도 ], 선택은 이전 값으로', async () => {
    let n = 0;
    handlers['PATCH /api/me/visibility'] = (c) => (++n === 1 ? fail(500, 'INTERNAL_ERROR') : ok({ ...ME, visibility: (c.body as { visibility: string }).visibility }));
    wrap(<VisibilityScreen />);
    fireEvent.click(await screen.findByRole('radio', { name: '나만 보기' }));
    expect(await screen.findByText('바꾸지 못했어요')).toBeTruthy();
    expect((screen.getByRole('radio', { name: '친구 공개' }) as HTMLInputElement).checked).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: '다시 시도' }));
    await waitFor(() => expect((screen.getByRole('radio', { name: '나만 보기' }) as HTMLInputElement).checked).toBe(true));
  });
});

describe('6-b 친구 지도', () => {
  test('REQ-14 AC-5: 6-b 열람 시 list_viewed(friend_map), "민수의 내 맛집"과 행 형식, 행은 S-04', async () => {
    wrap(<FriendMapScreen userId="usr_minsu" />);
    expect(await screen.findByText('민수의 공유한 내 맛집')).toBeTruthy();
    expect(screen.getByText('성수 OO국수 · 4회 방문 · 최근 11.05')).toBeTruthy();
    expect(screen.getByText('연남 △△식당 · 2회 방문 · 최근 10.20')).toBeTruthy();
    expect(screen.getByRole('link', { name: /성수 OO국수/ }).getAttribute('href')).toBe('/places/pl_sn_01');
    await waitFor(() => expect(trackSpy).toHaveBeenCalledWith('list_viewed', { list_type: 'friend_map' })); // effect에서 보낸다(QA M6 #4)
  });

  test('REQ-14 AC-3·REQ-06 AC-6: 기록 없음·나만 보기는 같은 문구, 맞팔 아님은 친구 목록으로', async () => {
    handlers['GET /api/friends/usr_minsu/places'] = () => ok({ friend: { userId: 'usr_minsu', name: '민수' }, items: [] });
    const { unmount } = wrap(<FriendMapScreen userId="usr_minsu" />);
    expect(await screen.findByText('아직 볼 수 있는 기록이 없어요')).toBeTruthy();
    unmount();
    handlers['GET /api/friends/usr_doyun/places'] = () => fail(403, 'NOT_FRIEND');
    wrap(<FriendMapScreen userId="usr_doyun" />);
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/friends'));
  });
});

async function renderPublic(handle: string, sp: Record<string, string> = {}) {
  const ui = await PublicMapPage({ params: Promise.resolve({ handle }), searchParams: Promise.resolve(sp) });
  return wrap(ui);
}

describe('S-07 /m/[handle]', () => {
  const UTM = { utm_source: 'share', utm_medium: 'link', utm_campaign: 'sl_7d2p', ref: 'h_jieun' };

  test('REQ-05 AC-1·AC-2: 비회원은 로그인 없이 목록과 랜딩·가입 버튼, utm을 그대로 넘긴다(렌더당 1회)', async () => {
    view = {
      state: 'open',
      owner: { userId: 'usr_jieun', name: '지은' },
      items: [item('pl_sn_01', '성수 OO국수', 4, '2026-11-05T03:00:00.000Z')],
      viewerIsMember: false,
    };
    await renderPublic('h_jieun', UTM);
    expect(screen.getByText('지은 님의 공유한 내 맛집')).toBeTruthy();
    expect(screen.getByText('두 번 이상 다시 간 곳이에요')).toBeTruthy();
    expect(screen.getByText('성수 OO국수 · 4회 방문 · 최근 11.05')).toBeTruthy();
    expect(screen.getByText('별 다섯 개보다, 친구가 세 번 간 집.')).toBeTruthy();
    expect(screen.getByRole('link', { name: '다시감 시작하기' }).getAttribute('href')).toBe('/welcome');
    expect(screen.queryByRole('link', { name: /성수 OO국수/ })).toBeNull(); // 비회원은 행 링크 없음
    expect(screen.queryByRole('button', { name: /저장/ })).toBeNull();
    expect(getPublicMap).toHaveBeenCalledTimes(1);
    expect(getPublicMap).toHaveBeenCalledWith('h_jieun', {
      userId: null,
      anonId: 'anon_1',
      utm: { utm_source: 'share', utm_medium: 'link', utm_campaign: 'sl_7d2p' },
    });
    expect(startSpy).not.toHaveBeenCalled(); // 비회원은 session_started 없음
  });

  test('S-07: 회원이 열면 랜딩·가입 버튼을 숨기고 행은 S-04, session_started(platform=web)', async () => {
    sessionUser = 'usr_me';
    view = {
      state: 'open',
      owner: { userId: 'usr_jieun', name: '지은' },
      items: [item('pl_sn_01', '성수 OO국수', 4, '2026-11-05T03:00:00.000Z')],
      viewerIsMember: true,
    };
    await renderPublic('h_jieun', UTM);
    expect(screen.queryByText('다시감 시작하기')).toBeNull();
    expect(screen.getByRole('link', { name: /성수 OO국수/ }).getAttribute('href')).toBe('/places/pl_sn_01');
    await waitFor(() => expect(startSpy).toHaveBeenCalledWith('web'));
  });

  test('REQ-05 AC-4·EX-10: 링크 공개가 아니면 "지금은 볼 수 없는 지도예요" + 가입 버튼만', async () => {
    view = { state: 'closed', owner: null, items: [], viewerIsMember: false };
    await renderPublic('h_me');
    expect(screen.getByText('지금은 볼 수 없는 지도예요')).toBeTruthy();
    expect(screen.getByRole('link', { name: '다시감 시작하기' })).toBeTruthy();
    expect(screen.queryByText(/님의 내 맛집/)).toBeNull();
    expect(screen.queryByRole('listitem')).toBeNull();
  });

  test('S-07 빈 화면: "아직 두 번 이상 다시 간 곳이 없어요" + 가입 버튼', async () => {
    view = { state: 'open', owner: { userId: 'usr_doyun', name: '도윤' }, items: [], viewerIsMember: false };
    await renderPublic('h_doyun');
    expect(screen.getByText('아직 두 번 이상 다시 간 곳이 없어요')).toBeTruthy();
    expect(screen.getByRole('link', { name: '다시감 시작하기' })).toBeTruthy();
  });
});
