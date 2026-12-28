// POST /api/share-links (REQ-05 AC-2·AC-4·AC-5) — 링크 공개일 때만. 파일 내보내기 경로 없음
import { ok, withAuth } from '@/lib/api';
import { createShareLink } from '@/server/services/share-links';
import type { ShareLinkResult } from '@/types/api';

export const POST = withAuth(async ({ userId }) => ok<ShareLinkResult>(await createShareLink(userId)));
