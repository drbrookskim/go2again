// REQ-05 AC-2·AC-4·AC-5 공유 링크: 링크 공개일 때만 만든다. utm_source=share&utm_medium=link&utm_campaign={code}&ref={handle}.
// 공유 수단은 웹 링크 하나다. 파일 내보내기 경로는 없다(AC-5).
import { ApiFailure } from '@/lib/api-error';
import { openableByLink } from '@/domain/privacy';
import { prisma } from '@/server/db';
import { randomCode } from '@/server/handles';
import { appBaseUrl } from './invites';
import type { ShareLinkResult } from '@/types/api';

export function shareUrl(handle: string, code: string): string {
  const q = new URLSearchParams({ utm_source: 'share', utm_medium: 'link', utm_campaign: code, ref: handle });
  return `${appBaseUrl()}/m/${encodeURIComponent(handle)}?${q.toString()}`;
}

export async function createShareLink(userId: string, db = prisma): Promise<ShareLinkResult> {
  const u = await db.user.findUnique({ where: { id: userId }, select: { handle: true, visibility: true } });
  if (!u) throw new ApiFailure(401, 'UNAUTHENTICATED', 'user not found');
  if (!openableByLink(u.visibility)) throw new ApiFailure(403, 'VISIBILITY_NOT_LINK', 'visibility is not link');
  for (let i = 0; i < 10; i++) {
    const code = randomCode('sl_', 6);
    const exists = await db.shareLink.findUnique({ where: { code }, select: { id: true } });
    if (exists) continue;
    await db.shareLink.create({ data: { code, userId } });
    return { code, url: shareUrl(u.handle, code) };
  }
  throw new Error('share link code generation failed');
}
