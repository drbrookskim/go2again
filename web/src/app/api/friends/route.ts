// GET /api/friends (REQ-03 AC-2·AC-4) — 친구 이름과 받은 요청만. 수치 필드 없음
import { ok, withAuth } from '@/lib/api';
import { listFriends } from '@/server/services/friends';
import type { FriendsResult } from '@/types/api';

export const GET = withAuth(async ({ userId }) => ok<FriendsResult>(await listFriends(userId)));
