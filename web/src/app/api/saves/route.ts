// POST /api/saves (REQ-07 AC-1, K-02, K-06) — place_saved의 session_id는 X-Dasigam-Session 헤더
import { ok, readJson, withAuth } from '@/lib/api';
import { savePlace } from '@/server/services/saves';
import type { SaveResult } from '@/types/api';

export const POST = withAuth(async ({ req, userId, meta }) =>
  ok<SaveResult>(await savePlace(userId, await readJson(req), { sessionId: meta.sessionId, anonId: meta.anonId })),
);
