// @vitest-environment jsdom
// M4 FE: S-05 기록 탭·컬렉션, S-09 가본 곳 고르기. DB 접근 없음(fetch를 계약 예시로 흉내 낸다).
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { cleanup, configure, fireEvent, render, screen, waitFor, within } from '@testing-library/react';

configure({ asyncUtilTimeout: 4000 });

const trackSpy = vi.fn();
vi.mock('@/lib/track-client', () => ({
  trackClient: (...a: unknown[]) => trackSpy(...a),
  startSession: () => 's_test',
  activeSessionId: () => 's_test',
}));
let search = '';
let pathname = '/records';
const push = vi.fn();
const replace = vi.fn((url: string) => {
  const [p, q = ''] = url.split('?');
  pathname = p;
  search = q;
});
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push, replace, back: vi.fn() }),
  usePathname: () => pathname,
  useSearchParams: () => new URLSearchParams(search),
}));
vi.mock('next/link', () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

const { ToastProvider } = await import('@/components/feedback/ToastProvider');
const { CheckinProvider } = await import('@/components/checkin/CheckinProvider');
const { RecordsScreen, zeroRowText } = await import('@/components/records/RecordsScreen');
const { CollectionDetailScreen } = await import('@/components/records/CollectionDetailScreen');
const { PickScreen } = await import('@/components/records/PickScreen');
const offline = await import('@/lib/offline-queue');

type Call = { url: string; method: string; body: unknown };
let calls: Call[] = [];
let handlers: Record<string, (c: Call) => Response | Promise<Response>> = {};
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
const ok = (data: unknown) => json(200, { data, error: null });
const fail = (status: number, code: string) => json(status, { data: null, error: { code, message: code } });

const P = (id: string, name: string, area: 'seongsu' | 'yeonnam' | 'euljiro' = 'seongsu') => ({ placeId: id, name, area, category: '한식' });
const RECORDS = {
  myPlaces: [{ place: P('pl_sn_01', '성수 OO국수'), visitCount: 4, lastVisitedAt: '2026-11-05T03:00:00.000Z', memo: '국물 진함', unverifiedCount: 0, heldCount: 0 }],
  oncePlaces: [{ place: P('pl_ej_03', '을지로 ☐☐집', 'euljiro'), visitCount: 1, lastVisitedAt: '2026-11-18T03:00:00.000Z', memo: null, unverifiedCount: 0, heldCount: 0 }],
  zeroPlaces: [
    { place: P('pl_sn_02', '성수 XX커피'), visitCount: 0, lastVisitedAt: null, memo: null, unverifiedCount: 0, heldCount: 0, origin: 'saved' },
    { place: P('pl_yn_04', '연남 ◇◇집', 'yeonnam'), visitCount: 0, lastVisitedAt: null, memo: null, unverifiedCount: 0, heldCount: 0, origin: 'picked' as const },
    { place: P('pl_ej_05', '을지로 △△집', 'euljiro'), visitCount: 0, lastVisitedAt: null, memo: null, unverifiedCount: 2, heldCount: 0, origin: 'unverified' as const },
  ],
};

beforeEach(() => {
  calls = [];
  trackSpy.mockClear();
  push.mockClear();
  search = '';
  pathname = '/records';
  const mem = new Map<string, unknown>();
  offline.setOfflineStoreForTest({ get: async <T,>(k: string) => mem.get(k) as T | undefined, set: async (k, v) => void mem.set(k, v) });
  handlers = {
    'GET /api/me/records': () => ok(RECORDS),
    'GET /api/collections': () => ok({ items: [{ collectionId: 'cl_01', name: '찐맛집', placeCount: 1 }] }),
    'POST /api/collections': (c) => ok({ collectionId: 'cl_02', name: (c.body as { name: string }).name, placeCount: 0 }),
    'GET /api/collections/cl_01': () =>
      ok({ collectionId: 'cl_01', name: '찐맛집', items: [{ place: P('pl_sn_01', '성수 OO국수'), visitCount: 4, lastVisitedAt: '2026-11-05T03:00:00.000Z' }] }),
    'POST /api/collections/cl_01/items': (c) => ok({ collectionId: 'cl_01', placeId: (c.body as { placeId: string }).placeId, added: true }),
    'DELETE /api/collections/cl_01/items/pl_sn_01': () => ok({ collectionId: 'cl_01', placeId: 'pl_sn_01', removed: true }),
    'GET /api/seeder-places': () =>
      ok({ items: [{ user: { userId: 'usr_seoyeon', name: '서연' }, place: P('pl_sn_01', '성수 OO국수'), visitCount: 5, lastVisitedAt: '2026-11-05T03:00:00.000Z' }] }),
    'GET /api/seed-places': (c) => {
      const area = new URL('http://x' + c.url).searchParams.get('area');
      return area === 'euljiro'
        ? ok({ area, items: [] })
        : ok({ area, items: [{ place: P('pl_sn_01', '성수 OO국수'), alreadyMine: false }, { place: P('pl_sn_02', '성수 XX커피'), alreadyMine: true }, { place: P('pl_sn_03', '성수 △△식당'), alreadyMine: false }] });
    },
    'POST /api/picks': (c) => ok({ importedCount: (c.body as { placeIds: string[] }).placeIds.length }),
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
  offline.setOfflineStoreForTest(null);
});

const wrap = (ui: React.ReactNode) =>
  render(
    <ToastProvider>
      <CheckinProvider flushOnMount={false}>{ui}</CheckinProvider>
    </ToastProvider>,
  );

describe('S-05 기록 탭', () => {
  test('REQ-02 AC-4·AC-5: 장소별 1행, 실제방문(내 맛집·나만의 맛집) / 방문예정 분리와 "N회 방문 · 최근 MM.DD"', async () => {
    wrap(<RecordsScreen />);
    const actual = await screen.findByRole('region', { name: '실제방문' });
    const mine = within(actual).getByRole('region', { name: '공유한 내 맛집' });
    expect(within(mine).getByText('성수 OO국수 · 4회 방문 · 최근 11.05')).toBeTruthy();
    expect(within(mine).getByText('국물 진함')).toBeTruthy(); // REQ-12 메모 표시
    const personal = within(actual).getByRole('region', { name: '나만의 맛집' });
    expect(within(personal).getByText('을지로 ☐☐집 · 1회 방문 · 최근 11.18')).toBeTruthy();
    expect(within(personal).getByText('을지로 △△집 · 방문 0회 · 인증 전 기록 2건')).toBeTruthy(); // Q-12
    const planned = screen.getByRole('region', { name: '방문예정' });
    expect(within(planned).getByText('성수 XX커피 · 방문 0회')).toBeTruthy(); // REQ-07 저장
    expect(within(planned).getByText('연남 ◇◇집 · 방문 0회')).toBeTruthy(); // REQ-08 고른 곳
    expect(screen.getAllByText(/성수 OO국수/)).toHaveLength(1); // 같은 장소가 두 행으로 나오지 않는다
    await waitFor(() => expect(trackSpy).toHaveBeenCalledWith('list_viewed', { list_type: 'my_record' })); // effect에서 보낸다(QA M6 #4)
    expect(screen.getByRole('link', { name: /성수 OO국수/ }).getAttribute('href')).toBe('/places/pl_sn_01');
  });

  test('Q-15: 보류만 있는 장소는 "방문 기록을 확인하고 있어요"(held > unverified > picked > saved)', () => {
    const base = { place: P('pl_x', '연남 집'), visitCount: 0, lastVisitedAt: null, memo: null, unverifiedCount: 1, heldCount: 0 };
    expect(zeroRowText({ ...base, origin: 'held' as const, heldCount: 1 })).toBe('연남 집 · 방문 기록을 확인하고 있어요');
    expect(zeroRowText({ ...base, origin: 'unverified' as const })).toBe('연남 집 · 방문 0회 · 인증 전 기록 1건');
    expect(zeroRowText({ ...base, origin: 'picked' as const })).toBe('연남 집 · 방문 0회');
  });

  test('S-05 빈 화면과 EX-03 대기 줄', async () => {
    handlers['GET /api/me/records'] = () => ok({ myPlaces: [], oncePlaces: [], zeroPlaces: [] });
    await offline.enqueueCheckin({ clientCheckinId: 'abcdef12-0100', placeId: 'pl_sn_01', method: 'location', locationProof: 'p' });
    wrap(<RecordsScreen />);
    expect(await screen.findByText('아직 기록이 없어요. 다녀온 곳이 있다면 아래 버튼으로 남겨 보세요')).toBeTruthy();
    expect(screen.getAllByRole('link', { name: '공개 맛집에서 골라보기' }).every((el) => el.getAttribute('href') === '/pick')).toBe(true);
    expect(await screen.findByText('연결되면 바로 기록할게요')).toBeTruthy();
  });

  test('기록 탭에서 장소 삭제 확인 시 DELETE /api/me/records/[placeId] 호출', async () => {
    handlers['DELETE /api/me/records/pl_sn_01'] = () => ok({ placeId: 'pl_sn_01', deleted: true });
    wrap(<RecordsScreen />);
    fireEvent.click(await screen.findByRole('button', { name: '성수 OO국수 삭제' }));
    const dialog = await screen.findByTestId('confirm-delete-dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: '삭제' }));
    await waitFor(() =>
      expect(calls.some((c) => c.method === 'DELETE' && c.url === '/api/me/records/pl_sn_01')).toBe(true),
    );
    expect(await screen.findByText('성수 OO국수 기록을 삭제했어요')).toBeTruthy();
  });

  test('컬렉션 탭에서 컬렉션 삭제 확인 시 목록에서 제거된다', async () => {
    search = 'tab=collections';
    handlers['DELETE /api/collections/cl_01'] = () => ok({ collectionId: 'cl_01', deleted: true });
    wrap(<RecordsScreen />);
    fireEvent.click(await screen.findByRole('button', { name: '찐맛집 삭제' }));
    const dialog = await screen.findByTestId('confirm-delete-dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: '삭제' }));
    await waitFor(() =>
      expect(calls.some((c) => c.method === 'DELETE' && c.url === '/api/collections/cl_01')).toBe(true),
    );
    expect(screen.queryByRole('link', { name: '찐맛집' })).toBeNull();
  });

  test('REQ-09 AC-1·AC-3: 컬렉션 탭(list_viewed collection), 나만 볼 수 있다는 안내, 새 컬렉션 만들기(제안 칩)', async () => {
    search = 'tab=collections';
    wrap(<RecordsScreen />);
    expect(await screen.findByRole('link', { name: '찐맛집' })).toBeTruthy();
    expect(screen.getByText('컬렉션은 나만 볼 수 있어요')).toBeTruthy();
    await waitFor(() => expect(trackSpy).toHaveBeenCalledWith('list_viewed', { list_type: 'collection' })); // effect에서 보낸다(QA M6 #4)
    expect(screen.queryByText(/공개 범위/)).toBeNull(); // 공개 범위 선택 UI 없음
    fireEvent.click(screen.getByRole('button', { name: '+ 새 컬렉션' }));
    const sheet = await screen.findByTestId('new-collection');
    expect(within(sheet).getByRole('button', { name: '만들기' }).hasAttribute('disabled')).toBe(true);
    fireEvent.click(within(sheet).getByRole('button', { name: '부모님 모시고' }));
    fireEvent.click(within(sheet).getByRole('button', { name: '만들기' }));
    expect(await screen.findByRole('link', { name: '부모님 모시고' })).toBeTruthy();
    expect(calls.find((c) => c.method === 'POST' && c.url === '/api/collections')!.body).toEqual({ name: '부모님 모시고' });
  });

  test('REQ-09: 컬렉션 이름은 20자에서 멈춘다, 빈 컬렉션 안내', async () => {
    search = 'tab=collections';
    handlers['GET /api/collections'] = () => ok({ items: [] });
    wrap(<RecordsScreen />);
    expect(await screen.findByText('컬렉션을 만들어 장소를 묶어 보세요')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '+ 새 컬렉션' }));
    const input = (await screen.findByLabelText('이름')) as HTMLInputElement;
    fireEvent.change(input, { target: { value: '가'.repeat(25) } });
    expect(Array.from(input.value)).toHaveLength(20);
  });

  test('REQ-09 AC-1: 컬렉션 상세에서 넣기·빼기, 항목도 "N회 방문" 형식', async () => {
    wrap(<CollectionDetailScreen collectionId="cl_01" />);
    expect(await screen.findByText('성수 OO국수 · 4회 방문 · 최근 11.05')).toBeTruthy();
    await waitFor(() => expect(trackSpy).toHaveBeenCalledWith('list_viewed', { list_type: 'collection' })); // effect에서 보낸다(QA M6 #4)
    // QA m4fe-1: 넣기 후보도 기록 탭과 같은 표기(미인증 Q-12)
    expect(await screen.findByText('을지로 △△집 · 방문 0회 · 인증 전 기록 2건')).toBeTruthy();
    fireEvent.click(await screen.findByRole('button', { name: '을지로 ☐☐집 넣기' }));
    await waitFor(() => expect(calls.some((c) => c.url === '/api/collections/cl_01/items' && c.method === 'POST')).toBe(true));
    fireEvent.click(screen.getByRole('button', { name: '성수 OO국수 빼기' }));
    await waitFor(() => expect(screen.queryByRole('button', { name: '성수 OO국수 빼기' })).toBeNull());
  });

  test('Q-15: 보류만 있는 장소(origin=held)는 컬렉션 추가 후보에서 제외된다', async () => {
    handlers['GET /api/me/records'] = () =>
      ok({
        myPlaces: [],
        oncePlaces: [],
        zeroPlaces: [
          { place: P('pl_held', '성수 보류집'), visitCount: 0, lastVisitedAt: null, memo: null, origin: 'held', unverifiedCount: 0, heldCount: 1 },
          { place: P('pl_pick', '성수 담은집'), visitCount: 0, lastVisitedAt: null, memo: null, origin: 'picked', unverifiedCount: 0, heldCount: 0 },
        ],
      });
    wrap(<CollectionDetailScreen collectionId="cl_01" />);
    expect(await screen.findByRole('button', { name: '성수 담은집 넣기' })).toBeTruthy();
    expect(screen.queryByText(/성수 보류집/)).toBeNull();
  });

  test('컬렉션 상세에서 컬렉션 삭제 시 DELETE 후 컬렉션 탭으로 이동', async () => {
    handlers['DELETE /api/collections/cl_01'] = () => ok({ collectionId: 'cl_01', deleted: true });
    wrap(<CollectionDetailScreen collectionId="cl_01" />);
    fireEvent.click(await screen.findByRole('button', { name: '컬렉션 삭제' }));
    const dialog = await screen.findByTestId('confirm-delete-dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: '삭제' }));
    await waitFor(() =>
      expect(calls.some((c) => c.method === 'DELETE' && c.url === '/api/collections/cl_01')).toBe(true),
    );
    expect(replace).toHaveBeenCalledWith('/records?tab=collections');
  });
});

describe('S-09 가본 곳 고르기', () => {
  test('EX-08·REQ-04 AC-7: 빈 화면 문구(step=start), [ 가본 곳 고르기 ] [ 친구 초대하기 ], 초기 기록자 "이름 · 장소 N회 · 최근 MM.DD"', async () => {
    pathname = '/pick';
    search = 'step=start';
    wrap(<PickScreen />);
    expect(screen.getByText('아직 이 동네에 친구 기록이 없어요. 가본 곳을 골라 담거나 친구를 초대해 보세요')).toBeTruthy();
    expect(screen.getByRole('link', { name: '친구 초대하기' }).getAttribute('href')).toBe('/friends');
    expect(await screen.findByText('서연 · 성수 OO국수 5회 · 최근 11.05')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '공개 맛집에서 골라보기' }));
    expect(replace).toHaveBeenCalledWith('/pick?step=choose&area=all', { scroll: false });
  });

  test('/pick 기본 진입은 전체 공유된 가본 곳 고르기 리스트(area=all)를 바로 연다', async () => {
    pathname = '/pick';
    search = '';
    wrap(<PickScreen />);
    expect(await screen.findByText('공유된 장소 3곳')).toBeTruthy();
    expect(calls.some((c) => c.url === '/api/seed-places?area=all')).toBe(true);
    expect(screen.getByRole('checkbox', { name: '성수 OO국수' })).toBeTruthy();
  });

  test('REQ-08 AC-1·AC-2·AC-5: 탭으로 고르고 "선택한 N곳 담기"(0곳이면 비활성), 담은 뒤 /records', async () => {
    pathname = '/pick';
    search = 'step=choose&area=seongsu';
    wrap(<PickScreen />);
    expect(await screen.findByText("체크한 곳은 기록의 '방문예정'으로 들어가요.", { exact: false })).toBeTruthy();
    expect(screen.getByText('다녀온 뒤 영수증·위치로 2번 인증하면 공유한 내 맛집이 돼요', { exact: false })).toBeTruthy();
    expect(screen.getByRole('button', { name: '선택한 0곳 담기' }).hasAttribute('disabled')).toBe(true);
    const already = (await screen.findByRole('checkbox', { name: '성수 XX커피' })) as HTMLInputElement;
    expect(already.checked && already.disabled).toBe(true); // 이미 내 기록
    expect(screen.queryByRole('textbox')).toBeNull(); // 키보드 없음
    fireEvent.click(screen.getByRole('checkbox', { name: '성수 OO국수' }));
    fireEvent.click(screen.getByRole('checkbox', { name: '성수 △△식당' }));
    fireEvent.click(screen.getByRole('button', { name: '선택한 2곳 담기' }));
    await waitFor(() => expect(push).toHaveBeenCalledWith('/records'));
    expect(calls.find((c) => c.url === '/api/picks')!.body).toEqual({ placeIds: ['pl_sn_01', 'pl_sn_03'] });
  });

  test('S-09: 담기 실패 문구와 다시 시도, 시드 장소 없는 상권 안내', async () => {
    pathname = '/pick';
    search = 'step=choose&area=seongsu';
    handlers['POST /api/picks'] = () => fail(500, 'INTERNAL_ERROR');
    const { unmount } = wrap(<PickScreen />);
    fireEvent.click(await screen.findByRole('checkbox', { name: '성수 OO국수' }));
    fireEvent.click(screen.getByRole('button', { name: '선택한 1곳 담기' }));
    expect(await screen.findByText('담지 못했어요. 나중에 다시 시도하거나 친구를 초대해 보세요')).toBeTruthy();
    expect(screen.getByRole('button', { name: '다시 시도' })).toBeTruthy();
    unmount();
    search = 'step=choose&area=euljiro';
    wrap(<PickScreen />);
    expect(await screen.findByText('이 동네는 아직 고를 수 있는 곳이 없어요')).toBeTruthy();
  });
});
