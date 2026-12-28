// REQ-09 컬렉션: 나만 봄(공개 범위 필드 없음, AC-3). 이름 1~20자(Q-09). 컬렉션은 승격과 무관하다(AC-2).
// 남의 컬렉션은 존재를 드러내지 않고 404 NOT_FOUND.
import { ApiFailure } from '@/lib/api-error';
import { COLLECTION_NAME_MAX_LENGTH } from '@/domain/constants';
import { toPlaceSummary } from '@/server/adapters/place-provider';
import { prisma } from '@/server/db';
import { isInMyRecords } from './records';
import type {
  CollectionDeleteResult,
  CollectionDetailResult,
  CollectionItemAddResult,
  CollectionItemRemoveResult,
  CollectionSummary,
  CollectionsResult,
} from '@/types/api';

export function normalizeCollectionName(input: unknown): string {
  if (typeof input !== 'string') throw new ApiFailure(400, 'COLLECTION_NAME_INVALID', 'name is required');
  const name = input.replace(/[\r\n]+/g, ' ').trim();
  const len = [...name].length;
  if (len === 0 || len > COLLECTION_NAME_MAX_LENGTH) {
    throw new ApiFailure(400, 'COLLECTION_NAME_INVALID', 'name must be 1-20 characters');
  }
  return name;
}

async function ownCollection(userId: string, collectionId: string, db = prisma) {
  const c = await db.collection.findUnique({ where: { id: collectionId } });
  if (!c || c.userId !== userId) throw new ApiFailure(404, 'NOT_FOUND', 'collection not found');
  return c;
}

export async function listCollections(userId: string, db = prisma): Promise<CollectionsResult> {
  const rows = await db.collection.findMany({
    where: { userId },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    include: { _count: { select: { items: true } } },
  });
  return { items: rows.map((c) => ({ collectionId: c.id, name: c.name, placeCount: c._count.items })) };
}

export async function createCollection(userId: string, body: unknown, db = prisma): Promise<CollectionSummary> {
  const name = normalizeCollectionName((body as { name?: unknown } | null)?.name);
  const c = await db.collection.create({ data: { userId, name } });
  return { collectionId: c.id, name: c.name, placeCount: 0 };
}

export async function getCollection(userId: string, collectionId: string, db = prisma): Promise<CollectionDetailResult> {
  const c = await ownCollection(userId, collectionId, db);
  const items = await db.collectionItem.findMany({
    where: { collectionId: c.id },
    include: { place: true },
    orderBy: [{ addedAt: 'desc' }, { placeId: 'asc' }],
  });
  const stats = await db.placeStat.findMany({
    where: { userId, placeId: { in: items.map((i) => i.placeId) } },
    select: { placeId: true, visitCount: true, lastVisitedAt: true },
  });
  const byPlace = new Map(stats.map((s) => [s.placeId, s]));
  return {
    collectionId: c.id,
    name: c.name,
    items: items.map((i) => {
      const s = byPlace.get(i.placeId);
      return {
        place: toPlaceSummary(i.place),
        visitCount: s?.visitCount ?? 0,
        lastVisitedAt: s?.lastVisitedAt ? s.lastVisitedAt.toISOString() : null,
      };
    }),
  };
}

export async function addCollectionItem(
  userId: string,
  collectionId: string,
  body: unknown,
  db = prisma,
): Promise<CollectionItemAddResult> {
  const c = await ownCollection(userId, collectionId, db);
  const placeId = (body as { placeId?: unknown } | null)?.placeId;
  if (typeof placeId !== 'string' || !placeId) throw new ApiFailure(400, 'VALIDATION_ERROR', 'placeId is required');
  if (!(await isInMyRecords(userId, placeId, db))) {
    throw new ApiFailure(400, 'PLACE_NOT_IN_RECORDS', 'place is not in my records');
  }
  const exists = await db.collectionItem.findUnique({ where: { collectionId_placeId: { collectionId: c.id, placeId } } });
  if (exists) return { collectionId: c.id, placeId, added: false };
  await db.collectionItem.create({ data: { collectionId: c.id, placeId } });
  return { collectionId: c.id, placeId, added: true };
}

export async function removeCollectionItem(
  userId: string,
  collectionId: string,
  placeId: string,
  db = prisma,
): Promise<CollectionItemRemoveResult> {
  const c = await ownCollection(userId, collectionId, db);
  const r = await db.collectionItem.deleteMany({ where: { collectionId: c.id, placeId } });
  return { collectionId: c.id, placeId, removed: r.count > 0 };
}

export async function deleteCollection(
  userId: string,
  collectionId: string,
  db = prisma,
): Promise<CollectionDeleteResult> {
  const c = await ownCollection(userId, collectionId, db);
  await db.collection.delete({ where: { id: c.id } });
  return { collectionId: c.id, deleted: true };
}
