// POST /api/friend-requests (REQ-03 AC-2·AC-3·AC-7) — 요청만으로는 friend_connected를 기록하지 않는다
import { ok, readJson, withAuth } from '@/lib/api';
import { createFriendRequest } from '@/server/services/friends';
import type { FriendRequestResult } from '@/types/api';

export const POST = withAuth(async ({ req, userId }) =>
  ok<FriendRequestResult>(await createFriendRequest(userId, await readJson(req))),
);
