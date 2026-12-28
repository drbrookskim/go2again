// GET · DELETE /api/collections/{collectionId} (REQ-09 AC-1·AC-3) — 남의 컬렉션은 404
import { ok, withAuth } from '@/lib/api';
import { deleteCollection, getCollection } from '@/server/services/collections';
import type { CollectionDeleteResult, CollectionDetailResult } from '@/types/api';

export const GET = withAuth<{ collectionId: string }>(async ({ userId, params }) =>
  ok<CollectionDetailResult>(await getCollection(userId, params.collectionId)),
);

export const DELETE = withAuth<{ collectionId: string }>(async ({ userId, params }) =>
  ok<CollectionDeleteResult>(await deleteCollection(userId, params.collectionId)),
);
