// GET·POST /api/collections (REQ-09 AC-1·AC-3) — 내 컬렉션만, 공개 범위 필드 없음
import { ok, readJson, withAuth } from '@/lib/api';
import { createCollection, listCollections } from '@/server/services/collections';
import type { CollectionSummary, CollectionsResult } from '@/types/api';

export const GET = withAuth(async ({ userId }) => ok<CollectionsResult>(await listCollections(userId)));
export const POST = withAuth(async ({ req, userId }) => ok<CollectionSummary>(await createCollection(userId, await readJson(req))));
