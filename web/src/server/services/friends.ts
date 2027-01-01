// REQ-03 친구 연결: 친구 목록·맞팔 요청·수락. 친구 수·요청 수는 어떤 응답에도 넣지 않는다(REQ-03 AC-4, C-5).
// friend_connected는 맞팔이 성립하는 순간에만 1회 기록한다(REQ-03 AC-5). 요청만으로는 기록하지 않는다.
// '나중에'(Q-10)는 서버 상태를 바꾸지 않으므로 API가 없다. 아이디 검색 API도 없다(REQ-03 AC-6, D-10).
import { ApiFailure } from '@/lib/api-error';
import { track } from '@/lib/track';
import { compareByName, friendPair } from '@/domain/friends';
import { visibleToFriend } from '@/domain/privacy';
import { prisma, type Tx } from '@/server/db';
import type {
  FriendAcceptResult,
  FriendChannel,
  FriendRemoveResult,
  FriendRequestCreate,
  FriendRequestResult,
  FriendsResult,
  UserRef,
} from '@/types/api';

type TrackCtx = { anonId?: string | null; sessionId?: string | null };

export async function areFriends(db: Tx, a: string, b: string): Promise<boolean> {
  const row = await db.friendship.findUnique({ where: { userLowId_userHighId: friendPair(a, b) }, select: { id: true } });
  return row !== null;
}

/** 내 맞팔 친구 id 목록 */
export async function friendIdsOf(db: Tx, userId: string): Promise<string[]> {
  const rows = await db.friendship.findMany({
    where: { OR: [{ userLowId: userId }, { userHighId: userId }] },
    select: { userLowId: true, userHighId: true },
  });
  return rows.map((r) => (r.userLowId === userId ? r.userHighId : r.userLowId));
}

/**
 * 맞팔을 성립시킨다. 이미 친구면 아무것도 하지 않고 false.
 * 두 사람 사이에 남은 pending 요청은 accepted로 정리한다(요청함에 남지 않게).
 * actorId = 성립시킨 사람(피초대자·수락자), otherId = 상대.
 */
export async function connectFriends(
  tx: Tx,
  actorId: string,
  otherId: string,
  channel: FriendChannel,
  trackCtx: TrackCtx = {},
): Promise<boolean> {
  if (await areFriends(tx, actorId, otherId)) return false;
  await tx.friendship.create({ data: { ...friendPair(actorId, otherId), channel } });
  await tx.friendRequest.updateMany({
    where: {
      status: 'pending',
      OR: [
        { fromUserId: actorId, toUserId: otherId },
        { fromUserId: otherId, toUserId: actorId },
      ],
    },
    data: { status: 'accepted', respondedAt: new Date() },
  });
  await track('friend_connected', { user_id: actorId, friend_id: otherId, channel }, { userId: actorId, ...trackCtx }, tx);
  return true;
}

/**
 * 나에게 기록이 보이는 맞팔 친구 id(REQ-06 AC-3·AC-6). 나만 보기 친구는 빠진다.
 * 친구 목록(S-06)이 아니라 지역 목록·장소 상세·친구 지도처럼 '기록'을 보여 줄 때 쓴다.
 */
export async function visibleFriendIdsOf(db: Tx, userId: string): Promise<string[]> {
  const ids = await friendIdsOf(db, userId);
  if (ids.length === 0) return [];
  const users = await db.user.findMany({ where: { id: { in: ids } }, select: { id: true, visibility: true } });
  return users.filter((u) => visibleToFriend(true, u.visibility)).map((u) => u.id);
}

export async function listFriends(userId: string, db: Tx = prisma): Promise<FriendsResult> {
  const [meUser, ids, pending, outgoing] = await Promise.all([
    db.user.findUnique({ where: { id: userId }, select: { id: true, name: true, handle: true, image: true } }),
    friendIdsOf(db, userId),
    db.friendRequest.findMany({
      where: { toUserId: userId, status: 'pending' },
      include: { fromUser: { select: { id: true, name: true, handle: true, image: true } } },
      orderBy: { createdAt: 'desc' },
    }),
    db.friendRequest.findMany({
      where: { fromUserId: userId, status: 'pending' },
      include: { toUser: { select: { id: true, name: true, handle: true, image: true } } },
      orderBy: { createdAt: 'desc' },
    }),
  ]);

  const users = ids.length
    ? await db.user.findMany({ where: { id: { in: ids } }, select: { id: true, name: true, handle: true, image: true } })
    : [];
  const friends: UserRef[] = users
    .map((u) => ({
      userId: u.id,
      name: u.name,
      handle: u.handle,
      ...(u.image ? { image: u.image } : {}),
    }))
    .sort(compareByName);

  return {
    ...(meUser
      ? {
          me: {
            userId: meUser.id,
            name: meUser.name,
            handle: meUser.handle,
            ...(meUser.image ? { image: meUser.image } : {}),
          },
        }
      : {}),
    friends,
    incomingRequests: pending.map((r) => ({
      requestId: r.id,
      from: {
        userId: r.fromUser.id,
        name: r.fromUser.name,
        handle: r.fromUser.handle,
        ...(r.fromUser.image ? { image: r.fromUser.image } : {}),
      },
      channel: r.channel as 'contacts' | 'request',
    })),
    outgoingRequests: outgoing.map((r) => ({
      requestId: r.id,
      to: {
        userId: r.toUser.id,
        name: r.toUser.name,
        handle: r.toUser.handle,
        ...(r.toUser.image ? { image: r.toUser.image } : {}),
      },
      channel: r.channel as 'contacts' | 'request',
    })),
  };
}

export async function createFriendRequest(userId: string, body: unknown, db = prisma): Promise<FriendRequestResult> {
  const b = (typeof body === 'object' && body !== null ? body : {}) as Partial<FriendRequestCreate>;
  if (typeof b.toUserId !== 'string' || !b.toUserId || (b.channel !== 'contacts' && b.channel !== 'request')) {
    throw new ApiFailure(400, 'VALIDATION_ERROR', 'toUserId and channel(contacts|request) are required');
  }
  const toUserId = b.toUserId;
  if (toUserId === userId) throw new ApiFailure(400, 'CANNOT_REQUEST_SELF', 'cannot request self');

  return db.$transaction(async (tx) => {
    const target = await tx.user.findUnique({ where: { id: toUserId }, select: { id: true } });
    if (!target) throw new ApiFailure(404, 'NOT_FOUND', 'user not found');
    if (await areFriends(tx, userId, toUserId)) throw new ApiFailure(409, 'ALREADY_FRIENDS', 'already friends');

    // 상대가 이미 나에게 보낸 요청이 있으면 새 요청 대신 그 요청 수락을 안내한다(계약 비고)
    const reverse = await tx.friendRequest.findUnique({
      where: { fromUserId_toUserId: { fromUserId: toUserId, toUserId: userId } },
    });
    if (reverse?.status === 'pending') throw new ApiFailure(409, 'REQUEST_EXISTS', 'incoming request exists');

    const existing = await tx.friendRequest.findUnique({
      where: { fromUserId_toUserId: { fromUserId: userId, toUserId } },
    });
    if (existing?.status === 'pending') throw new ApiFailure(409, 'REQUEST_EXISTS', 'request already sent');
    if (existing) {
      // 예전에 수락됐지만 지금은 친구가 아닌 경우(Phase 2 친구 끊기 대비): 같은 행을 다시 pending으로
      const again = await tx.friendRequest.update({
        where: { id: existing.id },
        data: { status: 'pending', channel: b.channel, respondedAt: null, createdAt: new Date() },
      });
      return { requestId: again.id, status: 'pending' as const };
    }
    const created = await tx.friendRequest.create({
      data: { fromUserId: userId, toUserId, channel: b.channel as string, status: 'pending' },
    });
    return { requestId: created.id, status: 'pending' as const };
  });
}

export async function acceptFriendRequest(
  userId: string,
  requestId: string,
  trackCtx: TrackCtx = {},
  db = prisma,
): Promise<FriendAcceptResult> {
  return db.$transaction(async (tx) => {
    const req = await tx.friendRequest.findUnique({
      where: { id: requestId },
      include: { fromUser: { select: { id: true, name: true } } },
    });
    if (!req) throw new ApiFailure(404, 'NOT_FOUND', 'request not found');
    if (req.toUserId !== userId) throw new ApiFailure(403, 'FORBIDDEN', 'not your request');
    if (req.status === 'accepted') throw new ApiFailure(409, 'ALREADY_ACCEPTED', 'already accepted');

    const channel = req.channel as 'contacts' | 'request';
    // 성립과 요청 상태 변경을 한 트랜잭션에서(계약 비고). connectFriends가 이 요청도 accepted로 바꾼다
    const connected = await connectFriends(tx, userId, req.fromUserId, channel, trackCtx);
    if (!connected) {
      await tx.friendRequest.update({ where: { id: req.id }, data: { status: 'accepted', respondedAt: new Date() } });
    }
    return { friend: { userId: req.fromUser.id, name: req.fromUser.name }, channel };
  });
}

export async function removeFriend(userId: string, friendUserId: string, db = prisma): Promise<FriendRemoveResult> {
  if (!friendUserId || friendUserId === userId) {
    throw new ApiFailure(400, 'VALIDATION_ERROR', 'invalid friend userId');
  }
  const r = await db.friendship.deleteMany({ where: friendPair(userId, friendUserId) });
  return { userId: friendUserId, removed: r.count > 0 };
}
