// GET /api/invites/me (REQ-03 AC-1) — 사용자당 고정 초대 코드(없으면 만든다)
import { ok, withAuth } from '@/lib/api';
import { getOrCreateMyInvite } from '@/server/services/invites';
import type { MyInviteResult } from '@/types/api';

export const GET = withAuth(async ({ userId }) => ok<MyInviteResult>(await getOrCreateMyInvite(userId)));
