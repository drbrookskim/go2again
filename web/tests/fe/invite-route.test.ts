// QA M2-FE-2: /invite/[code] 서버 페이지가 없는 코드에서 500 없이 알림과 함께 이동한다
import { beforeEach, describe, expect, test, vi } from 'vitest';

let userId: string | null = null;
let exists = true;
vi.mock('@/server/auth-session', () => ({ getSessionUserId: async () => userId }));
vi.mock('@/server/services/invites', () => ({
  getInvitePreview: async () => {
    if (!exists) throw new Error('INVITE_NOT_FOUND');
    return { inviter: { userId: 'usr_minsu', name: '민수' } };
  },
}));
vi.mock('next/navigation', () => ({
  redirect: (url: string) => {
    throw Object.assign(new Error('NEXT_REDIRECT'), { url });
  },
}));
const { default: InvitePage } = await import('@/app/invite/[code]/page');

async function landing(code: string): Promise<string> {
  try {
    await InvitePage({ params: Promise.resolve({ code }) });
  } catch (e) {
    return (e as { url: string }).url;
  }
  throw new Error('no redirect');
}

beforeEach(() => {
  userId = null;
  exists = true;
});

describe('/invite/[code]', () => {
  test('REQ-03 AC-1: 비회원은 /welcome, 회원은 /onboarding?invite=', async () => {
    expect(await landing('iv_k3m9')).toBe('/welcome');
    userId = 'usr_me';
    expect(await landing('iv_k3m9')).toBe('/onboarding?invite=iv_k3m9');
  });

  test('리더 결정: 없는 초대 코드는 "초대 링크를 찾을 수 없어요" 알림과 함께 /welcome 또는 홈', async () => {
    exists = false;
    expect(await landing('nope_x')).toBe('/welcome?notice=invite_not_found');
    userId = 'usr_me';
    expect(await landing('nope_x')).toBe('/?notice=invite_not_found');
  });

  test('QA M2-FE-2: 서버 페이지가 클라이언트 모듈을 가져오지 않는다', async () => {
    const { readFileSync } = await import('node:fs');
    const src = readFileSync('src/app/invite/[code]/page.tsx', 'utf-8');
    expect(src).not.toMatch(/components\/feedback\/NoticeToast/);
    expect(readFileSync('src/lib/notice.ts', 'utf-8')).not.toMatch(/^['"]use client['"]/m);
  });
});
