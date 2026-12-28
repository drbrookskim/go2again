// @vitest-environment jsdom
// 리더 결정: 없는 초대 코드 → 토스트 "초대 링크를 찾을 수 없어요" 후 이동
import { afterEach, describe, expect, test, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';

const replace = vi.fn();
let search = 'notice=invite_not_found';
vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(search),
  usePathname: () => '/welcome',
  useRouter: () => ({ replace }),
}));
const { NoticeToast } = await import('@/components/feedback/NoticeToast');
const { noticeHref } = await import('@/lib/notice');
const { ToastProvider } = await import('@/components/feedback/ToastProvider');

afterEach(cleanup);

describe('NoticeToast', () => {
  test('REQ-03 AC-1: 없는 초대 코드 알림을 한 번 보이고 주소에서 지운다', async () => {
    render(<ToastProvider><NoticeToast /></ToastProvider>);
    expect(await screen.findByText('초대 링크를 찾을 수 없어요')).toBeTruthy();
    expect(replace).toHaveBeenCalledWith('/welcome', { scroll: false });
    expect(noticeHref('/', 'invite_not_found')).toBe('/?notice=invite_not_found');
  });

  test('모르는 코드는 무시한다', () => {
    search = 'notice=zzz';
    replace.mockClear();
    const { container } = render(<ToastProvider><NoticeToast /></ToastProvider>);
    expect(container.textContent).not.toContain('초대 링크');
    expect(replace).not.toHaveBeenCalled();
  });
});
