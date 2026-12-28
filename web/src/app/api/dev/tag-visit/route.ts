// POST /api/dev/tag-visit — 로컬/테스트 전용 실제 방문 태깅(개발·local·qa 환경에서만 활성).
// 운영 환경에서는 isDevLoginEnabled()가 false이므로 404를 돌려준다.
// 연속 태깅으로 1회(나만의 맛집) → 2회(내 맛집) 승격을 바로 테스트할 수 있도록
// 최근 4시간 내 인증 방문이 있으면 이번 테스트 방문 시각만 5시간 전으로 비껴 놓는다.
import { randomUUID } from 'node:crypto';
import { ApiFailure } from '@/lib/api-error';
import { ok, readJson, withAuth } from '@/lib/api';
import { HOLD_SAME_USER_WINDOW_MS } from '@/domain/constants';
import { isDevLoginEnabled } from '@/server/dev-login';
import { prisma } from '@/server/db';
import { recordVisitTx } from '@/server/services/checkin';
import type { CheckinResult } from '@/types/api';

const TEST_GAP_MS = HOLD_SAME_USER_WINDOW_MS + 60 * 60 * 1000;

export const POST = withAuth(async ({ req, userId, meta }) => {
  if (!isDevLoginEnabled()) {
    throw new ApiFailure(404, 'NOT_FOUND', 'not found');
  }

  const raw = await readJson(req);
  const placeId =
    raw && typeof raw === 'object' && typeof (raw as { placeId?: unknown }).placeId === 'string'
      ? (raw as { placeId: string }).placeId.trim()
      : '';
  if (!placeId) {
    throw new ApiFailure(400, 'PLACE_REQUIRED', 'placeId is required');
  }

  const now = new Date();
  const result = await prisma.$transaction(async (tx) => {
    const place = await tx.place.findUnique({
      where: { id: placeId },
      select: { id: true, name: true, area: true },
    });
    if (!place) throw new ApiFailure(404, 'PLACE_NOT_FOUND', 'place not found');

    // 기존 인증 방문과 4시간 이상 간격이 나도록 테스트 시각 조정(미래 시각 방지)
    const recent = await tx.visit.findMany({
      where: { userId, placeId: place.id, status: { in: ['counted', 'held'] } },
      select: { occurredAt: true },
      orderBy: { occurredAt: 'asc' },
    });
    let occurredAt = now;
    if (recent.some((v) => Math.abs(occurredAt.getTime() - v.occurredAt.getTime()) <= HOLD_SAME_USER_WINDOW_MS)) {
      const earliest = recent[0].occurredAt.getTime();
      occurredAt = new Date(Math.min(earliest, now.getTime()) - TEST_GAP_MS);
    }

    return recordVisitTx(
      tx,
      {
        userId,
        place,
        method: 'location',
        occurredAt,
        deviceId: meta.deviceId ?? `dev_tag_${userId}`,
        clientCheckinId: `devtag_${randomUUID().slice(0, 16)}`,
        wasOffline: false,
        tapCount: 1,
        receiptId: null,
        evidenceAt: occurredAt,
      },
      { anonId: meta.anonId, sessionId: meta.sessionId },
    );
  });

  return ok<CheckinResult>(result);
});
