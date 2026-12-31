// PATCH /api/places/{placeId}/visibility — 장소별 내 공유 범위(private | friends | link) 설정
import { ApiFailure, ok, readJson, withAuth } from '@/lib/api';
import { isOneOf, VISIBILITY } from '@/domain/constants';
import { prisma } from '@/server/db';
import type { PlaceVisibilityResult } from '@/types/api';

export const PATCH = withAuth<{ placeId: string }>(async ({ req, userId, params }) => {
  const { placeId } = await params;
  const body = (await readJson(req)) as { visibility?: unknown } | null;
  const visibility = body?.visibility;
  if (!isOneOf(VISIBILITY, visibility)) {
    throw new ApiFailure(400, 'VALIDATION_ERROR', 'invalid visibility');
  }

  const place = await prisma.place.findUnique({ where: { id: placeId }, select: { id: true } });
  if (!place) throw new ApiFailure(404, 'PLACE_NOT_FOUND', 'place not found');

  await prisma.placeStat.upsert({
    where: { userId_placeId: { userId, placeId } },
    create: { userId, placeId, visitCount: 0, visibility },
    update: { visibility },
  });

  return ok<PlaceVisibilityResult>({ placeId, visibility });
});
