// /m/[handle] 페이지 데이터(S-07, REQ-05 AC-1~AC-4, EX-10, TD-18). 공개 API 없이 서버 컴포넌트가 직접 부른다.
// 링크 공개(link)일 때만 open. friends·private·없는 handle은 구분하지 않고 closed(owner null, items []).
// handle이 실제 사용자이면 state와 무관하게 share_link_opened를 렌더 때 1회 기록한다(K-05 분모).
// dg_ref 쿠키(ref=share)는 미들웨어가 같은 요청에서 쓴다. 미인증·보류 수치는 담지 않는다(D-15-a, Q-15).
import { track } from '@/lib/track';
import { openableByLink } from '@/domain/privacy';
import { prisma } from '@/server/db';
import { myPlacesOf } from './friend-map';
import type { PublicMapView } from '@/types/api';

export type PublicMapViewer = {
  /** 로그인한 회원이면 userId, 비회원이면 null */
  userId: string | null;
  /** dg_anon 쿠키 */
  anonId: string | null;
  /** 링크의 utm 그대로(REQ-05 AC-2) */
  utm: { utm_source: string | null; utm_medium: string | null; utm_campaign: string | null };
  sessionId?: string | null;
};

const CLOSED: Omit<PublicMapView, 'viewerIsMember'> = { state: 'closed', owner: null, items: [] };

function utmValue(v: unknown): string | null {
  if (Array.isArray(v)) v = v[0];
  return typeof v === 'string' && v.length > 0 && v.length <= 100 ? v : null;
}

/** 페이지 searchParams에서 utm 3종을 뽑는다 */
export function utmFromSearchParams(sp: Record<string, string | string[] | undefined>): PublicMapViewer['utm'] {
  return { utm_source: utmValue(sp.utm_source), utm_medium: utmValue(sp.utm_medium), utm_campaign: utmValue(sp.utm_campaign) };
}

export async function getPublicMap(handle: string, viewer: PublicMapViewer, db = prisma): Promise<PublicMapView> {
  const viewerIsMember = viewer.userId !== null;
  const owner = /^[A-Za-z0-9_-]{1,64}$/.test(handle)
    ? await db.user.findUnique({ where: { handle }, select: { id: true, name: true, visibility: true } })
    : null;
  if (!owner) return { ...CLOSED, viewerIsMember };

  await track(
    'share_link_opened',
    {
      link_owner_id: owner.id,
      anon_id: viewer.anonId,
      is_member: viewerIsMember,
      utm_source: viewer.utm.utm_source,
      utm_medium: viewer.utm.utm_medium,
      utm_campaign: viewer.utm.utm_campaign,
    },
    { userId: viewer.userId, anonId: viewer.anonId, sessionId: viewer.sessionId ?? null },
    db,
  );

  if (!openableByLink(owner.visibility)) return { ...CLOSED, viewerIsMember };
  return {
    state: 'open',
    owner: { userId: owner.id, name: owner.name },
    items: await myPlacesOf(owner.id, db),
    viewerIsMember,
  };
}
