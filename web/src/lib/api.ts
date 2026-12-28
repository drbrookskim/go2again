// 서버 전용: Route Handler 응답 도우미(C-1 `{ data, error }`)와 인증 래퍼(C-2).
// 화면 코드는 이 파일을 가져오지 않는다(타입은 @/types/api).
import { NextResponse, type NextRequest } from 'next/server';
import type { ApiResponse, ErrorCode } from '@/types/api';
import { getSessionUserId } from '@/server/auth-session';
import { COOKIE_ANON, COOKIE_DEVICE, COOKIE_REF, HEADER_SESSION } from '@/domain/constants';
import { ApiFailure } from './api-error';

export { ApiFailure };

export function ok<T>(data: T, status = 200): NextResponse<ApiResponse<T>> {
  return NextResponse.json({ data, error: null }, { status });
}

export function fail(status: number, code: ErrorCode, message?: string): NextResponse<ApiResponse<never>> {
  return NextResponse.json({ data: null, error: { code, message: message ?? code } }, { status });
}

export type RequestMeta = {
  anonId: string | null;
  deviceId: string | null;
  sessionId: string | null;
  /** dg_ref 쿠키 원문(JSON). 해석은 src/lib/ref-cookie.ts parseRefCookie */
  refCookie: string | null;
};

/** 미들웨어가 발급한 쿠키와 X-Dasigam-Session 헤더(C-4) */
export function getRequestMeta(req: NextRequest | Request): RequestMeta {
  const cookieHeader = req.headers.get('cookie') ?? '';
  const cookies = new Map<string, string>();
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const raw = part.slice(idx + 1).trim();
    let value = raw;
    try {
      value = decodeURIComponent(raw);
    } catch {
      // 잘못 인코딩된 쿠키는 원문 그대로 둔다
    }
    cookies.set(part.slice(0, idx).trim(), value);
  }
  const sessionId = req.headers.get(HEADER_SESSION);
  return {
    anonId: cookies.get(COOKIE_ANON) ?? null,
    deviceId: cookies.get(COOKIE_DEVICE) ?? null,
    sessionId: sessionId && sessionId.length <= 128 ? sessionId : null,
    refCookie: cookies.get(COOKIE_REF) ?? null,
  };
}

/** JSON 본문 읽기. 형식 오류는 400 VALIDATION_ERROR */
export async function readJson(req: Request): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    throw new ApiFailure(400, 'VALIDATION_ERROR', 'invalid json body');
  }
}

type RouteCtx<P> = { params: Promise<P> };

export type HandlerArgs<P> = { req: NextRequest; params: P; meta: RequestMeta; userId: string | null };
export type AuthedHandlerArgs<P> = HandlerArgs<P> & { userId: string };

function toResponse(err: unknown): NextResponse {
  if (err instanceof ApiFailure) return fail(err.status, err.code, err.message);
  // 원시 요청 본문(좌표 포함 가능)을 로그에 남기지 않는다(REQ-06 AC-5). 오류 이름만 남긴다.
  console.error('[api] internal error:', err instanceof Error ? err.name : typeof err);
  return fail(500, 'INTERNAL_ERROR', '잠시 후 다시 시도해 주세요');
}

/** 인증 선택 라우트. userId는 세션이 없으면 null */
export function withApi<P = Record<string, never>>(
  handler: (args: HandlerArgs<P>) => Promise<Response>,
) {
  return async (req: NextRequest, ctx: RouteCtx<P>): Promise<Response> => {
    try {
      const params = (await ctx?.params) ?? ({} as P);
      const userId = await getSessionUserId();
      return await handler({ req, params, meta: getRequestMeta(req), userId });
    } catch (err) {
      return toResponse(err);
    }
  };
}

/** 로그인 필수 라우트. 세션이 없으면 401 UNAUTHENTICATED */
export function withAuth<P = Record<string, never>>(
  handler: (args: AuthedHandlerArgs<P>) => Promise<Response>,
) {
  return withApi<P>(async (args) => {
    if (!args.userId) throw new ApiFailure(401, 'UNAUTHENTICATED', 'login required');
    return handler({ ...args, userId: args.userId });
  });
}
