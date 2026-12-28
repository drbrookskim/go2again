// POST /api/onboarding/complete (REQ-03 AC-1·AC-7, REQ-05 AC-3, K-03, K-05, TD-10)
// 가입 직후 1회 signup_completed를 기록한다(User.onboardedAt 기준). 다시 불러도 안전하다.
// 가입 경로는 미들웨어가 남긴 dg_ref 쿠키로 정한다: 초대 링크 → 초대자 맞팔 제안, 공유 링크 → 링크 주인에게 요청 제안.
import { ApiFailure } from '@/lib/api-error';
import { track } from '@/lib/track';
import { parseRefCookie } from '@/lib/ref-cookie';
import { prisma } from '@/server/db';
import { areFriends } from './friends';
import type { OnboardingResult, OnboardingSuggestion, SignupRef } from '@/types/api';

export type OnboardingContext = {
  userId: string;
  refCookie: string | null;
  anonId: string | null;
  sessionId?: string | null;
  now?: Date;
};

export async function completeOnboarding(ctx: OnboardingContext, db = prisma): Promise<OnboardingResult> {
  const now = ctx.now ?? new Date();
  const cookie = parseRefCookie(ctx.refCookie);

  return db.$transaction(async (tx) => {
    const user = await tx.user.findUnique({ where: { id: ctx.userId }, select: { id: true, signupRef: true } });
    if (!user) throw new ApiFailure(401, 'UNAUTHENTICATED', 'user not found');

    // 제안 대상 찾기. 나 자신·이미 친구·없는 대상이면 제안하지 않는다
    let suggestion: OnboardingSuggestion | null = null;
    if (cookie?.ref === 'invite') {
      const invite = await tx.invite.findUnique({
        where: { code: cookie.code },
        include: { inviter: { select: { id: true, name: true } } },
      });
      if (invite && invite.inviterId !== user.id && !(await areFriends(tx, user.id, invite.inviterId))) {
        suggestion = { type: 'invite', inviteCode: invite.code, user: { userId: invite.inviter.id, name: invite.inviter.name } };
      }
    } else if (cookie?.ref === 'share') {
      const owner = await tx.user.findUnique({ where: { handle: cookie.handle }, select: { id: true, name: true } });
      if (owner && owner.id !== user.id && !(await areFriends(tx, user.id, owner.id))) {
        suggestion = { type: 'share_request', user: { userId: owner.id, name: owner.name } };
      }
    }

    const derivedRef: SignupRef = cookie?.ref ?? 'organic';
    // onboardedAt이 null인 행만 갱신 → 동시에 두 번 불려도 한 번만 firstTime
    const marked = await tx.user.updateMany({
      where: { id: user.id, onboardedAt: null },
      data: { onboardedAt: now, signupRef: derivedRef },
    });
    const firstTime = marked.count === 1;

    if (firstTime) {
      await track(
        'signup_completed',
        {
          user_id: user.id,
          ref: derivedRef,
          utm_source: cookie?.utm_source ?? null,
          utm_medium: cookie?.utm_medium ?? null,
          utm_campaign: cookie?.utm_campaign ?? null,
          anon_id: ctx.anonId,
        },
        { userId: user.id, anonId: ctx.anonId, sessionId: ctx.sessionId },
        tx,
      );
    }

    const ref: SignupRef = firstTime ? derivedRef : ((user.signupRef as SignupRef | null) ?? 'organic');
    return { firstTime, ref, suggestion };
  });
}
