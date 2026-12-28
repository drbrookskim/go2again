// GET /api/friends/{userId}/places (REQ-14 AC-1~AC-4, REQ-06 AC-6) — 맞팔 아니면 403 NOT_FRIEND
import { ok, withAuth } from '@/lib/api';
import { getFriendMap } from '@/server/services/friend-map';
import type { FriendMapResult } from '@/types/api';

export const GET = withAuth<{ userId: string }>(async ({ userId, params }) =>
  ok<FriendMapResult>(await getFriendMap(userId, params.userId)),
);
