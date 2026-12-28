// POST /api/friend-requests/{requestId}/accept (REQ-03 AC-2·AC-5·AC-7) — 수락 순간 friend_connected 1회
import { ok, withAuth } from '@/lib/api';
import { acceptFriendRequest } from '@/server/services/friends';
import type { FriendAcceptResult } from '@/types/api';

export const POST = withAuth<{ requestId: string }>(async ({ userId, params, meta }) =>
  ok<FriendAcceptResult>(
    await acceptFriendRequest(userId, params.requestId, { anonId: meta.anonId, sessionId: meta.sessionId }),
  ),
);
