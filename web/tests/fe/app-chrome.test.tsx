// @vitest-environment jsdom
// WF 0-1 하단 탭, WF 0-2 공통 CTA(REQ-01), 리더 기본값 1·5
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, configure } from '@testing-library/react';

// 전체 테스트를 동시에 돌릴 때 느려져도 흔들리지 않게 비동기 대기 시간을 늘린다
configure({ asyncUtilTimeout: 4000 });
import { activeTabFor, ctaEntryPointFor, showTabsFor } from '@/lib/app-chrome';

let pathname = '/';
vi.mock('next/navigation', () => ({ usePathname: () => pathname }));

const trackSpy = vi.fn();
const startSpy = vi.fn();
vi.mock('@/lib/track-client', () => ({
  trackClient: (...args: unknown[]) => trackSpy(...args),
  startSession: (...args: unknown[]) => startSpy(...args),
  activeSessionId: () => 's_test',
}));

const { AppShell: RawShell } = await import('@/components/layout/AppShell');
const { ToastProvider } = await import('@/components/feedback/ToastProvider');
// 토스트는 루트 레이아웃에 있으므로 테스트에서도 감싼다
const AppShell = ({ children }: { children: React.ReactNode }) => (
  <ToastProvider>
    <RawShell>{children}</RawShell>
  </ToastProvider>
);
const { ErrorState } = await import('@/components/states/ErrorState');

beforeEach(() => {
  trackSpy.mockClear();
  startSpy.mockClear();
});
afterEach(cleanup);

describe('경로 규칙', () => {
  test('REQ-01: CTA entry_point는 기록(/records) 메뉴에서만', () => {
    expect(ctaEntryPointFor('/records')).toBe('record');
    expect(ctaEntryPointFor('/records/collections/cl_01')).toBe('record');
    expect(ctaEntryPointFor('/')).toBeNull();
    expect(ctaEntryPointFor('/home')).toBeNull();
    expect(ctaEntryPointFor('/friends')).toBeNull();
    expect(ctaEntryPointFor('/places/pl_sn_01')).toBeNull();
    expect(ctaEntryPointFor('/friends/usr_minsu')).toBeNull();
    expect(ctaEntryPointFor('/me')).toBeNull();
    expect(ctaEntryPointFor('/me/visibility')).toBeNull();
    expect(ctaEntryPointFor('/pick')).toBeNull();
    expect(ctaEntryPointFor('/onboarding')).toBeNull();
  });

  test('WF 0-1: 하단 탭은 /onboarding에서만 숨긴다', () => {
    expect(showTabsFor('/onboarding')).toBe(false);
    for (const p of ['/', '/records', '/friends/usr_minsu', '/places/pl_sn_01', '/me', '/pick']) {
      expect(showTabsFor(p)).toBe(true);
    }
    expect(activeTabFor('/friends/usr_minsu')).toBe('friends');
    expect(activeTabFor('/places/pl_sn_01')).toBeNull();
  });
});

describe('AppShell', () => {
  test('WF 0-1: 하단 탭(홈·MY·북마크·친구·설정), 현재 탭 aria-current', () => {
    pathname = '/records';
    render(<AppShell>본문</AppShell>);
    const links = screen.getByRole('navigation').querySelectorAll('a');
    expect([...links].map((a) => a.textContent)).toEqual(['홈', 'MY', '북마크', '친구', '설정']);
    expect(screen.getByRole('link', { name: '홈으로 이동' }).getAttribute('href')).toBe('/');
    // 모바일·태블릿에서도 탭 라벨이 sr-only로 숨겨지지 않아야 한다
    for (const a of links) {
      expect(a.querySelector('span')?.className ?? '').not.toContain('sr-only');
    }
    expect(screen.getByRole('link', { name: '북마크' }).getAttribute('aria-current')).toBe('page');
    expect(startSpy).toHaveBeenCalledWith('app');
  });

  test('REQ-01: CTA를 누르면 checkin_started(entry_point)를 1회 보낸다', () => {
    pathname = '/records';
    render(<AppShell>본문</AppShell>);
    const cta = screen.getByRole('button', { name: '다녀왔어요' });
    fireEvent.click(cta);
    fireEvent.click(cta);
    expect(trackSpy).toHaveBeenCalledTimes(1);
    expect(trackSpy).toHaveBeenCalledWith('checkin_started', { entry_point: 'record' });
  });

  test('WF 0-2: MY 탭에는 CTA가 없고 /onboarding에는 탭도 없다', () => {
    pathname = '/me';
    const { unmount } = render(<AppShell>본문</AppShell>);
    expect(screen.queryByRole('button', { name: '다녀왔어요' })).toBeNull();
    unmount();
    pathname = '/onboarding';
    render(<AppShell>본문</AppShell>);
    expect(screen.queryByRole('navigation')).toBeNull();
  });
});

describe('화면 이동(QA m-5)', () => {
  test('REQ-01: 시트를 연 채 화면을 옮기면 닫히고, 돌아와 CTA를 누르면 checkin_started가 다시 나간다', async () => {
    pathname = '/records';
    const { rerender } = render(<AppShell>본문</AppShell>);
    fireEvent.click(screen.getByRole('button', { name: '다녀왔어요' }));
    expect(await screen.findByTestId('checkin-sheet')).toBeTruthy();
    pathname = '/me';
    rerender(<AppShell>본문</AppShell>);
    expect(screen.queryByTestId('checkin-sheet')).toBeNull();
    pathname = '/records';
    rerender(<AppShell>본문</AppShell>);
    fireEvent.click(screen.getByRole('button', { name: '다녀왔어요' }));
    expect(trackSpy.mock.calls.filter((c) => c[0] === 'checkin_started')).toHaveLength(2);
  });
});

describe('공통 상태', () => {
  test('WF 0-4: 네트워크·서버 오류 문구와 다시 시도', () => {
    const retry = vi.fn();
    const { unmount } = render(<ErrorState kind="network" onRetry={retry} />);
    expect(screen.getByText('연결이 불안정해요')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '다시 시도' }));
    expect(retry).toHaveBeenCalledTimes(1);
    unmount();
    render(<ErrorState kind="server" onRetry={retry} />);
    expect(screen.getByText('잠시 후 다시 시도해 주세요')).toBeTruthy();
  });
});
