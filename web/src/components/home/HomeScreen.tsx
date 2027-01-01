'use client';
// S-01 홈(모바일 전용): 상단 원형 계정 아이콘 → 폴더 탭(사용자 컬렉션) → 3열 원형 가게 그리드(스크롤).
import { useEffect, useState } from 'react';
import type { OntologyGraph } from '@/domain/ontology';
import { getMutationVersion } from '@/lib/mutation-sync';
import { useApiQuery } from '@/lib/use-api-query';
import type { CollectionsResult } from '@/types/api';
import { MobileHomeView } from './MobileHomeView';

export const LAST_AREA_KEY = 'dg_last_area';

export function HomeScreen({
  userName = null,
  userHandle = null,
  userBio = null,
  userImage = null,
  initialGraph,
  initialCollections,
}: {
  userName?: string | null;
  userHandle?: string | null;
  userBio?: string | null;
  userImage?: string | null;
  initialGraph?: OntologyGraph;
  initialCollections?: CollectionsResult;
} = {}) {
  const [mountMutation] = useState(() => getMutationVersion());
  const [version, setVersion] = useState(0);
  const q = useApiQuery<OntologyGraph>(`/api/network?v=${version}&m=${mountMutation}`, {
    initialData: initialGraph,
    revalidateOnMount: mountMutation > 0,
  });
  const activeGraph = q.status === 'success' ? q.data : null;

  useEffect(() => {
    const onRecorded = () => setVersion((v) => v + 1);
    window.addEventListener('dg:checkin-recorded', onRecorded);
    return () => window.removeEventListener('dg:checkin-recorded', onRecorded);
  }, []);

  return (
    <section>
      <MobileHomeView
        userName={userName}
        userHandle={userHandle}
        userBio={userBio}
        userImage={userImage}
        initialCollections={initialCollections}
        graph={activeGraph}
        graphStatus={q.status}
        graphErrorKind={q.status === 'error' ? q.kind : undefined}
        onRetryGraph={q.retry}
      />
    </section>
  );
}
