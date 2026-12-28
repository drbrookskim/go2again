// E2E 공용 도우미: dev 로그인, e2e.db 조회(계측 이벤트 확인용).
import { test as base, expect, type BrowserContext, type Page } from '@playwright/test';
import { PrismaClient } from '@prisma/client';
import { E2E_DATABASE_URL } from '../../playwright.config';

let client: PrismaClient | null = null;
/** 서버와 같은 e2e.db를 읽는다(원본 dev.db가 아님) */
export function db(): PrismaClient {
  if (!client) client = new PrismaClient({ datasources: { db: { url: E2E_DATABASE_URL } } });
  return client;
}

export type EventRow = { name: string; userId: string | null; anonId: string | null; props: Record<string, unknown>; createdAt: Date };

export async function events(name: string, since: Date): Promise<EventRow[]> {
  const rows = await db().event.findMany({ where: { name, createdAt: { gte: since } }, orderBy: { createdAt: 'asc' } });
  return rows.map((r) => ({ name: r.name, userId: r.userId, anonId: r.anonId, props: JSON.parse(r.props), createdAt: r.createdAt }));
}

/** 시드 사용자로 dev 로그인 */
export async function loginAs(page: Page, userId: string) {
  await page.goto('/login');
  await page.locator('form').filter({ hasText: userId }).getByRole('button').click();
  await page.waitForURL((u) => !u.pathname.startsWith('/login'));
}

/** 새 사용자로 dev 로그인(가입) */
export async function signUpAs(page: Page, name: string) {
  await expect(page).toHaveURL(/\/login/);
  await page.getByLabel('새 사용자 이름').fill(name);
  await page.getByRole('button', { name: '새 사용자로 시작' }).click();
}

/** React 하이드레이션 오류(#418·#423·#425 최소화 메시지 포함) */
export const isHydrationError = (text: string) => /Minified React error #(418|423|425)\b|#418|[Hh]ydrat/.test(text);

/** 콘솔 오류·페이지 예외를 모은다. 실패 여부는 test fixture가 정한다(QA-M6-L2). */
export type ConsoleIssue = { url: string; kind: 'console' | 'pageerror'; text: string };
export function watchConsole(context: BrowserContext, sink: ConsoleIssue[]) {
  const hook = (p: Page) => {
    p.on('console', (m) => {
      if (m.type() === 'error') sink.push({ url: p.url(), kind: 'console', text: m.text() });
    });
    p.on('pageerror', (e) => sink.push({ url: p.url(), kind: 'pageerror', text: e.message }));
  };
  context.pages().forEach(hook);
  context.on('page', hook);
}

/** 기본 context의 콘솔 오류를 자동 수집해 테스트 끝에 출력·주석으로 남기는 test */
export const test = base.extend<{ consoleIssues: ConsoleIssue[] }>({
  consoleIssues: [
    async ({ context }, use, info) => {
      const sink: ConsoleIssue[] = [];
      watchConsole(context, sink);
      await use(sink);
      // 리더 결정 QA-M6-L2: pageerror와 하이드레이션 오류는 테스트를 실패시키고, 그 밖의 console.error는 기록만 한다
      const fatal: string[] = [];
      for (const i of sink) {
        const hydration = isHydrationError(i.text);
        const isFatal = hydration || i.kind === 'pageerror';
        const line = `[e2e-console${hydration ? ' HYDRATION' : ''}${isFatal ? ' FATAL' : ''}] ${i.kind} ${i.url} :: ${i.text.slice(0, 400)}`;
        console.log(line);
        info.annotations.push({ type: hydration ? 'hydration-error' : i.kind === 'pageerror' ? 'page-error' : 'console-error', description: line });
        if (isFatal) fatal.push(line);
      }
      expect(fatal, 'pageerror·하이드레이션 오류가 있으면 실패(QA-M6-L2)').toEqual([]);
    },
    { auto: true },
  ],
});
