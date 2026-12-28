// REQ-03 AC-1·AC-5 초대 링크: 사용자당 고정 코드 1개. 링크를 보낸 것이 초대자의 수락이고(C-01),
// 피초대자가 1탭(accept)하면 그 즉시 맞팔이 성립하며 friend_connected(channel=invite_link)를 1회 기록한다.
// 이미 가입한 회원이 열어도 같은 1탭 맞팔이다(Q-11).
import { ApiFailure } from '@/lib/api-error';
import { prisma } from '@/server/db';
import { randomCode } from '@/server/handles';
import { connectFriends } from './friends';
import type { InviteAcceptResult, InvitePreview, MyInviteResult } from '@/types/api';

export function appBaseUrl(): string {
  return (process.env.APP_BASE_URL || 'http://localhost:3000').replace(/\/+$/, '');
}

export function inviteUrl(code: string): string {
  const q = new URLSearchParams({ utm_source: 'invite', utm_medium: 'link', utm_campaign: code });
  return `${appBaseUrl()}/invite/${encodeURIComponent(code)}?${q.toString()}`;
}

export async function getOrCreateMyInvite(userId: string, db = prisma): Promise<MyInviteResult> {
  const existing = await db.invite.findUnique({ where: { inviterId: userId } });
  if (existing) return { code: existing.code, url: inviteUrl(existing.code) };
  for (let i = 0; i < 10; i++) {
    const code = randomCode('iv_', 6);
    try {
      const created = await db.invite.create({ data: { code, inviterId: userId } });
      return { code: created.code, url: inviteUrl(created.code) };
    } catch {
      // 코드 충돌이거나 동시에 만들어진 경우: 다시 읽고 없으면 새 코드로 재시도
      const again = await db.invite.findUnique({ where: { inviterId: userId } });
      if (again) return { code: again.code, url: inviteUrl(again.code) };
    }
  }
  throw new Error('invite code generation failed');
}

export async function getInvitePreview(code: string, db = prisma): Promise<InvitePreview> {
  const invite = await db.invite.findUnique({ where: { code }, include: { inviter: { select: { id: true, name: true } } } });
  if (!invite) throw new ApiFailure(404, 'INVITE_NOT_FOUND', 'invite not found');
  return { inviter: { userId: invite.inviter.id, name: invite.inviter.name } };
}

export async function acceptInvite(
  userId: string,
  code: string,
  trackCtx: { anonId?: string | null; sessionId?: string | null } = {},
  db = prisma,
): Promise<InviteAcceptResult> {
  return db.$transaction(async (tx) => {
    const invite = await tx.invite.findUnique({ where: { code }, include: { inviter: { select: { id: true, name: true } } } });
    if (!invite) throw new ApiFailure(404, 'INVITE_NOT_FOUND', 'invite not found');
    if (invite.inviterId === userId) throw new ApiFailure(400, 'CANNOT_ACCEPT_OWN_INVITE', 'own invite');
    const connected = await connectFriends(tx, userId, invite.inviterId, 'invite_link', trackCtx);
    return { friend: { userId: invite.inviter.id, name: invite.inviter.name }, alreadyFriends: !connected };
  });
}
