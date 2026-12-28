// @vitest-environment jsdom
// M2 FE: S-06 친구, S-10 가입 후 맞팔 제안. DB 접근 없음(fetch를 계약 예시로 흉내 낸다).
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, configure } from '@testing-library/react';

// 전체 테스트를 동시에 돌릴 때 느려져도 흔들리지 않게 비동기 대기 시간을 늘린다
configure({ asyncUtilTimeout: 4000 });

vi.mock('@/lib/track-client', () => ({
  trackClient: vi.fn(),
  startSession: () => 's_test',
  activeSessionId: () => 's_test',
}));
const push = vi.fn();
const replace = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ push, replace }), usePathname: () => '/friends' }));
vi.mock('next/link', () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

const { ToastProvider } = await import('@/components/feedback/ToastProvider');
const { FriendsScreen } = await import('@/components/friends/FriendsScreen');
const { OnboardingScreen } = await import('@/components/friends/OnboardingScreen');

type Call = { url: string; method: string; body: unknown };
let calls: Call[] = [];
let handlers: Record<string, (c: Call) => Response | Promise<Response>> = {};
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
const ok = (data: unknown) => json(200, { data, error: null });
const fail = (status: number, code: string) => json(status, { data: null, error: { code, message: code } });

const FRIENDS = {
  friends: [
    { userId: 'usr_minsu', name: '민수' },
    { userId: 'usr_jieun', name: '지은' },
  ],
  incomingRequests: [{ requestId: 'fr_01', from: { userId: 'usr_hana', name: '하나' }, channel: 'contacts' }],
};

beforeEach(() => {
  calls = [];
  push.mockClear();
  replace.mockClear();
  handlers = {
    'GET /api/friends': () => ok(FRIENDS),
    'GET /api/invites/me': () =>
      ok({ code: 'iv_me001', url: 'http://localhost:3000/invite/iv_me001?utm_source=invite&utm_medium=link&utm_campaign=iv_me001' }),
    'POST /api/friend-requests/fr_01/accept': () => ok({ friend: { userId: 'usr_hana', name: '하나' }, channel: 'contacts' }),
    'POST /api/friend-requests': () => ok({ requestId: 'fr_02', status: 'pending' }),
    'POST /api/contacts/match': () =>
      ok({
        candidates: [
          { userId: 'usr_doyun', name: '도윤', relation: 'none' },
          { userId: 'usr_minsu', name: '민수', relation: 'friend' },
          { userId: 'usr_hana', name: '하나', relation: 'incoming_request' },
        ],
      }),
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

const renderFriends = () =>
  render(
    <ToastProvider>
      <FriendsScreen />
    </ToastProvider>,
  );

function setContactPicker(supported: boolean) {
  Object.defineProperty(navigator, 'contacts', {
    value: supported ? { select: vi.fn(async () => [{ tel: ['010-1111-0002'] }]) } : undefined,
    configurable: true,
  });
}

describe('S-06 친구', () => {
  test('REQ-03 AC-4: 친구는 이름만, 친구 수 숫자 없음. 받은 요청함과 [ 수락 ] [ 나중에 ]', async () => {
    setContactPicker(false);
    const { container } = renderFriends();
    expect(await screen.findByText('민수')).toBeTruthy();
    expect(screen.getByText('지은')).toBeTruthy();
    expect(screen.getByText('받은 맞팔 요청')).toBeTruthy();
    expect(screen.getByText('내 친구')).toBeTruthy();
    expect(container.textContent).not.toMatch(/\d/); // 어떤 숫자도 보이지 않는다
    expect(screen.getByRole('link', { name: /민수/ }).getAttribute('href')).toBe('/friends/usr_minsu');
    expect(screen.queryByRole('searchbox')).toBeNull(); // 아이디 검색 없음(D-10)
  });

  test('REQ-03 AC-2·AC-5: [ 수락 ]은 accept API를 부르고 친구 목록을 다시 읽는다, [ 나중에 ]는 서버를 부르지 않고 접는다', async () => {
    setContactPicker(false);
    renderFriends();
    fireEvent.click(await screen.findByRole('button', { name: '하나 나중에' }));
    expect(await screen.findByText('받은 요청이 없어요')).toBeTruthy();
    expect(calls.some((c) => c.url.includes('/accept'))).toBe(false);
    cleanup();
    renderFriends();
    fireEvent.click(await screen.findByRole('button', { name: '하나 수락' }));
    await waitFor(() => expect(calls.filter((c) => c.url === '/api/friend-requests/fr_01/accept')).toHaveLength(1));
    await waitFor(() => expect(calls.filter((c) => c.url === '/api/friends').length).toBeGreaterThanOrEqual(2));
  });

  test('Q-01·EX-12: Contact Picker 미지원이면 연락처 버튼을 숨기고 초대 링크 안내', async () => {
    setContactPicker(false);
    renderFriends();
    await screen.findByText('민수');
    expect(screen.queryByRole('button', { name: '연락처에서 찾기' })).toBeNull();
    expect(screen.getByText('초대 링크를 보내 친구를 연결해 보세요')).toBeTruthy();
    expect(screen.getByRole('button', { name: '초대 링크 보내기' })).toBeTruthy();
  });

  test('REQ-03 AC-3: 연락처 후보는 해시만 보내고, 관계별로 [ 요청 ]·"이미 친구예요"·[ 수락하기 ]를 보인다', async () => {
    setContactPicker(true);
    renderFriends();
    fireEvent.click(await screen.findByRole('button', { name: '연락처에서 찾기' }));
    expect(await screen.findByText('도윤')).toBeTruthy();
    const match = calls.find((c) => c.url === '/api/contacts/match')!;
    const hashes = (match.body as { phoneHashes: string[] }).phoneHashes;
    expect(hashes).toHaveLength(1);
    expect(hashes[0]).toMatch(/^[0-9a-f]{64}$/);
    expect(JSON.stringify(match.body)).not.toContain('1111');
    expect(screen.getByText('이미 친구예요')).toBeTruthy();
    // [ 요청 ] → [ 요청함 ], friend_connected 경로 아님(요청만)
    fireEvent.click(screen.getByRole('button', { name: '도윤 요청' }));
    expect(await screen.findByRole('button', { name: '요청함' })).toBeTruthy();
    expect(calls.find((c) => c.url === '/api/friend-requests')!.body).toEqual({ toUserId: 'usr_doyun', channel: 'contacts' });
    // [ 수락하기 ]는 받은 요청 수락과 같은 API(리더 기본값 4)
    fireEvent.click(screen.getByRole('button', { name: '하나 수락하기' }));
    await waitFor(() => expect(calls.some((c) => c.url === '/api/friend-requests/fr_01/accept')).toBe(true));
  });

  test('O-M2-1: 연락처 매칭 429 RATE_LIMITED면 "잠시 후 다시 시도해 주세요" 토스트와 초대 링크 버튼', async () => {
    setContactPicker(true);
    handlers['POST /api/contacts/match'] = () => fail(429, 'RATE_LIMITED');
    renderFriends();
    fireEvent.click(await screen.findByRole('button', { name: '연락처에서 찾기' }));
    expect(await screen.findByText('잠시 후 다시 시도해 주세요')).toBeTruthy();
    const block = await screen.findByTestId('contacts-rate-limited');
    expect(block.textContent).toContain('초대 링크 보내기');
  });

  test('EX-12: 연락처 접근을 거부하면 후보 영역 대신 초대 링크 안내', async () => {
    Object.defineProperty(navigator, 'contacts', {
      value: { select: vi.fn(() => Promise.reject(new Error('denied'))) },
      configurable: true,
    });
    renderFriends();
    fireEvent.click(await screen.findByRole('button', { name: '연락처에서 찾기' }));
    expect(await screen.findByText('초대 링크를 보내 친구를 연결해 보세요')).toBeTruthy();
    expect(screen.queryByRole('button', { name: '연락처에서 찾기' })).toBeNull();
    expect(calls.some((c) => c.url === '/api/contacts/match')).toBe(false);
  });

  test('REQ-03 AC-1·리더 기본값 3: 초대 링크 클릭 시 카톡·스레드·X 공유 시트가 열리고 링크가 복사된다', async () => {
    setContactPicker(false);
    const writeText = vi.fn<(text: string) => Promise<void>>(async () => undefined);
    Object.defineProperty(navigator, 'share', { value: undefined, configurable: true });
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    renderFriends();
    fireEvent.click(await screen.findByRole('button', { name: '초대 링크 보내기' }));
    expect(await screen.findByTestId('invite-share-sheet')).toBeTruthy();
    expect(screen.getByRole('button', { name: /카카오톡/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /스레드/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /X/ })).toBeTruthy();
    expect(await screen.findByText('링크를 복사했어요')).toBeTruthy();
    expect(writeText.mock.calls[0][0]).toContain('/invite/iv_me001');
  });

  test('S-06 빈 화면: 친구·요청이 없을 때 문구', async () => {
    setContactPicker(false);
    handlers['GET /api/friends'] = () => ok({ friends: [], incomingRequests: [] });
    renderFriends();
    expect(await screen.findByText('아직 연결된 친구가 없어요. 초대 링크를 보내 친구를 연결해 보세요')).toBeTruthy();
    expect(screen.getByText('받은 요청이 없어요')).toBeTruthy();
  });

  test('WF 0-4: 조회 실패 시 오류 문구와 다시 시도', async () => {
    setContactPicker(false);
    handlers['GET /api/friends'] = () => fail(500, 'INTERNAL_ERROR');
    renderFriends();
    expect(await screen.findByText('잠시 후 다시 시도해 주세요')).toBeTruthy();
  });

  test('친구 목록에서 친구 삭제 확인 시 DELETE /api/friends/[userId] 호출 및 목록 제거', async () => {
    setContactPicker(false);
    handlers['DELETE /api/friends/usr_minsu'] = () => ok({ userId: 'usr_minsu', removed: true });
    renderFriends();
    fireEvent.click(await screen.findByRole('button', { name: '민수 친구 삭제' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(dialog.querySelectorAll('button')[1]);
    await waitFor(() =>
      expect(calls.some((c) => c.method === 'DELETE' && c.url === '/api/friends/usr_minsu')).toBe(true),
    );
    expect(screen.queryByRole('link', { name: /민수/ })).toBeNull();
  });
});

const renderOnboarding = () =>
  render(
    <ToastProvider>
      <OnboardingScreen />
    </ToastProvider>,
  );

describe('S-10 가입 후', () => {
  test('REQ-03 AC-1(C-01): 초대 링크 가입자는 [ 맞팔하기 ] 1탭으로 친구가 되고 S-09로 간다', async () => {
    handlers['POST /api/onboarding/complete'] = () =>
      ok({ firstTime: true, ref: 'invite', suggestion: { type: 'invite', inviteCode: 'iv_k3m9', user: { userId: 'usr_minsu', name: '민수' } } });
    handlers['POST /api/invites/iv_k3m9/accept'] = () => ok({ friend: { userId: 'usr_minsu', name: '민수' }, alreadyFriends: false });
    renderOnboarding();
    expect(await screen.findByText('민수 님이 초대했어요')).toBeTruthy();
    expect(screen.getByText('서로 친구가 되면 다시 간 곳을 볼 수 있어요')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '맞팔하기' }));
    expect(await screen.findByText('민수 님과 친구가 됐어요')).toBeTruthy();
    expect(push).toHaveBeenCalledWith('/pick');
    expect(calls.filter((c) => c.url === '/api/onboarding/complete')).toHaveLength(1);
  });

  test('REQ-03 AC-7(D-09): 공유 링크 가입자는 [ 요청 보내기 ](channel=request), 이미 보냈어도 보낸 것으로 처리', async () => {
    handlers['POST /api/onboarding/complete'] = () =>
      ok({ firstTime: true, ref: 'share', suggestion: { type: 'share_request', user: { userId: 'usr_jieun', name: '지은' } } });
    handlers['POST /api/friend-requests'] = () => fail(409, 'REQUEST_EXISTS');
    renderOnboarding();
    expect(await screen.findByText('지은 님에게 맞팔 요청을 보낼까요?')).toBeTruthy();
    expect(screen.getByText('지은 님이 수락하면 친구가 돼요')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '요청 보내기' }));
    expect(await screen.findByText('요청을 보냈어요. 지은 님이 수락하면 친구가 돼요')).toBeTruthy();
    expect(calls.find((c) => c.url === '/api/friend-requests')!.body).toEqual({ toUserId: 'usr_jieun', channel: 'request' });
    expect(push).toHaveBeenCalledWith('/pick');
  });

  test('QA M2-FE-3: 상대가 먼저 나에게 요청했으면(REQUEST_EXISTS) 그 요청을 수락하고 "친구가 됐어요"', async () => {
    handlers['POST /api/onboarding/complete'] = () =>
      ok({ firstTime: true, ref: 'share', suggestion: { type: 'share_request', user: { userId: 'usr_hana', name: '하나' } } });
    handlers['POST /api/friend-requests'] = () => fail(409, 'REQUEST_EXISTS');
    renderOnboarding();
    fireEvent.click(await screen.findByRole('button', { name: '요청 보내기' }));
    expect(await screen.findByText('하나 님과 친구가 됐어요')).toBeTruthy();
    expect(calls.some((c) => c.url === '/api/friend-requests/fr_01/accept')).toBe(true);
    expect(push).toHaveBeenCalledWith('/pick');
  });

  test('S-10: 제안이 없으면 맞팔 화면을 건너뛰고 S-09, [ 나중에 ]도 연결 없이 S-09', async () => {
    handlers['POST /api/onboarding/complete'] = () => ok({ firstTime: true, ref: 'organic', suggestion: null });
    renderOnboarding();
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/pick'));
    cleanup();
    handlers['POST /api/onboarding/complete'] = () =>
      ok({ firstTime: true, ref: 'invite', suggestion: { type: 'invite', inviteCode: 'iv_k3m9', user: { userId: 'usr_minsu', name: '민수' } } });
    renderOnboarding();
    fireEvent.click(await screen.findByRole('button', { name: '나중에' }));
    expect(push).toHaveBeenCalledWith('/pick');
    expect(calls.some((c) => c.url.includes('/accept'))).toBe(false);
  });

  test('S-10: 가입 실패 시 "가입하지 못했어요" + [ 다시 시도 ]', async () => {
    let n = 0;
    handlers['POST /api/onboarding/complete'] = () =>
      ++n === 1 ? fail(500, 'INTERNAL_ERROR') : ok({ firstTime: true, ref: 'organic', suggestion: null });
    renderOnboarding();
    expect(await screen.findByText('가입하지 못했어요')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '다시 시도' }));
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/pick'));
  });
});
