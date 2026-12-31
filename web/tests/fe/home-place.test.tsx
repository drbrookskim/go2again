// @vitest-environment jsdom
// M3 FE: S-01 홈, S-04 장소 상세. DB 접근 없음(fetch를 계약 예시로 흉내 낸다).
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within, configure } from '@testing-library/react';

// 전체 테스트를 동시에 돌릴 때 느려져도 흔들리지 않게 비동기 대기 시간을 늘린다
configure({ asyncUtilTimeout: 4000 });

const trackSpy = vi.fn();
vi.mock('@/lib/track-client', () => ({
  trackClient: (...a: unknown[]) => trackSpy(...a),
  startSession: () => 's_test',
  activeSessionId: () => 's_test',
}));
const back = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ back, push: vi.fn(), replace: vi.fn() }), usePathname: () => '/' }));
vi.mock('next/link', () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

const { ToastProvider } = await import('@/components/feedback/ToastProvider');
const { CheckinProvider } = await import('@/components/checkin/CheckinProvider');
const { HomeScreen, LAST_AREA_KEY } = await import('@/components/home/HomeScreen');
const { PlaceDetailScreen } = await import('@/components/place/PlaceDetailScreen');

type Call = { url: string; method: string; body: unknown };
let calls: Call[] = [];
let handlers: Record<string, (c: Call) => Response | Promise<Response>> = {};
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
const ok = (data: unknown) => json(200, { data, error: null });
const fail = (status: number, code: string) => json(status, { data: null, error: { code, message: code } });

const place = (n: number, area = 'seongsu') => ({ placeId: `pl_sn_0${n}`, name: `성수 가게${n}`, area, category: '한식' });
const fv = (name: string, visitCount: number, day: string) => ({
  userId: `usr_${name}`,
  name,
  visitCount,
  lastVisitedAt: `2026-11-${day}T03:00:00.000Z`,
});
function areaResult(area: string, count: number) {
  return {
    area,
    initialLimit: 5,
    items: Array.from({ length: count }, (_, i) => ({
      place: place(i + 1, area),
      friends: i === 0 ? [fv('민수', 4, '05'), fv('지은', 3, '01')] : [fv('지은', 2, '01')],
      saved: false,
    })),
    seeders: [],
  };
}

beforeEach(() => {
  calls = [];
  trackSpy.mockClear();
  back.mockClear();
  window.localStorage.clear();
  handlers = {
    'GET /api/areas/seongsu/my-pins': () => ok({ items: [] }),
    'GET /api/areas/yeonnam/my-pins': () => ok({ items: [] }),
    'GET /api/areas/euljiro/my-pins': () => ok({ items: [] }),
    'GET /api/areas/seongsu/friend-places': () => ok(areaResult('seongsu', 7)),
    'GET /api/areas/yeonnam/friend-places': () => ok(areaResult('yeonnam', 2)),
    'GET /api/areas/euljiro/friend-places': () =>
      ok({
        area: 'euljiro',
        initialLimit: 5,
        items: [],
        seeders: [
          {
            user: { userId: 'usr_seoyeon', name: '서연' },
            place: { placeId: 'pl_ej_01', name: '을지로 노가리집', area: 'euljiro', category: '술집' },
            visitCount: 5,
            lastVisitedAt: '2026-11-05T03:00:00.000Z',
          },
        ],
      }),
    'POST /api/saves': (c) => ok({ placeId: (c.body as { placeId: string }).placeId, saved: true }),
    'DELETE /api/saves/pl_sn_01': () => ok({ placeId: 'pl_sn_01', saved: false }),
    'GET /api/places/pl_sn_01': () =>
      ok({
        place: { ...place(1), lat: 37.5446, lng: 127.0559, address: '서울 성동구' },
        friendRecords: [fv('민수', 4, '05'), { ...fv('지은', 3, '01'), lastVisitedAt: '2026-10-28T03:00:00.000Z' }],
        myRecord: { visitCount: 2, lastVisitedAt: '2026-11-22T03:00:00.000Z' },
        saved: false,
        needsCheck: false,
      }),
    'POST /api/places/pl_sn_01/reports': () => ok({ received: true }),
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

const wrap = (ui: React.ReactNode) =>
  render(
    <ToastProvider>
      <CheckinProvider flushOnMount={false}>{ui}</CheckinProvider>
    </ToastProvider>,
  );
const eventsNamed = (n: string) => trackSpy.mock.calls.filter((c) => c[0] === n).map((c) => c[1]);

describe('S-01 홈', () => {
  test('REQ-04 AC-1: 상권 칩 탭 시 area_list_opened(area, item_count)', async () => {
    wrap(<HomeScreen />);
    await screen.findByTestId('friend-places');
    // 첫 진입 기본 상권(성수)도 기록(Q-08)
    // 기록은 목록 렌더 뒤 effect에서 나가므로 기다린다(QA M6: 경쟁 조건으로 간헐 실패)
    await waitFor(() =>
      expect(eventsNamed('area_list_opened')[0]).toMatchObject({ area: 'seongsu', item_count: 7, session_id: 's_test' }),
    );
    fireEvent.click(screen.getByRole('button', { name: '서울 연남' }));
    await screen.findByText('서울 연남 · 친구가 다시 간 곳');
    await waitFor(() => expect(eventsNamed('area_list_opened')).toHaveLength(2));
    expect(eventsNamed('area_list_opened')[1]).toMatchObject({ area: 'yeonnam', item_count: 2 });
    expect(typeof (eventsNamed('area_list_opened')[1] as { opened_at: string }).opened_at).toBe('string');
    expect(eventsNamed('list_viewed')).toEqual([{ list_type: 'area' }]);
    expect(window.localStorage.getItem(LAST_AREA_KEY)).toBe('yeonnam');
  });

  test('REQ-04 AC-1: 마지막으로 본 상권으로 시작한다', async () => {
    window.localStorage.setItem(LAST_AREA_KEY, 'yeonnam');
    wrap(<HomeScreen />);
    expect(await screen.findByText('서울 연남 · 친구가 다시 간 곳')).toBeTruthy();
    expect(screen.getByRole('button', { name: '서울 연남' }).getAttribute('aria-pressed')).toBe('true');
  });

  test('REQ-04 AC-4: 처음 5곳만, 6곳 이상일 때만 [ 더 보기 ]', async () => {
    wrap(<HomeScreen />);
    const list = await screen.findByTestId('friend-places');
    expect(within(list).getAllByRole('listitem')).toHaveLength(5);
    fireEvent.click(screen.getByRole('button', { name: '더 보기' }));
    expect(within(screen.getByTestId('friend-places')).getAllByRole('listitem')).toHaveLength(7);
    expect(calls.filter((c) => c.url.includes('/friend-places'))).toHaveLength(1); // 네트워크 없이 펼침(TD-15)
    cleanup();
    window.localStorage.setItem(LAST_AREA_KEY, 'yeonnam');
    wrap(<HomeScreen />);
    const ynList = await screen.findByTestId('friend-places');
    expect(within(ynList).getByText('성수 가게2')).toBeTruthy();
    expect(screen.queryByRole('button', { name: '더 보기' })).toBeNull();
  });

  test('REQ-04 AC-5: 카드는 장소명과 "민수 4회 · 지은 3회 다시 감"만, 다른 수치 없음', async () => {
    wrap(<HomeScreen />);
    const list = await screen.findByTestId('friend-places');
    const first = within(list).getByText('성수 가게1').closest('li')!;
    expect(within(first).getByText('민수 4회 · 지은 3회 다시 감')).toBeTruthy();
    const digits = (first.textContent ?? '').replace(/\d+회/g, '').replace('성수 가게1', '');
    expect(digits).not.toMatch(/\d/);
    expect(within(first).getByRole('link', { name: /성수 가게1/ }).getAttribute('href')).toBe('/places/pl_sn_01');
  });

  test('EX-08·REQ-04 AC-7: 빈 상권은 안내 + 가본 곳 고르기(친구 초대하기 제거) + 초기 기록자', async () => {
    window.localStorage.setItem(LAST_AREA_KEY, 'euljiro');
    wrap(<HomeScreen />);
    expect(await screen.findByText('아직 이 동네에 친구 기록이 없어요. 가본 곳을 골라 담거나 친구를 초대해 보세요')).toBeTruthy();
    expect(screen.getByRole('link', { name: '가본 곳 고르기' }).getAttribute('href')).toBe('/pick');
    expect(screen.queryByRole('link', { name: '친구 초대하기' })).toBeNull();
    expect(screen.getByText('초기 기록자')).toBeTruthy();
    expect(screen.getByText('서연 · 을지로 노가리집 5회 · 최근 11.05')).toBeTruthy();
  });

  test('지도 우측 팝업 타일에 방문예정 정보 표시 및 실제방문 태깅', async () => {
    handlers['GET /api/areas/euljiro/friend-places'] = () => ok({ area: 'euljiro', initialLimit: 5, items: [], seeders: [] });
    handlers['GET /api/areas/euljiro/my-pins'] = () =>
      ok({
        items: [
          { placeId: 'pl_ej_01', name: '을지로 노가리', area: 'euljiro', category: '주점', lat: 37.566, lng: 126.991, kind: 'actual', verified: true, visitCount: 1 },
          { placeId: 'pl_ej_02', name: '을지로 냉면', area: 'euljiro', category: '한식', lat: 37.5663, lng: 126.9913, kind: 'planned', verified: false, visitCount: 0, plannedOrigin: 'picked' },
        ],
      });
    handlers['POST /api/dev/tag-visit'] = (c) =>
      ok({
        visitId: 'vs_dev_1',
        placeId: (c.body as { placeId: string }).placeId,
        placeName: '을지로 냉면',
        area: 'euljiro',
        status: 'counted',
        heldReason: null,
        visitCount: 1,
        lastVisitedAt: '2026-11-22T03:00:00.000Z',
        promoted: false,
        replayed: false,
      });
    window.localStorage.setItem(LAST_AREA_KEY, 'euljiro');
    wrap(<HomeScreen />);
    const summary = await screen.findByTestId('map-overlay-summary');
    expect(summary.textContent).toContain('실제방문 1');
    expect(summary.textContent).toContain('방문예정 1');
    // 요약 바는 지도 컨테이너 바깥 바로 위에 위치해야 한다
    expect(screen.getByTestId('area-sketch-map').contains(summary)).toBe(false);
    const plannedList = await screen.findByTestId('planned-map-places');
    expect(within(plannedList).getByText('을지로 냉면')).toBeTruthy();
    expect(within(plannedList).getByText('방문예정 · 담음')).toBeTruthy();
    fireEvent.click(within(plannedList).getByRole('button', { name: '실제방문 태깅' }));
    await waitFor(() =>
      expect(calls.find((c) => c.method === 'POST' && c.url === '/api/dev/tag-visit')?.body).toEqual({ placeId: 'pl_ej_02' }),
    );
    expect(await screen.findByText('을지로 냉면 · 실제방문 태깅 완료 (1회)')).toBeTruthy();
  });

  test('홈 지도 카드에서 삭제 확인 시 DELETE /api/me/records/[placeId] 호출', async () => {
    handlers['GET /api/areas/euljiro/friend-places'] = () => ok({ area: 'euljiro', initialLimit: 5, items: [], seeders: [] });
    handlers['GET /api/areas/euljiro/my-pins'] = () =>
      ok({
        items: [
          { placeId: 'pl_ej_02', name: '을지로 냉면', area: 'euljiro', category: '한식', lat: 37.5663, lng: 126.9913, kind: 'planned', verified: false, visitCount: 0, plannedOrigin: 'picked' },
        ],
      });
    handlers['DELETE /api/me/records/pl_ej_02'] = () => ok({ placeId: 'pl_ej_02', deleted: true });
    window.localStorage.setItem(LAST_AREA_KEY, 'euljiro');
    wrap(<HomeScreen />);
    fireEvent.click(await screen.findByRole('button', { name: '을지로 냉면 삭제' }));
    const dialog = await screen.findByTestId('confirm-delete-dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: '삭제' }));
    await waitFor(() =>
      expect(calls.some((c) => c.method === 'DELETE' && c.url === '/api/me/records/pl_ej_02')).toBe(true),
    );
    expect(await screen.findByText('을지로 냉면 기록을 삭제했어요')).toBeTruthy();
  });

  test('REQ-04 AC-7: 동의한 초기 기록자가 없으면 영역을 숨긴다', async () => {
    handlers['GET /api/areas/euljiro/friend-places'] = () => ok({ area: 'euljiro', initialLimit: 5, items: [], seeders: [] });
    window.localStorage.setItem(LAST_AREA_KEY, 'euljiro');
    wrap(<HomeScreen />);
    await screen.findByText('아직 이 동네에 친구 기록이 없어요. 가본 곳을 골라 담거나 친구를 초대해 보세요');
    expect(screen.queryByText('초기 기록자')).toBeNull();
  });

  test('REQ-07 AC-1: [ 저장 ] → [ 저장됨 ](source=friend_list), 다시 누르면 해제', async () => {
    wrap(<HomeScreen />);
    fireEvent.click(await screen.findByRole('button', { name: '성수 가게1 저장' }));
    expect(await screen.findByRole('button', { name: '성수 가게1 저장됨' })).toBeTruthy();
    expect(calls.find((c) => c.method === 'POST' && c.url === '/api/saves')!.body).toEqual({ placeId: 'pl_sn_01', source: 'friend_list' });
    fireEvent.click(screen.getByRole('button', { name: '성수 가게1 저장됨' }));
    expect(await screen.findByRole('button', { name: '성수 가게1 저장' })).toBeTruthy();
    expect(calls.some((c) => c.method === 'DELETE' && c.url === '/api/saves/pl_sn_01')).toBe(true);
  });

  test('REQ-07: 저장 실패면 되돌리고 0-4 문구', async () => {
    handlers['POST /api/saves'] = () => fail(500, 'INTERNAL_ERROR');
    wrap(<HomeScreen />);
    fireEvent.click(await screen.findByRole('button', { name: '성수 가게1 저장' }));
    expect(await screen.findByText('잠시 후 다시 시도해 주세요')).toBeTruthy();
    expect(screen.getByRole('button', { name: '성수 가게1 저장' })).toBeTruthy();
  });

  test('WF 0-4: 목록 조회 실패 시 오류와 다시 시도', async () => {
    handlers['GET /api/areas/seongsu/friend-places'] = () => fail(500, 'INTERNAL_ERROR');
    wrap(<HomeScreen />);
    expect(await screen.findByText('잠시 후 다시 시도해 주세요')).toBeTruthy();
    expect(screen.getByRole('button', { name: '서울 성수' })).toBeTruthy(); // 칩은 유지
  });

  test('로그인된 사용자 이름이 있으면 홈 우측 상단에 계정 아이콘(/me)을 보인다', async () => {
    wrap(<HomeScreen userName="민수" />);
    const badge = await screen.findByTestId('logged-in-user-badge');
    expect(badge.getAttribute('href')).toBe('/me');
    expect(badge.getAttribute('aria-label')).toBe('민수 계정 · 설정으로 이동');
    expect(badge.getAttribute('title')).toBe('민수 계정 · 설정으로 이동');
    expect(badge.textContent).toContain('민');
  });

  test('홈의 중복 기록·담기 링크를 정리하고 하단 컴패니언 타일만 단일 진입점으로 유지한다', async () => {
    wrap(<HomeScreen />);
    await screen.findByTestId('friend-places');
    expect(screen.queryByRole('link', { name: '내 기록 보기' })).toBeNull();
    expect(screen.queryByRole('link', { name: '기록 보기' })).toBeNull();
    const mapGuideLink = screen.getByRole('link', { name: '공유한 내 맛집 지도 확인하기' });
    const pickTileLink = screen.getByRole('link', { name: '빠른 이동: 가본 곳 고르기' });
    expect(mapGuideLink.getAttribute('href')).toBe('/records');
    expect(pickTileLink.getAttribute('href')).toBe('/pick');
    expect(mapGuideLink.closest('.grid')?.className ?? '').not.toContain('hidden');
  });

  test('REQ-06 AC-4: 홈·지역 목록 화면 코드에 위치 API 호출 없음(정적 검사)', () => {
    for (const f of [
      'src/components/home/HomeScreen.tsx',
      'src/components/home/AreaChips.tsx',
      'src/components/home/FriendPlaceCard.tsx',
      'src/components/home/SeederList.tsx',
      'src/app/page.tsx',
    ]) {
      expect(readFileSync(f, 'utf-8')).not.toMatch(/geolocation|getCurrentPosition|getPositionOnce/);
    }
  });
});

describe('S-04 장소 상세', () => {
  test('REQ-04 AC-8: 친구 행 "민수 4회 · 최근 11.05", 내 기록 줄, 상권·분류', async () => {
    wrap(<PlaceDetailScreen placeId="pl_sn_01" />);
    expect(await screen.findByText('민수 4회 · 최근 11.05')).toBeTruthy();
    expect(screen.getByText('지은 3회 · 최근 10.28')).toBeTruthy();
    expect(screen.getByText('친구가 다시 간 기록')).toBeTruthy();
    expect(screen.getByText('내 기록: 2회 방문 · 최근 11.22')).toBeTruthy();
    expect(screen.getByText('서울 성수 · 한식')).toBeTruthy();
    expect(screen.queryByText('확인 필요: 정보가 바뀌었을 수 있어요')).toBeNull();
  });

  test('REQ-04 AC-8·REQ-06 AC-6: 친구 기록이 없으면 "친구가 다시 간 기록은 아직 없어요", 방문 0회면 내 기록 줄 숨김, EX-07 라벨', async () => {
    handlers['GET /api/places/pl_sn_01'] = () =>
      ok({
        place: { ...place(1), lat: 37.5, lng: 127.0, address: null },
        friendRecords: [],
        myRecord: null,
        saved: true,
        needsCheck: true,
      });
    wrap(<PlaceDetailScreen placeId="pl_sn_01" />);
    expect(await screen.findByText('친구가 다시 간 기록은 아직 없어요')).toBeTruthy();
    expect(screen.queryByText(/내 기록:/)).toBeNull();
    expect(screen.getByText('확인 필요: 정보가 바뀌었을 수 있어요')).toBeTruthy();
    expect(screen.getByRole('button', { name: '성수 가게1 MY 등록됨' })).toBeTruthy();
  });

  test('REQ-07 AC-3: 외부 지도 버튼이 external_map_opened(target_app, source=place_detail) 후 이동', async () => {
    wrap(<PlaceDetailScreen placeId="pl_sn_01" />);
    await screen.findByText('민수 4회 · 최근 11.05');
    const links = ['네이버 지도', '카카오맵', '구글 지도'].map((n) => screen.getByRole('link', { name: n }));
    expect(links[1].getAttribute('href')).toBe(`https://map.kakao.com/link/map/${encodeURIComponent('성수 가게1')},37.5446,127.0559`);
    expect(links[0].getAttribute('href')).toContain('https://map.naver.com/p/search/');
    expect(links[2].getAttribute('href')).toContain('https://www.google.com/maps/search/?api=1&query=');
    for (const a of links) expect(a.getAttribute('target')).toBe('_blank');
    fireEvent.click(links[1]);
    expect(trackSpy).toHaveBeenCalledWith(
      'external_map_opened',
      { place_id: 'pl_sn_01', target_app: 'kakao', source: 'place_detail', session_id: 's_test' },
      { beacon: true },
    );
  });

  test('자주 사용하는 지도 앱이 설정되면 상세에서 해당 앱 외에는 disabled 처리된다', async () => {
    window.localStorage.setItem('dg_preferred_map', 'kakao');
    wrap(<PlaceDetailScreen placeId="pl_sn_01" />);
    await screen.findByText('민수 4회 · 최근 11.05');
    const kakao = screen.getByRole('link', { name: '카카오맵' });
    expect(kakao.getAttribute('href')).toContain('https://map.kakao.com/link/map/');
    const naver = screen.getByRole('button', { name: '네이버 지도' }) as HTMLButtonElement;
    const google = screen.getByRole('button', { name: '구글 지도' }) as HTMLButtonElement;
    expect(naver.disabled).toBe(true);
    expect(google.disabled).toBe(true);
    expect(screen.getByText(/자주 사용하는 지도 앱\(카카오맵\)만 활성화돼 있어요/)).toBeTruthy();
  });

  test('REQ-07 AC-1: 상세 저장은 source=place_detail', async () => {
    wrap(<PlaceDetailScreen placeId="pl_sn_01" />);
    fireEvent.click(await screen.findByRole('button', { name: '성수 가게1 MY' }));
    await screen.findByRole('button', { name: '성수 가게1 MY 등록됨' });
    expect(calls.find((c) => c.url === '/api/saves')!.body).toEqual({ placeId: 'pl_sn_01', source: 'place_detail' });
  });

  test('REQ-10 AC-5·D-14: "정보가 달라요"는 텍스트 입력 없이 신고하고, 반복해도 같은 토스트', async () => {
    wrap(<PlaceDetailScreen placeId="pl_sn_01" />);
    fireEvent.click(await screen.findByRole('button', { name: '정보가 달라요' }));
    expect(await screen.findByText('알려 주셔서 고마워요')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '정보가 달라요' }));
    await waitFor(() => expect(calls.filter((c) => c.url.endsWith('/reports'))).toHaveLength(2));
    expect(calls.find((c) => c.url.endsWith('/reports'))!.body).toEqual({});
    expect(screen.queryByRole('textbox')).toBeNull();
  });

  test('S-04: 뒤로 버튼, 로딩 중에는 헤더와 스켈레톤만', async () => {
    let release: () => void = () => undefined;
    const orig = handlers['GET /api/places/pl_sn_01'];
    handlers['GET /api/places/pl_sn_01'] = (c) => new Promise((r) => (release = () => r(orig(c) as Response)));
    wrap(<PlaceDetailScreen placeId="pl_sn_01" />);
    expect(screen.getByTestId('skeleton')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '뒤로' }));
    expect(back).toHaveBeenCalled();
    release();
    expect(await screen.findByText('민수 4회 · 최근 11.05')).toBeTruthy();
  });
});
