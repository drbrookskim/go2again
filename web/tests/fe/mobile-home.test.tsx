// @vitest-environment jsdom
// 모바일(/home) 스케치 기반 뷰: 상단 계정 아이콘 → 폴더 탭(컬렉션) → 3열 원형 가게 그리드(스크롤)
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within, configure } from '@testing-library/react';
import type { OntologyGraph } from '@/domain/ontology';

configure({ asyncUtilTimeout: 4000 });

const { MobileHomeView } = await import('@/components/home/MobileHomeView');

const SAMPLE_GRAPH: OntologyGraph = {
  meId: 'person:me',
  nodes: [
    {
      id: 'place:p1',
      kind: 'place',
      label: '성수 골목국수',
      props: {
        placeId: 'p1',
        area: 'seongsu',
        areaLabel: '성수',
        category: '한식',
        occasions: [],
        lat: 37.54,
        lng: 127.05,
        address: null,
        tier: 'shared',
        myVisitCount: 2,
        myVerified: true,
        myTagged: true,
        myPlanned: false,
        friendTaggers: [],
        myMemo: '동치미 국물이 끝내줘요',
        memos: [
          {
            userId: 'usr_jieun',
            userName: '지은',
            isMe: false,
            memo: '웨이팅 있지만 꼭 가야 함',
            updatedAt: '2026-12-30T10:00:00.000Z',
          },
          {
            userId: 'usr_me',
            userName: '민수',
            isMe: true,
            memo: '동치미 국물이 끝내줘요',
            updatedAt: '2026-12-28T10:00:00.000Z',
          },
        ],
        totalTaggers: 2,
        totalVisits: 5,
        nextGoToScore: 0,
      },
    },
    {
      id: 'place:p2',
      kind: 'place',
      label: '연남 모퉁이커피',
      props: {
        placeId: 'p2',
        area: 'yeonnam',
        areaLabel: '연남',
        category: '카페',
        occasions: [],
        lat: 37.56,
        lng: 126.92,
        address: null,
        tier: 'solo',
        myVisitCount: 1,
        myVerified: true,
        myTagged: true,
        myPlanned: false,
        friendTaggers: [],
        myMemo: null,
        totalTaggers: 1,
        totalVisits: 1,
        nextGoToScore: 0,
      },
    },
    {
      id: 'place:p3',
      kind: 'place',
      label: '을지로 연탄돼지',
      props: {
        placeId: 'p3',
        area: 'euljiro',
        areaLabel: '을지로',
        category: '고기',
        occasions: [],
        lat: 37.56,
        lng: 126.99,
        address: null,
        tier: 'friend',
        myVisitCount: 0,
        myVerified: false,
        myTagged: false,
        myPlanned: false,
        friendTaggers: [],
        myMemo: null,
        totalTaggers: 1,
        totalVisits: 3,
        nextGoToScore: 1,
      },
    },
  ],
  edges: [],
  summary: {
    totalPlaces: 3,
    soloCount: 1,
    sharedCount: 1,
    friendOnlyCount: 1,
    plannedCount: 0,
    friendCount: 1,
    areaCount: 3,
    categoryCount: 3,
  },
};

function okJson(data: unknown) {
  return new Response(JSON.stringify({ data, error: null }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
}

let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method ?? 'GET';
    if (url === '/api/collections' && method === 'GET') {
      return okJson({
        items: [
          { collectionId: 'cl_1', name: '찐맛집', placeCount: 1 },
          { collectionId: 'cl_2', name: '빈모음', placeCount: 0 },
        ],
      });
    }
    if (url === '/api/collections' && method === 'POST') {
      const body = JSON.parse(String(init?.body ?? '{}'));
      return okJson({ collectionId: 'cl_new', name: body.name, placeCount: 0 });
    }
    if (url === '/api/collections/cl_1') {
      return okJson({
        collectionId: 'cl_1',
        name: '찐맛집',
        items: [
          {
            place: { placeId: 'p1', name: '성수 골목국수', area: 'seongsu', category: '한식' },
            visitCount: 3,
            lastVisitedAt: '2026-12-20T00:00:00.000Z',
          },
        ],
      });
    }
    if (url === '/api/collections/cl_2' || url === '/api/collections/cl_new') {
      return okJson({
        collectionId: url.split('/').pop(),
        name: url.endsWith('cl_new') ? '데이트' : '빈모음',
        items: [],
      });
    }
    return okJson({});
  });
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('MobileHomeView', () => {
  test('상단 계정 아이콘(/me)과 전체 탭 기본 리스트 렌더링', async () => {
    render(
      <MobileHomeView
        userName="민수"
        graph={SAMPLE_GRAPH}
        graphStatus="success"
        onRetryGraph={() => {}}
      />,
    );

    const account = screen.getByTestId('mobile-account-icon');
    expect(account.getAttribute('href')).toBe('/me');
    expect(screen.getByText('민수')).toBeTruthy();

    const list = await screen.findByRole('list', { name: '전체 가게 목록' });
    expect(list.className).toContain('divide-y');
    expect(within(list).getByRole('link', { name: '성수 골목국수' }).getAttribute('href')).toBe('/places/p1');
    expect(within(list).getByRole('link', { name: '연남 모퉁이커피' })).toBeTruthy();
    // 친구가 단순 공유한 맛집(myTagged=false, myPlanned=false)은 MY에 노출하지 않는다
    expect(within(list).queryByRole('link', { name: '을지로 연탄돼지' })).toBeNull();

    expect(await screen.findByRole('tab', { name: '찐맛집' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: '빈모음' })).toBeTruthy();
  });

  test('컬렉션 폴더 탭 전환 시 해당 컬렉션 가게 및 빈 상태 안내 표시', async () => {
    render(
      <MobileHomeView
        userName="민수"
        graph={SAMPLE_GRAPH}
        graphStatus="success"
        onRetryGraph={() => {}}
      />,
    );

    fireEvent.click(await screen.findByRole('tab', { name: '찐맛집' }));
    const colList = await screen.findByRole('list', { name: '찐맛집 가게 목록' });
    expect(within(colList).getByRole('link', { name: '성수 골목국수' })).toBeTruthy();

    fireEvent.click(screen.getByRole('tab', { name: '빈모음' }));
    expect(await screen.findByRole('link', { name: '장소 넣기' })).toBeTruthy();
    expect(screen.getByRole('link', { name: '장소 넣기' }).getAttribute('href')).toBe('/records/collections/cl_2');
  });

  test('우측 상단 보기 전환 버튼으로 리스트형↔카드형을 전환한다', async () => {
    window.localStorage.clear();
    render(
      <MobileHomeView
        userName="민수"
        graph={SAMPLE_GRAPH}
        graphStatus="success"
        onRetryGraph={() => {}}
      />,
    );

    const list = await screen.findByRole('list', { name: '전체 가게 목록' });
    expect(list.className).toContain('divide-y');

    const cardBtn = screen.getByRole('button', { name: '카드 보기' });
    fireEvent.click(cardBtn);
    expect(cardBtn.getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('list', { name: '전체 가게 목록' }).className).toContain('grid-cols-2');
    // 가장 최근 사용자의 한 줄 메모와 캐스캐이드 아바타(2명)가 보인다
    const memoBtn = screen.getByRole('button', { name: '성수 골목국수 한줄 메모 모두 보기' });
    expect(within(memoBtn).getByText('웨이팅 있지만 꼭 가야 함')).toBeTruthy();
    expect(memoBtn.querySelector('.-space-x-1\\.5')?.children.length).toBe(2);
    // 한 줄 메모를 선택하면 모든 사용자의 한 줄 메모 리스트가 열린다
    fireEvent.click(memoBtn);
    const memoSheet = await screen.findByTestId('place-memos-sheet');
    expect(within(memoSheet).getByText('지은')).toBeTruthy();
    expect(within(memoSheet).getByText('웨이팅 있지만 꼭 가야 함')).toBeTruthy();
    expect(within(memoSheet).getByText('민수')).toBeTruthy();
    expect(within(memoSheet).getByText('동치미 국물이 끝내줘요')).toBeTruthy();
    expect(window.localStorage.getItem('dg_my_view_mode')).toBe('grid');
  });

  test('+ 버튼으로 새 카테고리 추가 후 즉시 해당 탭으로 전환', async () => {
    render(
      <MobileHomeView
        userName="민수"
        graph={SAMPLE_GRAPH}
        graphStatus="success"
        onRetryGraph={() => {}}
      />,
    );

    await screen.findByRole('tab', { name: '찐맛집' });
    fireEvent.click(screen.getByRole('button', { name: '카테고리 추가' }));

    const dialog = await screen.findByTestId('new-collection');
    const input = within(dialog).getByLabelText('이름');
    fireEvent.change(input, { target: { value: '데이트' } });
    fireEvent.click(within(dialog).getByRole('button', { name: '만들기' }));

    const newTab = await screen.findByRole('tab', { name: '데이트' });
    expect(newTab.getAttribute('aria-selected')).toBe('true');
    expect(await screen.findByRole('link', { name: '장소 넣기' })).toBeTruthy();
  });

  test('initialCollections가 주어지면 마운트 시 /api/collections 중복 fetch를 건너뛴다', () => {
    render(
      <MobileHomeView
        userName="민수"
        initialCollections={{ items: [{ collectionId: 'cl_ssr', name: 'SSR모음', placeCount: 0 }] }}
        graph={SAMPLE_GRAPH}
        graphStatus="success"
        onRetryGraph={() => {}}
      />,
    );

    expect(screen.getByRole('tab', { name: 'SSR모음' })).toBeTruthy();
    expect(screen.getByRole('list', { name: '전체 가게 목록' })).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
