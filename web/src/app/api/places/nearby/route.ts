// POST /api/places/nearby (REQ-01 AC-5, REQ-06 AC-4·AC-5, EX-06)
// 좌표는 본문으로만 받고(TD-05) 처리 후 버린다. 응답·DB·로그·이벤트에 남기지 않는다(C-6).
import { ok, readJson, withAuth } from '@/lib/api';
import { findNearby } from '@/server/services/places';
import type { NearbyResult } from '@/types/api';

export const POST = withAuth(async ({ req, userId }) => {
  const body = (await readJson(req)) as { lat?: unknown; lng?: unknown } | null;
  const result = await findNearby(userId, body?.lat, body?.lng);
  return ok<NearbyResult>(result);
});
