// REQ-07 AC-1 저장·해제(K-02, K-06). 저장되지 않은 상태에서 저장될 때만 place_saved를 기록한다.
// 해제는 행을 지우지 않고 removedAt을 기록한다. 다시 저장하면 savedAt을 새로 찍는다.
import { ApiFailure } from '@/lib/api-error';
import { track } from '@/lib/track';
import { SAVE_SOURCES, isOneOf } from '@/domain/constants';
import { prisma } from '@/server/db';
import type { SaveResult, SaveSource } from '@/types/api';

type Ctx = { sessionId?: string | null; anonId?: string | null; now?: Date };

export async function savePlace(userId: string, body: unknown, ctx: Ctx = {}, db = prisma): Promise<SaveResult> {
  const b = (typeof body === 'object' && body !== null ? body : {}) as {
    placeId?: unknown;
    source?: unknown;
    visited?: unknown;
  };
  if (typeof b.placeId !== 'string' || !b.placeId || !isOneOf(SAVE_SOURCES, b.source)) {
    throw new ApiFailure(400, 'VALIDATION_ERROR', 'placeId and source(friend_list|place_detail) are required');
  }
  const placeId = b.placeId;
  const source = b.source as SaveSource;
  const markVisited = b.visited === true;
  const now = ctx.now ?? new Date();

  return db.$transaction(async (tx) => {
    const place = await tx.place.findUnique({ where: { id: placeId }, select: { id: true } });
    if (!place) throw new ApiFailure(404, 'PLACE_NOT_FOUND', 'place not found');

    if (markVisited) {
      const stat = await tx.placeStat.findUnique({ where: { userId_placeId: { userId, placeId } } });
      if (!stat) {
        await tx.placeStat.create({
          data: { userId, placeId, visitCount: 1, lastVisitedAt: now },
        });
      } else if (stat.visitCount < 1) {
        await tx.placeStat.update({
          where: { id: stat.id },
          data: { visitCount: 1, lastVisitedAt: now },
        });
      }
    }

    const existing = await tx.save.findUnique({ where: { userId_placeId: { userId, placeId } } });
    if (existing && existing.removedAt === null) return { placeId, saved: true };

    if (existing) {
      await tx.save.update({ where: { id: existing.id }, data: { source, savedAt: now, removedAt: null } });
    } else {
      await tx.save.create({ data: { userId, placeId, source, savedAt: now } });
    }
    await track(
      'place_saved',
      { user_id: userId, place_id: placeId, source, session_id: ctx.sessionId ?? null, saved_at: now.toISOString() },
      { userId, anonId: ctx.anonId, sessionId: ctx.sessionId },
      tx,
    );
    return { placeId, saved: true };
  });
}

export async function unsavePlace(userId: string, placeId: string, ctx: Ctx = {}, db = prisma): Promise<SaveResult> {
  const place = await db.place.findUnique({ where: { id: placeId }, select: { id: true } });
  if (!place) throw new ApiFailure(404, 'PLACE_NOT_FOUND', 'place not found');
  await db.save.updateMany({ where: { userId, placeId, removedAt: null }, data: { removedAt: ctx.now ?? new Date() } });
  return { placeId, saved: false };
}
