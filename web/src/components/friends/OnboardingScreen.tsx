'use client';
// S-10 가입 완료 후 — REQ-03 AC-1(C-01 1탭 즉시 맞팔)·AC-7(D-09 공유 링크 가입자 맞팔 요청), REQ-05 AC-3
// 진입 시 POST /api/onboarding/complete를 1회 부른다(signup_completed는 서버가 처음 한 번만 기록).
// 제안이 없으면 바로 S-09(/pick)로. 맞팔·요청·나중에 뒤에도 S-09로 간다.
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useToast } from '@/components/feedback/ToastProvider';
import { Button } from '@/components/ui/Button';
import { ErrorState, RETRY_LABEL, queryErrorMessage } from '@/components/states/ErrorState';
import { Skeleton } from '@/components/states/Skeleton';
import { apiFetch, type ApiFailureKind } from '@/lib/fetch-api';
import type {
  FriendAcceptResult,
  FriendsResult,
  FriendRequestCreate,
  FriendRequestResult,
  InviteAcceptResult,
  OnboardingResult,
  OnboardingSuggestion,
} from '@/types/api';
import * as T from './copy';

export const NEXT_AFTER_ONBOARDING = '/pick';

/** 그 사람이 나에게 보낸 대기 중 요청 id */
async function findIncomingRequest(fromUserId: string): Promise<string | null> {
  const r = await apiFetch<FriendsResult>('/api/friends');
  if (!r.ok) return null;
  return r.data.incomingRequests.find((q) => q.from.userId === fromUserId)?.requestId ?? null;
}

type State =
  | { status: 'loading' }
  | { status: 'signup_failed' }
  | { status: 'suggest'; suggestion: OnboardingSuggestion; acting: boolean; error: ApiFailureKind | null };

export function OnboardingScreen() {
  const router = useRouter();
  const { showToast } = useToast();
  const [state, setState] = useState<State>({ status: 'loading' });
  const started = useRef(false);

  const complete = useCallback(async () => {
    setState({ status: 'loading' });
    const r = await apiFetch<OnboardingResult>('/api/onboarding/complete', { method: 'POST', body: {} });
    if (!r.ok) {
      setState({ status: 'signup_failed' });
      return;
    }
    if (!r.data.suggestion) {
      router.replace(NEXT_AFTER_ONBOARDING);
      return;
    }
    setState({ status: 'suggest', suggestion: r.data.suggestion, acting: false, error: null });
  }, [router]);

  useEffect(() => {
    // 개발 모드 StrictMode의 이중 실행에서도 한 번만 부른다
    if (started.current) return;
    started.current = true;
    void complete();
  }, [complete]);

  async function act(s: OnboardingSuggestion) {
    setState({ status: 'suggest', suggestion: s, acting: true, error: null });
    const name = s.user.name;
    if (s.type === 'invite') {
      const r = await apiFetch<InviteAcceptResult>(`/api/invites/${encodeURIComponent(s.inviteCode)}/accept`, {
        method: 'POST',
      });
      if (!r.ok) {
        setState({ status: 'suggest', suggestion: s, acting: false, error: r.kind });
        return;
      }
      showToast(T.becameFriends(name));
    } else {
      const r = await apiFetch<FriendRequestResult>('/api/friend-requests', {
        method: 'POST',
        body: { toUserId: s.user.userId, channel: 'request' } satisfies FriendRequestCreate,
      });
      if (!r.ok && r.code === 'ALREADY_FRIENDS') {
        showToast(T.becameFriends(name));
      } else if (!r.ok && r.code === 'REQUEST_EXISTS') {
        // 상대가 먼저 나에게 요청했으면 그 요청을 수락해 친구가 된다(계약: 요청 수락 안내, QA M2-FE-3).
        // 내가 이미 보낸 요청이면 보낸 것으로 본다
        const incoming = await findIncomingRequest(s.user.userId);
        if (incoming) {
          const a = await apiFetch<FriendAcceptResult>(`/api/friend-requests/${encodeURIComponent(incoming)}/accept`, {
            method: 'POST',
          });
          if (!a.ok && a.code !== 'ALREADY_ACCEPTED') {
            setState({ status: 'suggest', suggestion: s, acting: false, error: a.kind });
            return;
          }
          showToast(T.becameFriends(name));
        } else {
          showToast(T.requestSent(name));
        }
      } else if (!r.ok) {
        setState({ status: 'suggest', suggestion: s, acting: false, error: r.kind });
        return;
      } else {
        showToast(T.requestSent(name));
      }
    }
    router.push(NEXT_AFTER_ONBOARDING);
  }

  if (state.status === 'loading') return <Skeleton />;
  if (state.status === 'signup_failed') {
    return <ErrorState message={T.SIGNUP_FAILED} onRetry={() => void complete()} />;
  }

  const s = state.suggestion;
  const isInvite = s.type === 'invite';
  return (
    <section className="mx-auto flex min-h-dvh w-full max-w-[480px] flex-col justify-center px-[var(--spacing-05)]">
      <div className="soft-card flex flex-col gap-[var(--spacing-04)] rounded-[var(--radius-panel)] p-[var(--spacing-06)]">
        <h1 className="text-xl font-bold leading-[1.3] text-ink">
          {isInvite ? T.invitedBy(s.user.name) : T.askRequest(s.user.name)}
        </h1>
        <p className="text-sm font-medium leading-[1.45] text-ink-muted">{isInvite ? T.INVITE_BODY : T.requestBody(s.user.name)}</p>
        {state.error ? (
          <div role="alert" className="flex items-center justify-between gap-[var(--spacing-02)]">
            <p className="text-sm text-ink">{queryErrorMessage(state.error)}</p>
            <Button variant="secondary" onClick={() => void act(s)}>
              {RETRY_LABEL}
            </Button>
          </div>
        ) : null}
        <div className="grid grid-cols-2 gap-[var(--spacing-03)] pt-[var(--spacing-02)]">
          <Button onClick={() => void act(s)} disabled={state.acting} aria-busy={state.acting || undefined} className="whitespace-nowrap px-3 text-sm">
            {isInvite ? T.FOLLOW_BACK : T.SEND_REQUEST}
          </Button>
          <Button variant="secondary" onClick={() => router.push(NEXT_AFTER_ONBOARDING)} disabled={state.acting} className="whitespace-nowrap px-3 text-sm">
            {T.LATER}
          </Button>
        </div>
      </div>
    </section>
  );
}
