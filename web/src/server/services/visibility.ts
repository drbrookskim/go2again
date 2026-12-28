// REQ-06 AC-2·AC-3 공개 범위: 나만 보기(private)·친구 공개(friends, 기본 D-01)·링크 공개(link).
// link에서 다른 값으로 바꾸면 이미 보낸 링크는 바로 닫힌다(EX-10, 공개 지도는 요청마다 visibility를 본다).
import { ApiFailure } from '@/lib/api-error';
import { VISIBILITY, isOneOf } from '@/domain/constants';
import { prisma } from '@/server/db';
import type { MeResult, Visibility } from '@/types/api';

export async function getMe(userId: string, db = prisma): Promise<MeResult> {
  const u = await db.user.findUnique({ where: { id: userId }, select: { id: true, name: true, handle: true, visibility: true } });
  if (!u) throw new ApiFailure(401, 'UNAUTHENTICATED', 'user not found');
  return { userId: u.id, name: u.name, handle: u.handle, visibility: u.visibility as Visibility };
}

export async function setVisibility(userId: string, body: unknown, db = prisma): Promise<MeResult> {
  const v = (body as { visibility?: unknown } | null)?.visibility;
  if (!isOneOf(VISIBILITY, v)) throw new ApiFailure(400, 'INVALID_VISIBILITY', 'visibility must be private|friends|link');
  await db.user.update({ where: { id: userId }, data: { visibility: v } });
  return getMe(userId, db);
}
