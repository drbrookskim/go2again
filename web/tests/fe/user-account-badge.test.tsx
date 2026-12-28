// @vitest-environment jsdom
import { afterEach, describe, expect, test, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';

vi.mock('next/link', () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

const { WelcomeScreen } = await import('@/components/welcome/WelcomeScreen');
const { UserAccountBadge } = await import('@/components/ui/UserAccountBadge');

afterEach(cleanup);

describe('UserAccountBadge / WelcomeScreen 헤더', () => {
  test('비로그인 상태에서는 우측 상단에 로그인 계정 아이콘이 보이지 않는다', () => {
    render(<WelcomeScreen isLoggedIn={false} />);
    expect(screen.queryByTestId('logged-in-user-badge')).toBeNull();
    expect(screen.getByRole('link', { name: '로그인' }).getAttribute('href')).toBe('/login');
    expect(screen.getByRole('link', { name: '로그인' }).getAttribute('title')).toBe('로그인');
  });

  test('로그인 상태에서는 우측 상단에 이름 첫 글자 아이콘(/me)이 보인다', () => {
    render(<WelcomeScreen isLoggedIn userName="지은" />);
    const badge = screen.getByTestId('logged-in-user-badge');
    expect(badge.getAttribute('href')).toBe('/me');
    expect(badge.getAttribute('aria-label')).toBe('지은 계정 · 설정으로 이동');
    expect(badge.getAttribute('title')).toBe('지은 계정 · 설정으로 이동');
    expect(badge.textContent).toContain('지');
    expect(screen.getByRole('link', { name: '지도 열기' }).getAttribute('href')).toBe('/home');
    expect(screen.getByRole('link', { name: '지도 열기' }).getAttribute('title')).toBe('지도 열기');
    expect(screen.getByRole('link', { name: '어떻게 쓰나요' }).getAttribute('title')).toBe('어떻게 쓰나요');
    expect(screen.getByRole('button', { name: '라이트 테마로 전환' }).getAttribute('title')).toBe('라이트 테마로 전환');
  });

  test('이름이 비어 있으면 기본 사용자 아이콘과 안내 라벨을 보여 준다', () => {
    render(<UserAccountBadge name="" />);
    const badge = screen.getByTestId('logged-in-user-badge');
    expect(badge.getAttribute('aria-label')).toBe('로그인됨 · 설정으로 이동');
    expect(badge.querySelector('svg')).toBeTruthy();
  });
});
