// DELETE /api/collections/{collectionId}/items/{placeId} (REQ-09 AC-1)
import { ok, withAuth } from '@/lib/api';
import { removeCollectionItem } from '@/server/services/collections';
import type { CollectionItemRemoveResult } from '@/types/api';

export const DELETE = withAuth<{ collectionId: string; placeId: string }>(async ({ userId, params }) =>
  ok<CollectionItemRemoveResult>(await removeCollectionItem(userId, params.collectionId, params.placeId)),
);
