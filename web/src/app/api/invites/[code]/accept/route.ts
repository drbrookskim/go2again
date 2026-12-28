// POST /api/invites/{code}/accept (REQ-03 AC-1·AC-2·AC-5, C-01) — 피초대자 1탭 즉시 맞팔
import { ok, withAuth } from '@/lib/api';
import { acceptInvite } from '@/server/services/invites';
import type { InviteAcceptResult } from '@/types/api';

export const POST = withAuth<{ code: string }>(async ({ userId, params, meta }) =>
  ok<InviteAcceptResult>(await acceptInvite(userId, params.code, { anonId: meta.anonId, sessionId: meta.sessionId })),
);
