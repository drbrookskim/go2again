// 세션 헬퍼. Route Handler·서버 컴포넌트가 쓴다(테스트는 이 모듈을 vi.mock으로 바꾼다).
import { cache } from 'react';
import { auth } from '@/auth';
import { prisma } from './db';
import type { Visibility } from '@/types/api';

/** 로그인한 사용자 id. 없으면 null */
export async function getSessionUserId(): Promise<string | null> {
  const session = await auth();
  return session?.user?.id ?? null;
}

export type SessionUser = {
  userId: string;
  name: string;
  handle: string;
  bio: string | null;
  visibility: Visibility;
  image: string | null;
  /** null이면 아직 POST /api/onboarding/complete 전 → (app) 레이아웃이 /onboarding으로 보낸다 */
  onboardedAt: Date | null;
};

/** 로그인한 사용자와 onboardedAt. 같은 RSC 렌더 내에서는 React cache()로 DB 조회를 1회만 수행한다. */
export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  const session = await auth();
  const userId = session?.user?.id ?? null;
  if (!userId) return null;
  const u = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, name: true, handle: true, bio: true, image: true, visibility: true, onboardedAt: true },
  });
  if (!u) return null;
  const sessionImage = typeof session?.user?.image === 'string' && session.user.image ? session.user.image : null;
  return {
    userId: u.id,
    name: u.name,
    handle: u.handle,
    bio: u.bio ?? null,
    visibility: u.visibility as Visibility,
    image: sessionImage ?? u.image ?? null,
    onboardedAt: u.onboardedAt,
  };
});
