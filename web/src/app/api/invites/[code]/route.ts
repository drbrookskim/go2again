// GET /api/invites/{code} (REQ-03 AC-1) — 인증 불필요. 초대한 사람 이름만
import { ok, withApi } from '@/lib/api';
import { getInvitePreview } from '@/server/services/invites';
import type { InvitePreview } from '@/types/api';

export const GET = withApi<{ code: string }>(async ({ params }) => ok<InvitePreview>(await getInvitePreview(params.code)));
