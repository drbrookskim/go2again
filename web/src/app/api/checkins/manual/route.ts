// POST /api/checkins/manual — 수동 입력 체크인(기존 placeId 또는 새 가게명·상권·분류 입력)
// 미인증(unverified, method='search')으로 기록되며 영수증·위치 인증 전까지는 내 맛집 횟수에 합산되지 않는다(D-15-a).
import { randomUUID } from 'node:crypto';
import { ApiFailure } from '@/lib/api-error';
import { ok, readJson, withAuth } from '@/lib/api';
import { AREAS, isOneOf } from '@/domain/constants';
import { prisma } from '@/server/db';
import { recordVisitTx } from '@/server/services/checkin';
import type { CheckinResult } from '@/types/api';

function normalizeCategory(raw: unknown): string {
  if (typeof raw !== 'string') return '기타';
  const cleaned = raw.replace(/[\r\n]+/g, ' ').trim();
  if (!cleaned) return '기타';
  return Array.from(cleaned).slice(0, 20).join('');
}

export const POST = withAuth(async ({ req, userId, meta }) => {
  const raw = await readJson(req);
  const body = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const clientCheckinId =
    typeof body.clientCheckinId === 'string' && body.clientCheckinId.trim()
      ? body.clientCheckinId.trim().slice(0, 80)
      : `manual-${randomUUID()}`;
  const tapCount = typeof body.tapCount === 'number' && Number.isFinite(body.tapCount) ? body.tapCount : null;
  const occurredAt = new Date();

  const result = await prisma.$transaction(async (tx) => {
    let place: { id: string; name: string; area: string } | null = null;

    if (typeof body.placeId === 'string' && body.placeId.trim()) {
      place = await tx.place.findUnique({
        where: { id: body.placeId.trim() },
        select: { id: true, name: true, area: true },
      });
      if (!place) throw new ApiFailure(404, 'PLACE_NOT_FOUND', 'place not found');
    } else {
      const name = typeof body.name === 'string' ? body.name.trim() : '';
      if (!name || name.length > 60) throw new ApiFailure(400, 'VALIDATION_ERROR', '가게 이름을 입력해 주세요 (1~60자)');
      const area = isOneOf(AREAS, body.area) ? body.area : 'outside';
      const category = normalizeCategory(body.category);

      const rawLat = typeof body.lat === 'number' && Number.isFinite(body.lat) && body.lat >= -90 && body.lat <= 90 ? body.lat : 0;
      const rawLng = typeof body.lng === 'number' && Number.isFinite(body.lng) && body.lng >= -180 && body.lng <= 180 ? body.lng : 0;
      const rawAddress = typeof body.address === 'string' && body.address.trim() ? body.address.trim().slice(0, 200) : null;
      const provider = body.provider === 'kakao' ? 'kakao' : null;
      const providerPlaceId =
        provider && typeof body.providerPlaceId === 'string' && body.providerPlaceId.trim()
          ? body.providerPlaceId.trim().slice(0, 64)
          : null;

      if (provider && providerPlaceId) {
        const byProvider = await tx.place.findUnique({
          where: { provider_providerPlaceId: { provider, providerPlaceId } },
          select: { id: true, name: true, area: true },
        });
        if (byProvider) {
          place = byProvider;
        }
      }

      if (!place) {
        const existing = await tx.place.findFirst({
          where: { name, area },
          select: { id: true, name: true, area: true, lat: true, lng: true, address: true },
        });
        if (existing) {
          const patch: { lat?: number; lng?: number; address?: string } = {};
          if (existing.lat === 0 && existing.lng === 0 && rawLat !== 0 && rawLng !== 0) {
            patch.lat = rawLat;
            patch.lng = rawLng;
          }
          if (!existing.address && rawAddress) {
            patch.address = rawAddress;
          }
          if (Object.keys(patch).length > 0) {
            await tx.place.update({
              where: { id: existing.id },
              data: patch,
            });
          }
          place = { id: existing.id, name: existing.name, area: existing.area };
        } else {
          place = await tx.place.create({
            data: {
              id: `pl_man_${randomUUID().slice(0, 12)}`,
              name,
              area,
              category,
              lat: rawLat,
              lng: rawLng,
              address: rawAddress,
              ...(provider && providerPlaceId ? { provider, providerPlaceId } : {}),
              pickable: true,
            },
            select: { id: true, name: true, area: true },
          });
        }
      }
    }

    return recordVisitTx(
      tx,
      {
        userId,
        place,
        method: 'search',
        occurredAt,
        deviceId: meta.deviceId ?? 'unknown',
        clientCheckinId,
        wasOffline: false,
        tapCount,
        receiptId: null,
        evidenceAt: null,
      },
      { anonId: meta.anonId, sessionId: meta.sessionId },
    );
  });

  return ok<CheckinResult>(result);
});
