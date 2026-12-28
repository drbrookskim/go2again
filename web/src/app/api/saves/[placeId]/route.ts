// DELETE /api/saves/{placeId} (REQ-07 AC-1) — 행 삭제가 아니라 removedAt 기록
import { ok, withAuth } from '@/lib/api';
import { unsavePlace } from '@/server/services/saves';
import type { SaveResult } from '@/types/api';

export const DELETE = withAuth<{ placeId: string }>(async ({ userId, params }) =>
  ok<SaveResult>(await unsavePlace(userId, params.placeId)),
);
