'use client';
// S-06 친구 연결 — REQ-03(AC-1~7), EX-12, Q-01, 리더 기본값 3·4
// 초대 링크와 연락처로만 연결한다(아이디 검색 없음, D-10). 친구 수 숫자를 어디에도 쓰지 않는다(AC-4).
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { useToast } from '@/components/feedback/ToastProvider';
import { PageHero } from '@/components/layout/PageHero';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { ConfirmDeleteDialog } from '@/components/ui/ConfirmDeleteDialog';
import { Dialog } from '@/components/ui/Dialog';
import { SketchArrowRight } from '@/components/ui/SketchIcons';
import { ErrorState, SERVER_ERROR_MESSAGE, queryErrorMessage } from '@/components/states/ErrorState';
import { Skeleton } from '@/components/states/Skeleton';
import { apiFetch } from '@/lib/fetch-api';
import { hashPhones, isContactPickerSupported, pickContactPhones } from '@/lib/contacts';
import {
  buildSocialShareUrl,
  DEFAULT_INVITE_MESSAGE,
  KAKAO_COPIED_TOAST,
  LINK_COPIED_TOAST,
  shareOrCopy,
  shareToKakao,
} from '@/lib/share';
import { useApiQuery } from '@/lib/use-api-query';
import type {
  ContactCandidate,
  ContactMatchRequest,
  ContactMatchResult,
  FriendAcceptResult,
  FriendRemoveResult,
  FriendRequestCreate,
  FriendRequestResult,
  FriendsResult,
  MyInviteResult,
} from '@/types/api';
import * as T from './copy';

type MemberRole = 'admin' | 'member' | 'viewer';

const ROLE_STORAGE_KEY = 'dg_member_roles';

const ROLE_OPTIONS: ReadonlyArray<{ value: MemberRole; label: string }> = [
  { value: 'admin', label: '관리자' },
  { value: 'member', label: '맛집 멤버' },
  { value: 'viewer', label: '보기 전용' },
];

const ROLE_LABELS: Record<MemberRole, string> = {
  admin: '관리자',
  member: '맛집 멤버',
  viewer: '보기 전용',
};

type RoleUndoState = {
  userId: string;
  name: string;
  previousRole: MemberRole;
  nextRole: MemberRole;
};

type ContactsState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'unavailable' } // EX-12
  | { status: 'rate_limited' } // O-M2-1 429
  | { status: 'done'; candidates: ContactCandidate[] };

const SECTION_TITLE = 'pb-[var(--spacing-04)] text-base font-bold leading-[1.25] text-ink';
const ROW = 'flex min-h-[var(--spacing-09)] items-center gap-[var(--spacing-04)] rounded-[var(--radius-nested)] border border-line bg-surface-2/50 px-[var(--spacing-04)] py-[var(--spacing-03)]';

type InviteChannel = 'instagram' | 'x' | 'kakao' | 'threads';

type InviteChannelOption = {
  id: InviteChannel;
  label: string;
  description: string;
  tag: string;
  ctaLabel: string;
};

const INVITE_CHANNEL_OPTIONS: ReadonlyArray<InviteChannelOption> = [
  {
    id: 'instagram',
    label: 'Instagram',
    description: 'DM·스토리에 바로 붙여넣기',
    tag: '링크 복사',
    ctaLabel: 'Instagram으로 공유하기',
  },
  {
    id: 'x',
    label: 'X',
    description: '포스트 작성 창 바로 열기',
    tag: '바로 게시',
    ctaLabel: 'X로 공유하기',
  },
  {
    id: 'kakao',
    label: '카카오톡',
    description: '채팅방에 바로 공유하기',
    tag: '메신저 공유',
    ctaLabel: '카카오톡으로 공유하기',
  },
  {
    id: 'threads',
    label: '스레드',
    description: '스레드 포스트로 바로 공유',
    tag: '바로 게시',
    ctaLabel: '스레드로 공유하기',
  },
];

function InviteSocialIcon({ channel }: { channel: InviteChannel }) {
  const common = {
    width: 20,
    height: 20,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.8,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true as const,
    className: 'shrink-0',
  };

  if (channel === 'instagram') {
    return (
      <svg {...common}>
        <rect x="3" y="3" width="18" height="18" rx="5" />
        <circle cx="12" cy="12" r="4" />
        <circle cx="17.2" cy="6.8" r="0.8" fill="currentColor" stroke="none" />
      </svg>
    );
  }
  if (channel === 'x') {
    return (
      <svg {...common}>
        <path d="M4.5 4h4.2l10.8 16h-4.2L4.5 4Z" />
        <path d="M19.2 4 13.1 11.1M10.9 12.9 4.8 20" />
      </svg>
    );
  }
  if (channel === 'kakao') {
    return (
      <svg {...common}>
        <path d="M12 4.2c-4.7 0-8.5 3-8.5 6.7 0 2.3 1.5 4.4 3.8 5.6l-.8 3.3 3.4-2.2c.7.1 1.4.2 2.1.2 4.7 0 8.5-3 8.5-6.9S16.7 4.2 12 4.2Z" />
      </svg>
    );
  }
  return (
    <svg {...common}>
      <path d="M16.2 11.7c-.2-3-2-4.6-4.7-4.6-2.4 0-4.2 1.5-4.5 3.6" />
      <path d="M16.2 11.7c.1 2.7-1.5 4.5-4.1 4.5-1.7 0-3-.9-3-2.3 0-1.5 1.3-2.5 3.3-2.5 1.5 0 2.8.3 3.8.8" />
      <path d="M19.3 15.6A8.5 8.5 0 1 1 20.5 12c0 2.7-1.2 4.6-2.8 4.6-1 0-1.6-.7-1.5-2" />
    </svg>
  );
}

export function FriendsScreen() {
  const { showToast } = useToast();
  const friends = useApiQuery<FriendsResult>('/api/friends');
  const [pickerSupported, setPickerSupported] = useState<boolean | null>(null);
  const [contacts, setContacts] = useState<ContactsState>({ status: 'idle' });
  const [manualLink, setManualLink] = useState<string | null>(null);
  const [inviteSheetUrl, setInviteSheetUrl] = useState<string | null>(null);
  const [selectedInviteChannel, setSelectedInviteChannel] = useState<InviteChannel>('instagram');
  const inviteRadioRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const [hiddenRequests, setHiddenRequests] = useState<string[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{ userId: string; name: string } | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [roles, setRoles] = useState<Record<string, MemberRole>>({});
  const [roleUndo, setRoleUndo] = useState<RoleUndoState | null>(null);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(ROLE_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Record<string, MemberRole>;
        if (parsed && typeof parsed === 'object') setRoles(parsed);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  function persistRoles(next: Record<string, MemberRole>) {
    setRoles(next);
    try {
      window.localStorage.setItem(ROLE_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  }

  function roleOf(userId: string, isMe: boolean): MemberRole {
    return roles[userId] ?? (isMe ? 'admin' : 'member');
  }

  const meMember = friends.status === 'success' ? friends.data.me ?? null : null;
  const memberList =
    friends.status === 'success'
      ? [
          ...(meMember ? [{ ...meMember, isMe: true }] : []),
          ...friends.data.friends.map((f) => ({ ...f, isMe: false })),
        ]
      : [];
  const adminCount = memberList.filter((m) => roleOf(m.userId, m.isMe) === 'admin').length;

  function changeMemberRole(userId: string, name: string, isMe: boolean, nextRole: MemberRole) {
    const prevRole = roleOf(userId, isMe);
    if (prevRole === nextRole) return;
    if (prevRole === 'admin' && adminCount <= 1) {
      showToast('마지막 관리자는 역할을 변경할 수 없어요');
      return;
    }
    persistRoles({ ...roles, [userId]: nextRole });
    setRoleUndo({ userId, name, previousRole: prevRole, nextRole });
  }

  function undoRoleChange() {
    if (!roleUndo) return;
    persistRoles({ ...roles, [roleUndo.userId]: roleUndo.previousRole });
    showToast(`${roleUndo.name} 님의 역할을 '${ROLE_LABELS[roleUndo.previousRole]}'(으)로 되돌렸어요`);
    setRoleUndo(null);
  }

  async function confirmRemoveFriend() {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    const r = await apiFetch<FriendRemoveResult>(`/api/friends/${encodeURIComponent(deleteTarget.userId)}`, {
      method: 'DELETE',
    });
    setDeleting(false);
    if (!r.ok) {
      showToast(queryErrorMessage(r.kind));
      return;
    }
    const targetId = deleteTarget.userId;
    showToast(`${deleteTarget.name} 님과 친구를 해제했어요`);
    setDeleteTarget(null);
    friends.setData((d) => ({ ...d, friends: d.friends.filter((f) => f.userId !== targetId) }));
  }

  // Contact Picker 지원 여부는 브라우저에서만 알 수 있다(Q-01)
  useEffect(() => setPickerSupported(isContactPickerSupported()), []);

  async function refreshFriends(): Promise<FriendsResult | null> {
    const r = await apiFetch<FriendsResult>('/api/friends');
    if (!r.ok) return null;
    friends.setData(() => r.data);
    return r.data;
  }

  async function getInviteUrl(): Promise<string | null> {
    setBusy('invite');
    const r = await apiFetch<MyInviteResult>('/api/invites/me');
    setBusy(null);
    if (!r.ok) {
      showToast(queryErrorMessage(r.kind));
      return null;
    }
    return r.data.url;
  }

  async function sendInvite() {
    const url = await getInviteUrl();
    if (!url) return;
    setInviteSheetUrl(url);
    // 시트를 띄우는 동시에 클립보드에 미리 복사해 두어 바로 붙여넣기 가능하게 함
    const nav = typeof navigator !== 'undefined' ? navigator : undefined;
    if (nav?.clipboard && typeof nav.clipboard.writeText === 'function') {
      try {
        await nav.clipboard.writeText(url);
        showToast(LINK_COPIED_TOAST);
      } catch {
        // 복사 실패 시에도 시트 안의 입력칸으로 직접 복사 가능
      }
    }
  }

  async function copyInviteFromSheet() {
    if (!inviteSheetUrl) return;
    const outcome = await shareOrCopy(inviteSheetUrl);
    if (outcome === 'copied') showToast(LINK_COPIED_TOAST);
    if (outcome === 'manual') setManualLink(inviteSheetUrl);
  }

  async function shareSelectedInviteChannel() {
    if (!inviteSheetUrl) return;
    if (selectedInviteChannel === 'instagram') {
      const outcome = await shareOrCopy(inviteSheetUrl);
      if (outcome === 'copied') showToast('인스타그램에 붙여넣을 수 있게 링크를 복사했어요');
      if (outcome === 'manual') setManualLink(inviteSheetUrl);
      return;
    }
    if (selectedInviteChannel === 'x') {
      const shareUrl = buildSocialShareUrl('x', inviteSheetUrl, DEFAULT_INVITE_MESSAGE);
      window.open(shareUrl, '_blank', 'noopener,noreferrer');
      showToast('X 공유 창을 열었어요');
      return;
    }
    if (selectedInviteChannel === 'kakao') {
      const outcome = await shareToKakao(inviteSheetUrl, DEFAULT_INVITE_MESSAGE);
      if (outcome === 'copied') showToast(KAKAO_COPIED_TOAST);
      if (outcome === 'manual') setManualLink(inviteSheetUrl);
      return;
    }
    const shareUrl = buildSocialShareUrl('threads', inviteSheetUrl, DEFAULT_INVITE_MESSAGE);
    window.open(shareUrl, '_blank', 'noopener,noreferrer');
    showToast('스레드 공유 창을 열었어요');
  }

  function handleInviteChannelKeyDown(e: React.KeyboardEvent<HTMLButtonElement>, idx: number) {
    const count = INVITE_CHANNEL_OPTIONS.length;
    let nextIdx = -1;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') nextIdx = (idx + 1) % count;
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') nextIdx = (idx - 1 + count) % count;
    else if (e.key === 'Home') nextIdx = 0;
    else if (e.key === 'End') nextIdx = count - 1;
    if (nextIdx === -1) return;
    e.preventDefault();
    setSelectedInviteChannel(INVITE_CHANNEL_OPTIONS[nextIdx].id);
    inviteRadioRefs.current[nextIdx]?.focus();
  }

  async function findContacts() {
    setContacts({ status: 'loading' });
    const picked = await pickContactPhones();
    if (picked.status !== 'ok') {
      // 미지원·거부는 EX-12. 아무것도 고르지 않았으면 처음 상태로
      setContacts(picked.status === 'cancelled' ? { status: 'idle' } : { status: 'unavailable' });
      return;
    }
    const phoneHashes = await hashPhones(picked.phones);
    const r = await apiFetch<ContactMatchResult>('/api/contacts/match', {
      method: 'POST',
      body: { phoneHashes } satisfies ContactMatchRequest,
    });
    if (!r.ok) {
      if (r.code === 'RATE_LIMITED') {
        // O-M2-1 사용자별 제한: 토스트 + 초대 링크 안내를 함께 보인다(리더 결정)
        setContacts({ status: 'rate_limited' });
        showToast(SERVER_ERROR_MESSAGE);
        return;
      }
      setContacts({ status: 'idle' });
      showToast(queryErrorMessage(r.kind));
      return;
    }
    setContacts({ status: 'done', candidates: r.data.candidates });
  }

  function setRelation(userId: string, relation: ContactCandidate['relation']) {
    setContacts((s) =>
      s.status === 'done'
        ? { ...s, candidates: s.candidates.map((c) => (c.userId === userId ? { ...c, relation } : c)) }
        : s,
    );
  }

  async function requestFriend(c: ContactCandidate) {
    setBusy(`req:${c.userId}`);
    const r = await apiFetch<FriendRequestResult>('/api/friend-requests', {
      method: 'POST',
      body: { toUserId: c.userId, channel: 'contacts' } satisfies FriendRequestCreate,
    });
    setBusy(null);
    if (r.ok) return setRelation(c.userId, 'requested');
    if (r.code === 'ALREADY_FRIENDS') {
      setRelation(c.userId, 'friend');
      friends.retry();
      return;
    }
    if (r.code === 'REQUEST_EXISTS') {
      // 상대가 이미 나에게 보냈거나 내가 이미 보냄: 요청함을 다시 읽어 어느 쪽인지 정한다
      const fresh = await refreshFriends();
      const incoming = fresh?.incomingRequests.some((q) => q.from.userId === c.userId) ?? false;
      setRelation(c.userId, incoming ? 'incoming_request' : 'requested');
      return;
    }
    showToast(queryErrorMessage(r.kind));
  }

  async function accept(requestId: string, fromUserId: string) {
    setBusy(`acc:${requestId}`);
    const r = await apiFetch<FriendAcceptResult>(`/api/friend-requests/${encodeURIComponent(requestId)}/accept`, {
      method: 'POST',
    });
    setBusy(null);
    if (r.ok || r.code === 'ALREADY_ACCEPTED') {
      setRelation(fromUserId, 'friend');
      friends.retry();
      return;
    }
    showToast(queryErrorMessage(r.kind));
  }

  const incoming =
    friends.status === 'success' ? friends.data.incomingRequests.filter((q) => !hiddenRequests.includes(q.requestId)) : [];

  async function acceptFromContacts(c: ContactCandidate) {
    // 연락처 후보의 [ 수락하기 ]는 받은 요청 수락과 같은 API(리더 기본값 4). requestId는 요청함에서 찾는다
    const known = friends.status === 'success' ? friends.data.incomingRequests : [];
    let req = known.find((q) => q.from.userId === c.userId);
    if (!req) req = (await refreshFriends())?.incomingRequests.find((q) => q.from.userId === c.userId);
    if (req) await accept(req.requestId, c.userId);
    else setRelation(c.userId, 'requested');
  }

  return (
    <section>
      <PageHero
        eyebrow="WITH FRIENDS"
        title="함께 나누는 사람들"
        description={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span>
              초대 <strong className="font-bold text-brand">카톡·스레드·X</strong>
            </span>
            <span>
              연결 <strong className="font-bold text-ink">친구요청 수락</strong>
            </span>
            <span className="hidden sm:inline">
              공유 <strong className="font-bold text-ink">공동 맛집</strong>
            </span>
          </span>
        }
        actions={
          pickerSupported && contacts.status !== 'unavailable' ? (
            <div className="flex flex-wrap gap-2">
              <Button
                variant="secondary"
                onClick={() => void findContacts()}
                disabled={contacts.status === 'loading'}
                className="w-auto px-5"
              >
                {T.FIND_CONTACTS}
              </Button>
            </div>
          ) : undefined
        }
      />

      {manualLink || contacts.status === 'rate_limited' || pickerSupported === false || contacts.status === 'unavailable' ? (
        <div className="mx-[var(--spacing-05)] mt-[var(--spacing-04)] flex flex-col gap-[var(--spacing-03)] rounded-[var(--radius-panel)] border border-line bg-surface p-[var(--spacing-04)]">
          {manualLink ? (
            <input
              readOnly
              value={manualLink}
              aria-label={T.INVITE_LINK_LABEL}
              onFocus={(e) => e.currentTarget.select()}
              className="min-h-[var(--spacing-09)] rounded-[var(--radius-control)] border border-line bg-canvas px-[var(--spacing-04)] text-sm text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand"
            />
          ) : null}
          {contacts.status === 'rate_limited' ? (
            <div className="flex flex-col gap-[var(--spacing-03)]" data-testid="contacts-rate-limited">
              <p className="text-[12px] font-medium leading-[1.4] text-ink-muted">{T.CONTACTS_UNAVAILABLE}</p>
              <Button variant="secondary" onClick={() => void sendInvite()} disabled={busy === 'invite'}>
                {T.SEND_INVITE}
              </Button>
            </div>
          ) : null}
          {pickerSupported === false || contacts.status === 'unavailable' ? (
            <p className="text-[12px] font-medium leading-[1.4] text-ink-muted" data-testid="contacts-unavailable">
              {T.CONTACTS_UNAVAILABLE}
            </p>
          ) : null}
        </div>
      ) : null}

      {contacts.status === 'done' ? (
        contacts.candidates.length === 0 ? (
          <p className="px-[var(--spacing-05)] pt-[var(--spacing-04)] text-sm text-ink-muted">{T.CONTACTS_UNAVAILABLE}</p>
        ) : (
          <ul className="mx-[var(--spacing-05)] mt-[var(--spacing-04)] flex flex-col gap-[var(--spacing-03)] rounded-[var(--radius-panel)] border border-line bg-surface p-[var(--spacing-05)]" aria-label={T.FIND_CONTACTS}>
            {contacts.candidates.map((c) => (
              <li key={c.userId} className={ROW}>
                <Avatar name={c.name} />
                <span className="flex-1 text-base">{c.name}</span>
                {c.relation === 'friend' ? (
                  <span className="text-sm text-ink-muted">{T.ALREADY_FRIEND}</span>
                ) : c.relation === 'incoming_request' ? (
                  <Button onClick={() => void acceptFromContacts(c)} disabled={busy !== null} aria-label={`${c.name} ${T.ACCEPT_INCOMING}`}>
                    {T.ACCEPT_INCOMING}
                  </Button>
                ) : c.relation === 'requested' ? (
                  <Button variant="secondary" disabled>
                    {T.REQUESTED}
                  </Button>
                ) : (
                  <Button
                    variant="secondary"
                    onClick={() => void requestFriend(c)}
                    disabled={busy !== null}
                    aria-label={`${c.name} ${T.REQUEST}`}
                  >
                    {T.REQUEST}
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )
      ) : null}

      {friends.status === 'loading' ? <div className="p-[var(--spacing-05)]"><Skeleton /></div> : null}
      {friends.status === 'error' ? <div className="p-[var(--spacing-05)]"><ErrorState kind={friends.kind} onRetry={friends.retry} /></div> : null}
      {friends.status === 'success' ? (
        <div className="space-y-[var(--spacing-05)] px-[var(--spacing-05)] pt-[var(--spacing-05)]">
          {/* 대기 중 친구요청 (받은 요청 + 보낸 초대) */}
          <div className="soft-card rounded-[var(--radius-panel)] p-[var(--spacing-05)]">
            <h2 className={SECTION_TITLE}>{T.INCOMING_TITLE}</h2>
            {incoming.length === 0 && (friends.data.outgoingRequests?.length ?? 0) === 0 ? (
              <p className="py-[var(--spacing-02)] text-sm font-medium text-ink-muted">{T.NO_REQUESTS}</p>
            ) : (
              <ul className="flex flex-col gap-[var(--spacing-03)]">
                {incoming.map((q) => (
                  <li key={q.requestId} className={ROW}>
                    <Avatar name={q.from.name} image={q.from.image} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-sm font-semibold text-ink">{q.from.name}</span>
                        <span className="shrink-0 rounded-full bg-brand-soft px-2 py-0.5 text-[10px] font-bold text-brand">
                          대기 중
                        </span>
                      </div>
                      {q.from.handle ? (
                        <p className="truncate font-mono text-[11px] text-ink-muted">@{q.from.handle}</p>
                      ) : null}
                    </div>
                    <Button
                      onClick={() => void accept(q.requestId, q.from.userId)}
                      disabled={busy !== null}
                      aria-label={`${q.from.name} ${T.ACCEPT}`}
                    >
                      {T.ACCEPT}
                    </Button>
                    <Button
                      variant="secondary"
                      onClick={() => setHiddenRequests((h) => [...h, q.requestId])}
                      aria-label={`${q.from.name} ${T.LATER}`}
                    >
                      {T.LATER}
                    </Button>
                  </li>
                ))}
                {(friends.data.outgoingRequests ?? []).map((q) => (
                  <li key={q.requestId} className={ROW}>
                    <Avatar name={q.to.name} image={q.to.image} />
                    <div className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold text-ink">{q.to.name}</span>
                      {q.to.handle ? (
                        <span className="block truncate font-mono text-[11px] text-ink-muted">@{q.to.handle}</span>
                      ) : null}
                    </div>
                    <span className="shrink-0 rounded-full border border-line bg-surface px-2.5 py-1 text-[11px] font-semibold text-ink-muted">
                      초대 대기 중
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* 내 친구들 (멤버 리스트: 사진 · 이름/@핸들 · 역할 메뉴 · 실행 취소 · 마지막 관리자 보호 · 삭제 확인) */}
          <div className="soft-card rounded-[var(--radius-panel)] p-[var(--spacing-05)]">
            <div className="flex items-center justify-between gap-2 pb-[var(--spacing-04)]">
              <h2 className="text-base font-bold leading-[1.25] text-ink">{T.MY_FRIENDS_TITLE}</h2>
              <button
                type="button"
                onClick={() => void sendInvite()}
                disabled={busy === 'invite'}
                className="inline-flex min-h-8 shrink-0 cursor-pointer items-center rounded-full border border-brand/40 bg-brand-soft px-3 text-xs font-bold text-brand transition hover:bg-brand hover:text-brand-ink active:scale-[0.97] focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand"
              >
                + 초대
              </button>
            </div>

            {roleUndo ? (
              <div
                role="status"
                aria-live="polite"
                className="mb-[var(--spacing-04)] flex items-center justify-between gap-2 rounded-[var(--radius-control)] border border-brand/40 bg-brand-soft/60 px-3 py-2 text-xs font-medium text-ink"
              >
                <span className="min-w-0 truncate">
                  <strong className="font-bold">{roleUndo.name}</strong> · {ROLE_LABELS[roleUndo.nextRole]}(으)로 변경됨
                </span>
                <button
                  type="button"
                  onClick={undoRoleChange}
                  className="shrink-0 cursor-pointer rounded-full bg-surface px-2.5 py-1 text-[11px] font-bold text-brand underline-offset-2 transition hover:bg-brand hover:text-brand-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand"
                >
                  실행 취소
                </button>
              </div>
            ) : null}

            {friends.data.friends.length === 0 && !meMember ? (
              <p className="py-[var(--spacing-02)] text-sm font-medium text-ink-muted">{T.NO_FRIENDS}</p>
            ) : (
              <ul aria-label={T.MY_FRIENDS_TITLE} className="flex flex-col gap-[var(--spacing-03)]">
                {memberList.map((m) => {
                  const role = roleOf(m.userId, m.isMe);
                  const isLastAdmin = role === 'admin' && adminCount <= 1;
                  return (
                    <li
                      key={m.userId}
                      className={`${ROW} flex-wrap justify-between transition hover:border-brand/40 hover:bg-surface-2`}
                    >
                      {m.isMe ? (
                        <div className="flex min-w-0 flex-1 items-center gap-[var(--spacing-03)]">
                          <Avatar name={m.name} image={m.image} />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <span className="truncate text-sm font-bold text-ink">{m.name}</span>
                              <span className="shrink-0 rounded-full bg-brand-soft px-1.5 py-0.5 text-[10px] font-bold leading-none text-brand">
                                나
                              </span>
                            </div>
                            {m.handle ? (
                              <p className="truncate font-mono text-[11px] text-ink-muted">@{m.handle}</p>
                            ) : null}
                          </div>
                        </div>
                      ) : (
                        <Link
                          href={`/friends/${encodeURIComponent(m.userId)}`}
                          className="group flex min-w-0 flex-1 cursor-pointer items-center gap-[var(--spacing-03)] rounded focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand"
                        >
                          <Avatar name={m.name} image={m.image} />
                          <div className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-bold text-ink transition-colors group-hover:text-brand">
                              {m.name}
                            </span>
                            {m.handle ? (
                              <span className="block truncate font-mono text-[11px] text-ink-muted">
                                @{m.handle}
                              </span>
                            ) : null}
                          </div>
                          <SketchArrowRight
                            size={14}
                            className="shrink-0 text-ink-muted transition group-hover:translate-x-0.5 group-hover:text-brand"
                          />
                        </Link>
                      )}

                      <div className="flex shrink-0 items-center gap-[var(--spacing-02)]">
                        <div className="relative inline-flex h-8 items-center">
                          <select
                            aria-label={`${m.name} 역할`}
                            title={isLastAdmin ? '마지막 관리자는 역할을 변경할 수 없어요' : `${m.name} 역할 변경`}
                            value={role}
                            disabled={isLastAdmin}
                            onChange={(e) =>
                              changeMemberRole(m.userId, m.name, m.isMe, e.target.value as MemberRole)
                            }
                            className="h-8 cursor-pointer appearance-none rounded-[var(--radius-nested)] border border-line bg-surface py-0 pl-2.5 pr-6 text-[11px] font-semibold leading-8 text-ink transition hover:border-brand/50 disabled:cursor-not-allowed disabled:opacity-55 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand"
                          >
                            {ROLE_OPTIONS.map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                          <svg
                            width="11"
                            height="11"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2.4"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            aria-hidden="true"
                            className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-ink-muted"
                          >
                            <path d="m6 9 6 6 6-6" />
                          </svg>
                        </div>

                        {!m.isMe ? (
                          <button
                            type="button"
                            disabled={isLastAdmin}
                            title={isLastAdmin ? '마지막 관리자는 삭제할 수 없어요' : `${m.name} 친구 삭제`}
                            aria-label={`${m.name} 친구 삭제`}
                            onClick={() => setDeleteTarget({ userId: m.userId, name: m.name })}
                            className="inline-flex min-h-8 shrink-0 cursor-pointer items-center justify-center rounded-[var(--radius-nested)] border border-line bg-surface px-2.5 text-[11px] font-semibold leading-none text-ink-muted transition hover:border-accent/60 hover:text-accent active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-45 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand"
                          >
                            삭제
                          </button>
                        ) : null}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
            {friends.data.friends.length === 0 && meMember ? (
              <p className="mt-[var(--spacing-03)] text-xs font-medium text-ink-muted">{T.NO_FRIENDS}</p>
            ) : null}
          </div>
        </div>
      ) : null}

      {inviteSheetUrl ? (
        <Dialog
          title="초대 링크 공유하기"
          variant="sheet"
          testId="invite-share-sheet"
          onClose={() => setInviteSheetUrl(null)}
        >
          <p className="text-[13px] font-medium leading-[1.45] text-ink-muted">
            친구에게 초대 링크를 보내고 서로의 진짜 맛집을 연결해 보세요.
          </p>

          <div className="flex flex-col gap-[var(--spacing-02)]">
            <p
              id="invite-channel-group-label"
              className="text-[11px] font-bold tracking-[0.04em] text-ink-muted"
            >
              공유할 채널 선택
            </p>
            <div
              role="radiogroup"
              aria-labelledby="invite-channel-group-label"
              className="grid grid-cols-2 gap-[var(--spacing-02)]"
            >
              {INVITE_CHANNEL_OPTIONS.map((opt, idx) => {
                const selected = selectedInviteChannel === opt.id;
                return (
                  <button
                    key={opt.id}
                    ref={(el) => {
                      inviteRadioRefs.current[idx] = el;
                    }}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    tabIndex={selected ? 0 : -1}
                    onClick={() => setSelectedInviteChannel(opt.id)}
                    onKeyDown={(e) => handleInviteChannelKeyDown(e, idx)}
                    className={`group relative flex cursor-pointer flex-col gap-2 rounded-[var(--radius-control)] border p-3 text-left transition active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand ${
                      selected
                        ? 'border-brand bg-brand-soft/45 ring-1 ring-brand/40'
                        : 'border-line bg-surface-2/55 hover:border-brand/45 hover:bg-surface-2'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`inline-flex h-8 w-8 items-center justify-center rounded-[var(--radius-nested)] border transition-colors ${
                          selected
                            ? 'border-brand/45 bg-brand text-brand-ink'
                            : 'border-line bg-surface text-ink'
                        }`}
                      >
                        <InviteSocialIcon channel={opt.id} />
                      </span>
                      <span
                        aria-hidden="true"
                        className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border-2 transition-colors ${
                          selected ? 'border-brand bg-brand' : 'border-line bg-transparent'
                        }`}
                      >
                        {selected ? <span className="h-1.5 w-1.5 rounded-full bg-brand-ink" /> : null}
                      </span>
                    </div>

                    <div className="min-w-0">
                      <p className="text-[13px] font-bold leading-[1.25] text-ink">{opt.label}</p>
                      <p className="mt-0.5 line-clamp-1 text-[11px] font-medium leading-[1.35] text-ink-muted">
                        {opt.description}
                      </p>
                    </div>

                    <div className="mt-auto pt-0.5">
                      <span
                        className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          selected
                            ? 'bg-brand/15 text-brand'
                            : 'bg-surface text-ink-muted'
                        }`}
                      >
                        {opt.tag}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <Button
            variant="primary"
            className="w-full"
            onClick={() => void shareSelectedInviteChannel()}
          >
            {INVITE_CHANNEL_OPTIONS.find((o) => o.id === selectedInviteChannel)?.ctaLabel}
          </Button>

          <div className="flex items-center gap-[var(--spacing-02)] rounded-[var(--radius-control)] border border-line bg-surface-2/60 p-1.5 pl-3">
            <input
              readOnly
              value={inviteSheetUrl}
              aria-label={T.INVITE_LINK_LABEL}
              onFocus={(e) => e.currentTarget.select()}
              className="min-w-0 flex-1 truncate bg-transparent text-xs font-medium text-ink focus:outline-none"
            />
            <button
              type="button"
              onClick={() => void copyInviteFromSheet()}
              className="inline-flex min-h-9 shrink-0 cursor-pointer items-center whitespace-nowrap rounded-full bg-surface px-3.5 text-xs font-bold text-ink border border-line transition hover:border-brand/50 hover:text-brand active:scale-[0.97] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
            >
              링크 복사
            </button>
          </div>

          <Button variant="secondary" className="w-full" onClick={() => setInviteSheetUrl(null)}>
            닫기
          </Button>
        </Dialog>
      ) : null}

      {deleteTarget ? (
        <ConfirmDeleteDialog
          title={`${deleteTarget.name} 님 친구 삭제`}
          description="서로의 친구 재방문 목록에서 보이지 않게 돼요. 나중에 다시 요청할 수 있어요."
          busy={deleting}
          onCancel={() => setDeleteTarget(null)}
          onConfirm={() => void confirmRemoveFriend()}
        />
      ) : null}
    </section>
  );
}
