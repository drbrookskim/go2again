// PATCH /api/me/profile — MY 프로필(이름 · 한줄 소개) 수정.
import { ok, readJson, withAuth } from '@/lib/api';
import { ApiFailure } from '@/lib/api-error';
import { prisma } from '@/server/db';

const MAX_NAME_LEN = 20;
const MAX_BIO_LEN = 100;

export const PATCH = withAuth(async ({ req, userId }) => {
  const body = (await readJson(req)) as { name?: unknown; bio?: unknown } | null;
  if (!body || typeof body !== 'object') {
    throw new ApiFailure(400, 'VALIDATION_ERROR', 'invalid body');
  }

  const data: { name?: string; bio?: string | null } = {};

  if (body.name !== undefined) {
    if (typeof body.name !== 'string') {
      throw new ApiFailure(400, 'VALIDATION_ERROR', 'name must be a string');
    }
    const trimmed = body.name.trim();
    if (trimmed.length === 0 || Array.from(trimmed).length > MAX_NAME_LEN) {
      throw new ApiFailure(400, 'VALIDATION_ERROR', `name must be 1..${MAX_NAME_LEN} chars`);
    }
    data.name = trimmed;
  }

  if (body.bio !== undefined) {
    if (body.bio !== null && typeof body.bio !== 'string') {
      throw new ApiFailure(400, 'VALIDATION_ERROR', 'bio must be a string or null');
    }
    const trimmed = (body.bio ?? '').trim();
    if (Array.from(trimmed).length > MAX_BIO_LEN) {
      throw new ApiFailure(400, 'VALIDATION_ERROR', `bio must be <= ${MAX_BIO_LEN} chars`);
    }
    data.bio = trimmed.length > 0 ? trimmed : null;
  }

  const updated = await prisma.user.update({
    where: { id: userId },
    data,
    select: { name: true, handle: true, bio: true },
  });

  return ok({
    name: updated.name,
    handle: updated.handle,
    bio: updated.bio ?? null,
  });
});
