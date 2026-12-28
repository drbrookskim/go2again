// dg_ref 쿠키(TD-10): 초대 링크·공유 링크로 들어온 경로를 가입 완료(POST /api/onboarding/complete)까지 들고 간다.
// 서버 컴포넌트는 쿠키를 쓸 수 없어서 미들웨어가 /invite/{code}·/m/{handle} 요청 때 기록한다. 엣지 안전(순수 함수).
export const REF_COOKIE_MAX_AGE_S = 60 * 60 * 24 * 30;

export type RefCookie =
  | { ref: 'invite'; code: string; utm_source: string | null; utm_medium: string | null; utm_campaign: string | null }
  | { ref: 'share'; handle: string; utm_source: string | null; utm_medium: string | null; utm_campaign: string | null };

const TOKEN_RE = /^[A-Za-z0-9_-]{1,64}$/;

function utm(v: unknown): string | null {
  return typeof v === 'string' && v.length > 0 && v.length <= 100 ? v : null;
}

/** 경로가 초대·공유 링크면 쿠키 값을 만든다. 아니면 null */
export function refFromUrl(pathname: string, searchParams: URLSearchParams): RefCookie | null {
  const utms = {
    utm_source: utm(searchParams.get('utm_source')),
    utm_medium: utm(searchParams.get('utm_medium')),
    utm_campaign: utm(searchParams.get('utm_campaign')),
  };
  const invite = /^\/invite\/([^/]+)\/?$/.exec(pathname);
  if (invite && TOKEN_RE.test(invite[1])) return { ref: 'invite', code: invite[1], ...utms };
  const share = /^\/m\/([^/]+)\/?$/.exec(pathname);
  if (share && TOKEN_RE.test(share[1])) return { ref: 'share', handle: share[1], ...utms };
  return null;
}

/** 쿠키 값(JSON 문자열, Next가 URL 인코딩해 저장)을 검증해 읽는다. 형식이 틀리면 null */
export function parseRefCookie(raw: string | null | undefined): RefCookie | null {
  if (!raw) return null;
  let v: unknown;
  try {
    v = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof v !== 'object' || v === null) return null;
  const o = v as Record<string, unknown>;
  const utms = { utm_source: utm(o.utm_source), utm_medium: utm(o.utm_medium), utm_campaign: utm(o.utm_campaign) };
  if (o.ref === 'invite' && typeof o.code === 'string' && TOKEN_RE.test(o.code)) return { ref: 'invite', code: o.code, ...utms };
  if (o.ref === 'share' && typeof o.handle === 'string' && TOKEN_RE.test(o.handle)) return { ref: 'share', handle: o.handle, ...utms };
  return null;
}

/**
 * 귀속 규칙(O-M2-2): 이미 invite 값이 있으면 이후 share 진입으로 덮지 않는다.
 * share는 share로만 덮고, invite는 언제나 최신 invite로 덮는다.
 */
export function shouldWriteRef(existing: RefCookie | null, next: RefCookie): boolean {
  if (existing?.ref === 'invite' && next.ref === 'share') return false;
  return true;
}
