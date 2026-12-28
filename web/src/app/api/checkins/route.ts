// POST /api/checkins (REQ-01, REQ-02, REQ-07 AC-2, REQ-10 AC-2·AC-3·AC-4, EX-02·03·04·09·11)
import { ok, readJson, withAuth } from '@/lib/api';
import { recordCheckin } from '@/server/services/checkin';
import type { CheckinResult } from '@/types/api';

export const POST = withAuth(async ({ req, userId, meta }) => {
  const body = await readJson(req);
  const result = await recordCheckin(body, {
    userId,
    deviceId: meta.deviceId,
    anonId: meta.anonId,
    sessionId: meta.sessionId,
  });
  return ok<CheckinResult>(result);
});
