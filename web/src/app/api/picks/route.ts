// POST /api/picks (REQ-08 AC-2·AC-4·AC-5) — 방문 0회로 담기. 체크인이 아니다
import { ok, readJson, withAuth } from '@/lib/api';
import { pickPlaces } from '@/server/services/picks';
import type { PickResult } from '@/types/api';

export const POST = withAuth(async ({ req, userId, meta }) =>
  ok<PickResult>(await pickPlaces(userId, await readJson(req), { anonId: meta.anonId, sessionId: meta.sessionId })),
);
