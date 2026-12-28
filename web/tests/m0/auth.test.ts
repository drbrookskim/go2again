// M0 인증(api_contract G절) · REQ-06 AC-2 기본값
import { beforeAll, describe, expect, test } from 'vitest';
import { prisma, seedDb } from '../helpers/db';
import { authorizeDevLogin } from '@/server/dev-login';
import { authConfig } from '@/auth.config';
import { isAppPath } from '@/lib/app-paths';

describe('M0 dev 로그인', () => {
  beforeAll(async () => {
    await seedDb();
  });

  test('M0: dev 로그인으로 seed 사용자 me 세션을 얻는다', async () => {
    const user = await authorizeDevLogin({ userId: 'usr_me' });
    expect(user).toEqual({ id: 'usr_me', name: '나' });

    // JWT·세션 콜백이 user.id를 세션에 싣는다
    const token = await authConfig.callbacks.jwt({ token: {}, user: user! } as never);
    const session = await authConfig.callbacks.session({
      session: { user: { name: '나' }, expires: '2099-01-01T00:00:00.000Z' },
      token,
    } as never);
    expect((session as { user: { id: string } }).user.id).toBe('usr_me');
  });

  test('M0: 없는 사용자 id나 빈 자격은 로그인 실패', async () => {
    expect(await authorizeDevLogin({ userId: 'usr_nobody' })).toBeNull();
    expect(await authorizeDevLogin({})).toBeNull();
  });

  test('REQ-06 AC-2: 신규 사용자 visibility 기본값은 friends', async () => {
    const created = await authorizeDevLogin({ newUserName: '새 사용자' });
    expect(created).not.toBeNull();
    const row = await prisma.user.findUniqueOrThrow({ where: { id: created!.id } });
    expect(row.visibility).toBe('friends');
    expect(row.handle).toMatch(/^h_[a-z2-9]{5,}$/);
    expect(row.onboardedAt).toBeNull();
  });

  test('M0: (app) 경로만 인증 가드 대상이다', () => {
    for (const p of ['/records', '/friends/usr_minsu', '/places/pl_sn_01', '/me/visibility', '/pick', '/onboarding']) {
      expect(isAppPath(p)).toBe(true);
    }
    for (const p of ['/', '/welcome', '/login', '/m/h_x82kq', '/invite/iv_k3m9', '/api/events']) {
      expect(isAppPath(p)).toBe(false);
    }
  });
});
