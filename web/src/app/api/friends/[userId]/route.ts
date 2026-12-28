// DELETE /api/friends/{userId} — 맞팔 친구 관계 해제
import { ok, withAuth } from '@/lib/api';
import { removeFriend } from '@/server/services/friends';
import type { FriendRemoveResult } from '@/types/api';

export const DELETE = withAuth<{ userId: string }>(async ({ userId, params }) =>
  ok<FriendRemoveResult>(await removeFriend(userId, params.userId)),
);
