// @vitest-environment jsdom
import { afterEach, describe, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

vi.mock('next/link', () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

const { HowItWorksInteractive } = await import('@/components/welcome/HowItWorksInteractive');

afterEach(cleanup);

describe('HowItWorksInteractive', () => {
  test('사용자가 맛집·지인 이름을 입력하고 맞태깅하면 공동 맛집으로 승격된다', () => {
    render(<HowItWorksInteractive ctaHref="/login" />);

    // Step 01: 맛집 이름 직접 입력 + 동네 선택
    const placeInput = screen.getByLabelText('맛집 이름');
    fireEvent.change(placeInput, { target: { value: '우리집 감자탕' } });
    fireEvent.click(screen.getByRole('button', { name: '수원 인계' }));
    fireEvent.click(screen.getByRole('button', { name: '맛있음 태깅하고 지인에게 공유하기 →' }));

    // Step 02: 지인 직접 추가 + 공유
    const friendInput = screen.getByLabelText('내 지인 이름 직접 추가');
    fireEvent.change(friendInput, { target: { value: '현우' } });
    fireEvent.click(screen.getByRole('button', { name: '+ 추가' }));
    expect(screen.getByRole('button', { name: /현우/ })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /선택한 4명에게 공유하기/ }));

    // Step 03: 친구 1명 맞태깅 → 공동 맛집, 2명 → 공동 허브
    fireEvent.click(screen.getByRole('button', { name: /현우/ }));
    expect(screen.getAllByText(/공동 맛집/).length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('button', { name: /민수/ }));
    expect(screen.getAllByText(/공동 허브/).length).toBeGreaterThan(0);

    // Step 04: 결과 요약과 외부 지도 바로가기 링크 확인
    fireEvent.click(screen.getByRole('button', { name: '승격 결과 보기 →' }));
    expect(screen.getByRole('heading', { name: '우리집 감자탕' })).toBeTruthy();
    const naverLink = screen.getByRole('link', { name: /네이버 지도/ });
    expect(naverLink.getAttribute('href')).toContain('map.naver.com');
    expect(screen.getAllByRole('link', { name: '내 단골 기록 시작하기 →' })).toHaveLength(1);
  });

  test('초기화 버튼은 데모 상태를 1단계로 되돌린다', () => {
    render(<HowItWorksInteractive ctaHref="/login" />);
    fireEvent.click(screen.getByRole('button', { name: '맛있음 태깅하고 지인에게 공유하기 →' }));
    expect(screen.getByLabelText('내 지인 이름 직접 추가')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: '초기화' }));
    expect(screen.getByLabelText('맛집 이름')).toBeTruthy();
  });
});
