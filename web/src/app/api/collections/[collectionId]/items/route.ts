// POST /api/collections/{collectionId}/items (REQ-09 AC-1·AC-2)
import { ok, readJson, withAuth } from '@/lib/api';
import { addCollectionItem } from '@/server/services/collections';
import type { CollectionItemAddResult } from '@/types/api';

export const POST = withAuth<{ collectionId: string }>(async ({ req, userId, params }) =>
  ok<CollectionItemAddResult>(await addCollectionItem(userId, params.collectionId, await readJson(req))),
);
