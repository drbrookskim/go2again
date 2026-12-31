// 미들웨어: ① dg_anon·dg_device 쿠키 발급(TD-08, TD-09) ② (app) 화면 인증 가드(미로그인 → /welcome)
// ③ /invite/{code}·/m/{handle} 진입 때 dg_ref 쿠키 기록(TD-10, REQ-05 AC-3, REQ-03 AC-1·AC-7).
// API는 여기서 막지 않는다(각 Route Handler가 401 UNAUTHENTICATED를 돌려준다, C-2).
import NextAuth from 'next-auth';
import { NextResponse } from 'next/server';
import { authConfig } from './auth.config';
import { REF_COOKIE_MAX_AGE_S, parseRefCookie, refFromUrl, shouldWriteRef } from './lib/ref-cookie';

const { auth } = NextAuth(authConfig);

const ONE_YEAR_S = 60 * 60 * 24 * 365;
const COOKIE_ANON = 'dg_anon';
const COOKIE_DEVICE = 'dg_device';
const COOKIE_REF = 'dg_ref';

function isOnboardingPath(pathname: string): boolean {
  return pathname === '/onboarding' || pathname.startsWith('/onboarding/');
}

export default auth((req) => {
  const { pathname, search } = req.nextUrl;

  const issued: Record<string, string> = {};
  if (!req.cookies.get(COOKIE_ANON)) issued[COOKIE_ANON] = `anon_${crypto.randomUUID()}`;
  if (!req.cookies.get(COOKIE_DEVICE)) issued[COOKIE_DEVICE] = `dev_${crypto.randomUUID()}`;

  let res: NextResponse;
  // (app) 각 메뉴 페이지는 미로그인 시에도 페이지를 열고 AppLayout에서 '로그인이 필요해요' 안내를 보여 준다.
  // /onboarding만 로그인 완료 후 진입 경로이므로 미로그인 시 /welcome으로 보낸다.
  if (isOnboardingPath(pathname) && !req.auth?.user) {
    const url = req.nextUrl.clone();
    url.pathname = '/welcome';
    url.search = '';
    url.searchParams.set('next', `${pathname}${search}`);
    res = NextResponse.redirect(url);
  } else {
    // 같은 요청의 Route Handler·서버 컴포넌트가 새 쿠키와 경로를 읽을 수 있게 요청 헤더에 넣는다
    const headers = new Headers(req.headers);
    headers.set('x-pathname', pathname);
    const extra = Object.entries(issued)
      .map(([k, v]) => `${k}=${v}`)
      .join('; ');
    if (extra) {
      const prev = headers.get('cookie');
      headers.set('cookie', prev ? `${prev}; ${extra}` : extra);
    }
    res = NextResponse.next({ request: { headers } });
  }

  for (const [name, value] of Object.entries(issued)) {
    res.cookies.set(name, value, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: ONE_YEAR_S,
    });
  }
  // 가입 경로 기록. 서버 컴포넌트는 쿠키를 쓸 수 없어 여기서 쓴다. 값은 Next가 URL 인코딩한다
  // 귀속 규칙(O-M2-2): invite가 이미 있으면 share로 덮지 않는다
  const ref = refFromUrl(pathname, req.nextUrl.searchParams);
  if (ref && shouldWriteRef(parseRefCookie(req.cookies.get(COOKIE_REF)?.value), ref)) {
    res.cookies.set(COOKIE_REF, JSON.stringify(ref), {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: REF_COOKIE_MAX_AGE_S,
    });
  }
  return res;
});

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|jpeg|svg|webp|ico)$).*)'],
};
