// POST /api/onboarding/complete (REQ-03 AC-1·AC-7, REQ-05 AC-3, K-03, K-05) — dg_ref·dg_anon 쿠키를 읽는다
import { ok, withAuth } from '@/lib/api';
import { completeOnboarding } from '@/server/services/onboarding';
import type { OnboardingResult } from '@/types/api';

export const POST = withAuth(async ({ userId, meta }) =>
  ok<OnboardingResult>(
    await completeOnboarding({ userId, refCookie: meta.refCookie, anonId: meta.anonId, sessionId: meta.sessionId }),
  ),
);
