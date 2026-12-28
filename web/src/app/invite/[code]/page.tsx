// S-10 진입(초대 링크). REQ-03 AC-1, C-01, Q-11
// dg_ref 쿠키는 미들웨어가 이 요청 때 기록한다. 이 페이지는 이동만 한다:
//   회원 → /onboarding?invite={code}(1탭 맞팔 제안), 비회원 → /welcome
// 없는(만료·잘못된) 초대 코드: 토스트 "초대 링크를 찾을 수 없어요" 후 비회원 /welcome, 회원 홈(리더 결정 2026-11-22).
import { redirect } from 'next/navigation';
import { noticeHref } from '@/lib/notice';
import { getSessionUserId } from '@/server/auth-session';
import { getInvitePreview } from '@/server/services/invites';

export const dynamic = 'force-dynamic';

export default async function InvitePage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  let valid = true;
  try {
    await getInvitePreview(code);
  } catch {
    valid = false;
  }
  const userId = await getSessionUserId();
  if (!valid) redirect(noticeHref(userId ? '/' : '/welcome', 'invite_not_found'));
  if (!userId) redirect('/welcome');
  redirect(`/onboarding?invite=${encodeURIComponent(code)}`);
}
