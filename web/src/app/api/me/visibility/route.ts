// PATCH /api/me/visibility (REQ-06 AC-2·AC-3·AC-6, REQ-05 AC-4, EX-10) — 3값만 허용
import { ok, readJson, withAuth } from '@/lib/api';
import { setVisibility } from '@/server/services/visibility';
import type { MeResult } from '@/types/api';

export const PATCH = withAuth(async ({ req, userId }) => ok<MeResult>(await setVisibility(userId, await readJson(req))));
