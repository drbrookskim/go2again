// Route Handler 호출 도우미. 세션은 vi.mock('@/server/auth-session')으로 바꾼 setSessionUser로 정한다.
import { NextRequest } from 'next/server';

export type CallOptions = {
  method?: string;
  body?: unknown;
  headers?: Record<string, string>;
  cookies?: Record<string, string>;
  params?: Record<string, string>;
};

// ctx.params를 Promise<never>로 받으면 어떤 params 타입의 핸들러도 넘길 수 있다(매개변수 반공변성)
export async function callRoute<T = unknown>(
  handler: (req: NextRequest, ctx: { params: Promise<never> }) => Promise<Response>,
  url: string,
  opts: CallOptions = {},
): Promise<{ status: number; json: { data: T | null; error: { code: string; message: string } | null } }> {
  const headers = new Headers(opts.headers);
  if (opts.cookies) {
    headers.set(
      'cookie',
      Object.entries(opts.cookies)
        .map(([k, v]) => `${k}=${v}`)
        .join('; '),
    );
  }
  let body: BodyInit | undefined;
  if (opts.body !== undefined) {
    if (typeof opts.body === 'string' || opts.body instanceof FormData) {
      body = opts.body as BodyInit;
    } else {
      body = JSON.stringify(opts.body);
      headers.set('content-type', 'application/json');
    }
  }
  const req = new NextRequest(new URL(url, 'http://localhost:3000'), {
    method: opts.method ?? (body ? 'POST' : 'GET'),
    headers,
    body,
  });
  const res = await handler(req, { params: Promise.resolve(opts.params ?? {}) as Promise<never> });
  return { status: res.status, json: await res.json() };
}
