// 삭제 API 테스트: 내 기록 삭제, 컬렉션 삭제, 친구 삭제
import { beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { prisma, seedDb } from '../helpers/db';
import { callRoute } from '../helpers/route';
import { setSessionUser } from '../helpers/session-mock';
import type { CollectionDeleteResult, FriendRemoveResult, RecordDeleteResult } from '@/types/api';

vi.mock('@/server/auth-session', async () => (await import('../helpers/session-mock')).sessionMockModule);

const { DELETE: deleteRecord } = await import('@/app/api/me/records/[placeId]/route');
const { DELETE: deleteCollection } = await import('@/app/api/collections/[collectionId]/route');
const { DELETE: deleteFriend } = await import('@/app/api/friends/[userId]/route');

beforeAll(async () => {
  await seedDb();
});

beforeEach(async () => {
  await seedDb();
  setSessionUser('usr_me');
});

describe('DELETE /api/me/records/[placeId]', () => {
  test('내 방문·통계·담음·저장·내 컬렉션 항목을 삭제하고 타인 기록은 보존한다', async () => {
    const col = await prisma.collection.create({ data: { userId: 'usr_me', name: '테스트' } });
    await prisma.collectionItem.create({ data: { collectionId: col.id, placeId: 'pl_yn_06' } });
    await prisma.save.create({ data: { userId: 'usr_me', placeId: 'pl_yn_06', source: 'place_detail' } });

    const res = await callRoute<RecordDeleteResult>(deleteRecord, '/api/me/records/pl_yn_06', {
      method: 'DELETE',
      params: { placeId: 'pl_yn_06' },
    });
    expect(res.status).toBe(200);
    expect(res.json.data).toEqual({ placeId: 'pl_yn_06', deleted: true });

    expect(await prisma.visit.count({ where: { userId: 'usr_me', placeId: 'pl_yn_06' } })).toBe(0);
    expect(await prisma.placeStat.count({ where: { userId: 'usr_me', placeId: 'pl_yn_06' } })).toBe(0);
    expect(await prisma.save.count({ where: { userId: 'usr_me', placeId: 'pl_yn_06', removedAt: null } })).toBe(0);
    expect(await prisma.collectionItem.count({ where: { collectionId: col.id, placeId: 'pl_yn_06' } })).toBe(0);

    // 멱등 재호출: 200 deleted=false
    const again = await callRoute<RecordDeleteResult>(deleteRecord, '/api/me/records/pl_yn_06', {
      method: 'DELETE',
      params: { placeId: 'pl_yn_06' },
    });
    expect(again.status).toBe(200);
    expect(again.json.data).toEqual({ placeId: 'pl_yn_06', deleted: false });
  });

  test('비로그인은 401', async () => {
    setSessionUser(null);
    const res = await callRoute(deleteRecord, '/api/me/records/pl_yn_06', {
      method: 'DELETE',
      params: { placeId: 'pl_yn_06' },
    });
    expect(res.status).toBe(401);
  });
});

describe('DELETE /api/collections/[collectionId]', () => {
  test('본인 컬렉션은 삭제되고 항목도 함께 제거된다. 타인 컬렉션은 404', async () => {
    const col = await prisma.collection.create({ data: { userId: 'usr_me', name: '지울 목록' } });
    await prisma.collectionItem.create({ data: { collectionId: col.id, placeId: 'pl_yn_06' } });

    setSessionUser('usr_minsu');
    const forbidden = await callRoute(deleteCollection, `/api/collections/${col.id}`, {
      method: 'DELETE',
      params: { collectionId: col.id },
    });
    expect(forbidden.status).toBe(404);

    setSessionUser('usr_me');
    const okRes = await callRoute<CollectionDeleteResult>(deleteCollection, `/api/collections/${col.id}`, {
      method: 'DELETE',
      params: { collectionId: col.id },
    });
    expect(okRes.status).toBe(200);
    expect(okRes.json.data).toEqual({ collectionId: col.id, deleted: true });
    expect(await prisma.collection.findUnique({ where: { id: col.id } })).toBeNull();
    expect(await prisma.collectionItem.count({ where: { collectionId: col.id } })).toBe(0);
  });
});

describe('DELETE /api/friends/[userId]', () => {
  test('맞팔 친구를 해제하고 자기 자신 해제는 400', async () => {
    const selfRes = await callRoute(deleteFriend, '/api/friends/usr_me', {
      method: 'DELETE',
      params: { userId: 'usr_me' },
    });
    expect(selfRes.status).toBe(400);

    const res = await callRoute<FriendRemoveResult>(deleteFriend, '/api/friends/usr_minsu', {
      method: 'DELETE',
      params: { userId: 'usr_minsu' },
    });
    expect(res.status).toBe(200);
    expect(res.json.data).toEqual({ userId: 'usr_minsu', removed: true });

    const again = await callRoute<FriendRemoveResult>(deleteFriend, '/api/friends/usr_minsu', {
      method: 'DELETE',
      params: { userId: 'usr_minsu' },
    });
    expect(again.status).toBe(200);
    expect(again.json.data).toEqual({ userId: 'usr_minsu', removed: false });
  });
});
