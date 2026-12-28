// GET /api/me (REQ-06 AC-2·AC-3)
import { ok, withAuth } from '@/lib/api';
import { getMe } from '@/server/services/visibility';
import type { MeResult } from '@/types/api';

export const GET = withAuth(async ({ userId }) => ok<MeResult>(await getMe(userId)));
