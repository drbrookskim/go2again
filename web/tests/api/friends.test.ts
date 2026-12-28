// M2 친구 연결·가입 (REQ-03 AC-1~7, REQ-05 AC-3)
import { readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { prisma, seedDb } from '../helpers/db';
import { eventsByName } from '../helpers/fixtures';
import { callRoute } from '../helpers/route';
import { setSessionUser } from '../helpers/session-mock';
import { normalizePhoneE164 } from '@/domain/contacts';
import { hashPhone } from '@/server/phone-hash';
import type {
  ContactMatchResult,
  FriendAcceptResult,
  FriendRequestResult,
  FriendsResult,
  InviteAcceptResult,
  InvitePreview,
  MyInviteResult,
  OnboardingResult,
} from '@/types/api';

vi.mock('@/server/auth-session', async () => (await import('../helpers/session-mock')).sessionMockModule);

const { GET: friendsGET } = await import('@/app/api/friends/route');
const { POST: requestPOST } = await import('@/app/api/friend-requests/route');
const { POST: acceptPOST } = await import('@/app/api/friend-requests/[requestId]/accept/route');
const { GET: myInviteGET } = await import('@/app/api/invites/me/route');
const { GET: invitePreviewGET } = await import('@/app/api/invites/[code]/route');
const { POST: inviteAcceptPOST } = await import('@/app/api/invites/[code]/accept/route');
const { POST: contactsPOST } = await import('@/app/api/contacts/match/route');
const { POST: onboardingPOST } = await import('@/app/api/onboarding/complete/route');

const as = (userId: string | null) => setSessionUser(userId);

async function friendsOf(userId: string) {
  as(userId);
  return (await callRoute<FriendsResult>(friendsGET, '/api/friends')).json.data!;
}
async function sendRequest(from: string, toUserId: string, channel: 'contacts' | 'request') {
  as(from);
  return callRoute<FriendRequestResult>(requestPOST, '/api/friend-requests', { body: { toUserId, channel } });
}
async function accept(userId: string, requestId: string) {
  as(userId);
  return callRoute<FriendAcceptResult>(acceptPOST, `/api/friend-requests/${requestId}/accept`, {
    method: 'POST',
    params: { requestId },
  });
}
async function acceptInvite(userId: string, code: string) {
  as(userId);
  return callRoute<InviteAcceptResult>(inviteAcceptPOST, `/api/invites/${code}/accept`, { method: 'POST', params: { code } });
}
function refCookie(v: object) {
  return encodeURIComponent(JSON.stringify(v));
}
async function onboarding(userId: string, cookies: Record<string, string> = {}) {
  as(userId);
  return callRoute<OnboardingResult>(onboardingPOST, '/api/onboarding/complete', { method: 'POST', body: {}, cookies });
}
async function newUser(id: string, name: string) {
  await prisma.user.create({ data: { id, name, handle: `h_${id.slice(4)}` } }); // onboardedAt null = 막 가입
}

describe('M2 친구 연결·가입', () => {
  beforeEach(async () => {
    await seedDb();
  });

  test('REQ-03 AC-1: 초대 코드 accept 1회로 Friendship 생성, 초대자 추가 수락 없음', async () => {
    await newUser('usr_new', '새친구');
    as(null);
    const preview = await callRoute<InvitePreview>(invitePreviewGET, '/api/invites/iv_k3m9', { params: { code: 'iv_k3m9' } });
    expect(preview.json.data).toEqual({ inviter: { userId: 'usr_minsu', name: '민수' } });

    const res = await acceptInvite('usr_new', 'iv_k3m9');
    expect(res.json).toEqual({ data: { friend: { userId: 'usr_minsu', name: '민수' }, alreadyFriends: false }, error: null });
    // 초대자 쪽에도 바로 친구로 보이고, 수락할 요청이 남지 않는다
    expect((await friendsOf('usr_minsu')).friends.map((f) => f.userId)).toContain('usr_new');
    expect((await friendsOf('usr_minsu')).incomingRequests).toEqual([]);
    expect((await friendsOf('usr_new')).friends).toEqual([{ userId: 'usr_minsu', name: '민수' }]);
    expect(await prisma.friendRequest.count({ where: { OR: [{ fromUserId: 'usr_new' }, { toUserId: 'usr_new' }] } })).toBe(0);
  });

  test('REQ-03 AC-5: invite accept 시 friend_connected(channel=invite_link) 1회, 재호출 시 추가 기록 없음', async () => {
    await newUser('usr_new', '새친구');
    await acceptInvite('usr_new', 'iv_k3m9');
    const again = await acceptInvite('usr_new', 'iv_k3m9');
    expect(again.json.data?.alreadyFriends).toBe(true);
    const evts = await eventsByName('friend_connected');
    expect(evts).toHaveLength(1);
    expect(evts[0].props).toEqual({ user_id: 'usr_new', friend_id: 'usr_minsu', channel: 'invite_link' });
    expect(await prisma.friendship.count({ where: { OR: [{ userLowId: 'usr_new' }, { userHighId: 'usr_new' }] } })).toBe(1);
  });

  test('M2: 이미 가입한 회원이 초대 링크를 열어도 1탭 맞팔(Q-11), 남은 요청은 정리된다', async () => {
    // 도윤 → 나 요청이 pending인 상태에서 도윤이 내 초대 링크를 1탭
    const r = await sendRequest('usr_doyun', 'usr_me', 'contacts');
    expect(r.status).toBe(200);
    const res = await acceptInvite('usr_doyun', 'iv_me001');
    expect(res.json.data).toEqual({ friend: { userId: 'usr_me', name: '나' }, alreadyFriends: false });
    expect((await friendsOf('usr_me')).incomingRequests.map((x) => x.from.userId)).toEqual(['usr_hana']);
    expect(await eventsByName('friend_connected')).toHaveLength(1);
  });

  test('M2: 초대 오류 — 없는 코드 INVITE_NOT_FOUND, 내 초대 CANNOT_ACCEPT_OWN_INVITE', async () => {
    as(null);
    const nf = await callRoute(invitePreviewGET, '/api/invites/iv_nope', { params: { code: 'iv_nope' } });
    expect([nf.status, nf.json.error?.code]).toEqual([404, 'INVITE_NOT_FOUND']);
    const nf2 = await acceptInvite('usr_me', 'iv_nope');
    expect([nf2.status, nf2.json.error?.code]).toEqual([404, 'INVITE_NOT_FOUND']);
    const own = await acceptInvite('usr_me', 'iv_me001');
    expect([own.status, own.json.error?.code]).toEqual([400, 'CANNOT_ACCEPT_OWN_INVITE']);
    expect(await eventsByName('friend_connected')).toHaveLength(0);
  });

  test('M2: GET /api/invites/me는 사용자당 고정 코드와 utm 붙은 URL', async () => {
    as('usr_me');
    const a = await callRoute<MyInviteResult>(myInviteGET, '/api/invites/me');
    expect(a.json.data).toEqual({
      code: 'iv_me001',
      url: 'http://localhost:3000/invite/iv_me001?utm_source=invite&utm_medium=link&utm_campaign=iv_me001',
    });
    as('usr_doyun'); // 코드가 없던 사용자 → 만들고, 다시 불러도 같은 코드
    const b1 = await callRoute<MyInviteResult>(myInviteGET, '/api/invites/me');
    const b2 = await callRoute<MyInviteResult>(myInviteGET, '/api/invites/me');
    expect(b1.json.data?.code).toMatch(/^iv_[a-z2-9]{6}$/);
    expect(b2.json.data).toEqual(b1.json.data);
  });

  test('REQ-03 AC-2: 연락처 요청은 pending 동안 친구 목록에 없고 friend_connected 미기록', async () => {
    const r = await sendRequest('usr_me', 'usr_doyun', 'contacts');
    expect(r.json).toEqual({ data: { requestId: expect.any(String), status: 'pending' }, error: null });
    expect((await friendsOf('usr_me')).friends.map((f) => f.userId)).not.toContain('usr_doyun');
    const doyun = await friendsOf('usr_doyun');
    expect(doyun.friends.map((f) => f.userId)).not.toContain('usr_me');
    expect(doyun.incomingRequests).toEqual([{ requestId: r.json.data!.requestId, from: { userId: 'usr_me', name: '나' }, channel: 'contacts' }]);
    expect(await eventsByName('friend_connected')).toHaveLength(0);
  });

  test('REQ-03 AC-5: 요청 수락 시 friend_connected(channel=contacts) 1회', async () => {
    const r = await sendRequest('usr_me', 'usr_doyun', 'contacts');
    const requestId = r.json.data!.requestId;
    const ok = await accept('usr_doyun', requestId);
    expect(ok.json).toEqual({ data: { friend: { userId: 'usr_me', name: '나' }, channel: 'contacts' }, error: null });
    const again = await accept('usr_doyun', requestId);
    expect([again.status, again.json.error?.code]).toEqual([409, 'ALREADY_ACCEPTED']);

    const evts = await eventsByName('friend_connected');
    expect(evts.map((e) => e.props)).toEqual([{ user_id: 'usr_doyun', friend_id: 'usr_me', channel: 'contacts' }]);
    expect((await friendsOf('usr_me')).friends.map((f) => f.userId)).toContain('usr_doyun');
    expect((await friendsOf('usr_doyun')).incomingRequests).toEqual([]);
  });

  test('M2: 요청 오류 — 나 자신·이미 친구·중복·상대 요청 있음·없는 사용자·남의 요청 수락', async () => {
    const code = async (p: Promise<{ status: number; json: { error: { code: string } | null } }>) => {
      const r = await p;
      return [r.status, r.json.error?.code];
    };
    expect(await code(sendRequest('usr_me', 'usr_me', 'contacts'))).toEqual([400, 'CANNOT_REQUEST_SELF']);
    expect(await code(sendRequest('usr_me', 'usr_minsu', 'contacts'))).toEqual([409, 'ALREADY_FRIENDS']);
    expect(await code(sendRequest('usr_me', 'usr_hana', 'contacts'))).toEqual([409, 'REQUEST_EXISTS']); // 하나 → 나 pending
    expect(await code(sendRequest('usr_me', 'usr_nobody', 'contacts'))).toEqual([404, 'NOT_FOUND']);
    as('usr_me');
    const bad = await callRoute(requestPOST, '/api/friend-requests', { body: { toUserId: 'usr_doyun', channel: 'invite_link' } });
    expect([bad.status, bad.json.error?.code]).toEqual([400, 'VALIDATION_ERROR']);
    await sendRequest('usr_me', 'usr_doyun', 'contacts');
    expect(await code(sendRequest('usr_me', 'usr_doyun', 'contacts'))).toEqual([409, 'REQUEST_EXISTS']);
    expect(await code(accept('usr_me', 'fr_seed_nope'))).toEqual([404, 'NOT_FOUND']);
    expect(await code(accept('usr_minsu', 'fr_seed_hana'))).toEqual([403, 'FORBIDDEN']);
    expect(await eventsByName('friend_connected')).toHaveLength(0);
  });

  test('REQ-03 AC-7: 공유 링크 경유 요청은 channel=request, 주인 수락 전 미성립', async () => {
    await newUser('usr_new', '새친구');
    const onb = await onboarding('usr_new', {
      dg_ref: refCookie({ ref: 'share', handle: 'h_j7e2u', utm_source: 'share', utm_medium: 'link', utm_campaign: 'sl_7d2p' }),
    });
    expect(onb.json.data).toEqual({
      firstTime: true,
      ref: 'share',
      suggestion: { type: 'share_request', user: { userId: 'usr_jieun', name: '지은' } },
    });
    const r = await sendRequest('usr_new', 'usr_jieun', 'request');
    expect(r.json.data?.status).toBe('pending');
    expect((await friendsOf('usr_new')).friends).toEqual([]);
    expect((await friendsOf('usr_jieun')).incomingRequests).toEqual([
      { requestId: r.json.data!.requestId, from: { userId: 'usr_new', name: '새친구' }, channel: 'request' },
    ]);
    expect(await eventsByName('friend_connected')).toHaveLength(0);

    await accept('usr_jieun', r.json.data!.requestId);
    expect((await eventsByName('friend_connected')).map((e) => e.props)).toEqual([
      { user_id: 'usr_jieun', friend_id: 'usr_new', channel: 'request' },
    ]);
  });

  test('REQ-03 AC-4: GET /api/friends 응답에 친구 수 필드가 없다', async () => {
    as('usr_me');
    const res = await callRoute<FriendsResult>(friendsGET, '/api/friends');
    const data = res.json.data!;
    expect(Object.keys(data).sort()).toEqual(['friends', 'incomingRequests']);
    expect(data.friends).toEqual([
      { userId: 'usr_minsu', name: '민수' },
      { userId: 'usr_yuna', name: '유나' },
      { userId: 'usr_jieun', name: '지은' },
    ]);
    for (const f of data.friends) expect(Object.keys(f).sort()).toEqual(['name', 'userId']);
    for (const r of data.incomingRequests) expect(Object.keys(r).sort()).toEqual(['channel', 'from', 'requestId']);
    expect(JSON.stringify(res.json)).not.toMatch(/count|total|length|num/i);
  });

  test('REQ-03 AC-3: 해시 일치 사용자만 후보, 나 자신·이미 친구는 상태 표시', async () => {
    const h = (phone: string) => hashPhone(normalizePhoneE164(phone)!);
    await prisma.user.update({ where: { id: 'usr_me' }, data: { phoneHash: h('010-9999-0000') } });
    await sendRequest('usr_me', 'usr_seoyeon', 'contacts'); // 서연은 번호가 없어 후보에 안 나온다
    await prisma.user.update({ where: { id: 'usr_seoyeon' }, data: { phoneHash: h('010-1111-0009') } });
    as('usr_me');
    const res = await callRoute<ContactMatchResult>(contactsPOST, '/api/contacts/match', {
      body: {
        phoneHashes: [
          h('010-1111-0001'), // 민수: 친구
          h('+82 10-1111-0002'), // 도윤: 관계 없음
          h('01011110003'), // 하나: 나에게 요청 보냄
          h('010-1111-0009'), // 서연: 내가 요청 보냄
          h('010-9999-0000'), // 나 자신: 제외
          h('010-5555-5555'), // 가입자 아님
          'not-a-hash',
        ],
      },
    });
    expect(res.json.data?.candidates).toEqual([
      { userId: 'usr_doyun', name: '도윤', relation: 'none' },
      { userId: 'usr_minsu', name: '민수', relation: 'friend' },
      { userId: 'usr_seoyeon', name: '서연', relation: 'requested' },
      { userId: 'usr_hana', name: '하나', relation: 'incoming_request' },
    ]);
    // 해시를 어디에도 저장하지 않는다(사용자 행의 기존 해시 외)
    expect(await prisma.event.count()).toBe(0);

    const tooMany = await callRoute(contactsPOST, '/api/contacts/match', { body: { phoneHashes: Array(501).fill(h('010-1111-0001')) } });
    expect([tooMany.status, tooMany.json.error?.code]).toEqual([400, 'TOO_MANY_CONTACTS']);
    const empty = await callRoute<ContactMatchResult>(contactsPOST, '/api/contacts/match', { body: { phoneHashes: [] } });
    expect(empty.json.data).toEqual({ candidates: [] });
  });

  test('REQ-03 AC-6: 아이디 검색 API가 없다(라우트 목록 검사)', () => {
    const root = path.resolve(process.cwd(), 'src/app/api');
    const routes: string[] = [];
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const full = path.join(dir, name);
        if (statSync(full).isDirectory()) walk(full);
        else if (/^route\.(ts|tsx|js)$/.test(name)) routes.push(path.relative(root, dir).split(path.sep).join('/'));
      }
    };
    walk(root);
    // 검색 라우트는 영수증 실패 뒤 장소 검색 하나뿐. 사용자·아이디·핸들을 찾는 라우트가 없다
    expect(routes.filter((r) => /search|lookup|find/i.test(r))).toEqual(['places/search']);
    expect(routes.filter((r) => /^users?(\/|$)|handle|username|nickname/i.test(r))).toEqual([]);
    expect(routes.filter((r) => /^friend|^invites|^contacts|^onboarding/.test(r)).sort()).toEqual([
      'contacts/match',
      'friend-requests',
      'friend-requests/[requestId]/accept',
      'friends',
      'friends/[userId]', // 맞팔 친구 관계 해제(DELETE, 검색 아님)
      'friends/[userId]/places', // M5 친구 지도(맞팔 친구 id로만 조회, 검색 아님)
      'invites/[code]',
      'invites/[code]/accept',
      'invites/me',
      'onboarding/complete',
    ]);
  });

  test('REQ-05 AC-3: dg_ref=share로 가입 완료 시 signup_completed ref=share 1회', async () => {
    await newUser('usr_new', '새친구');
    await onboarding('usr_new', {
      dg_ref: refCookie({ ref: 'share', handle: 'h_j7e2u', utm_source: 'share', utm_medium: 'link', utm_campaign: 'sl_7d2p' }),
      dg_anon: 'anon_abc',
    });
    const evts = await eventsByName('signup_completed');
    expect(evts).toHaveLength(1);
    expect(evts[0].props).toEqual({
      user_id: 'usr_new',
      ref: 'share',
      utm_source: 'share',
      utm_medium: 'link',
      utm_campaign: 'sl_7d2p',
      anon_id: 'anon_abc',
    });
    expect(evts[0].anonId).toBe('anon_abc');
    const u = await prisma.user.findUniqueOrThrow({ where: { id: 'usr_new' } });
    expect(u.signupRef).toBe('share');
    expect(u.onboardedAt).not.toBeNull();
  });

  test('M2: onboarding/complete 재호출 시 signup_completed 중복 없음', async () => {
    await newUser('usr_new', '새친구');
    const cookies = { dg_ref: refCookie({ ref: 'invite', code: 'iv_k3m9', utm_source: 'invite', utm_medium: 'link', utm_campaign: 'iv_k3m9' }) };
    const first = await onboarding('usr_new', cookies);
    const second = await onboarding('usr_new', cookies);
    expect(first.json.data).toEqual({
      firstTime: true,
      ref: 'invite',
      suggestion: { type: 'invite', inviteCode: 'iv_k3m9', user: { userId: 'usr_minsu', name: '민수' } },
    });
    expect(second.json.data).toEqual({ ...first.json.data, firstTime: false });
    expect(await eventsByName('signup_completed')).toHaveLength(1);

    // 제안을 1탭해 친구가 되면 다음 호출부터 제안이 없다
    await acceptInvite('usr_new', 'iv_k3m9');
    expect((await onboarding('usr_new', cookies)).json.data?.suggestion).toBeNull();
  });

  test('M2: 일반 가입·잘못된 쿠키는 ref=organic, 제안 없음 / 기존 회원은 firstTime false', async () => {
    await newUser('usr_new', '새친구');
    const res = await onboarding('usr_new', { dg_ref: 'garbage' });
    expect(res.json.data).toEqual({ firstTime: true, ref: 'organic', suggestion: null });
    expect((await eventsByName('signup_completed'))[0].props).toMatchObject({ ref: 'organic', utm_source: null, anon_id: null });

    // 시드 사용자(이미 가입)는 이벤트 없음. 이미 친구인 링크 주인은 제안하지 않는다
    const me = await onboarding('usr_me', { dg_ref: refCookie({ ref: 'share', handle: 'h_j7e2u' }) });
    expect(me.json.data).toEqual({ firstTime: false, ref: 'organic', suggestion: null });
    // 기존 회원이 친구 아닌 사람의 초대 링크로 들어오면 제안이 있다(Q-11)
    const doyun = await onboarding('usr_doyun', { dg_ref: refCookie({ ref: 'invite', code: 'iv_me001' }) });
    expect(doyun.json.data?.suggestion).toEqual({ type: 'invite', inviteCode: 'iv_me001', user: { userId: 'usr_me', name: '나' } });
    expect(await eventsByName('signup_completed')).toHaveLength(1);
  });

  test('M2: 로그인하지 않으면 친구 API는 401', async () => {
    as(null);
    for (const [h, url] of [
      [friendsGET, '/api/friends'],
      [myInviteGET, '/api/invites/me'],
    ] as const) {
      const r = await callRoute(h, url);
      expect([r.status, r.json.error?.code]).toEqual([401, 'UNAUTHENTICATED']);
    }
    const r = await callRoute(onboardingPOST, '/api/onboarding/complete', { method: 'POST', body: {} });
    expect(r.status).toBe(401);
  });
});
