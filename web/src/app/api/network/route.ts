// GET /api/network — 온톨로지 기반 맛집 관계 네트워크 그래프(개체·범주·속성·관계) 반환
import { ok, withAuth } from '@/lib/api';
import { getOntologyNetwork } from '@/server/services/network';
import type { OntologyGraph } from '@/domain/ontology';

export const GET = withAuth(async ({ userId }) => ok<OntologyGraph>(await getOntologyNetwork(userId)));
