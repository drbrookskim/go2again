// M6 E2E 스모크(tech_design 5.2 M6). 브라우저를 내려받지 않고 설치된 Chrome(channel: 'chrome')을 쓴다.
// 서버는 원본 dev.db와 분리된 prisma/e2e.db로 띄우고(실행마다 새로 만들고 시드), 빌드는 .next-e2e에 따로 한다. 실행: npm run test:e2e
import { defineConfig, devices } from '@playwright/test';

export const E2E_PORT = 3130;
export const E2E_BASE_URL = `http://localhost:${E2E_PORT}`;
/** Prisma sqlite 상대 경로는 schema.prisma 위치(prisma/) 기준 → web/prisma/e2e.db */
export const E2E_DATABASE_URL = 'file:./e2e.db';

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: false,
  workers: 1,
  timeout: 90_000,
  expect: { timeout: 10_000 },
  reporter: [['list']],
  use: {
    ...devices['Pixel 7'],
    channel: 'chrome',
    baseURL: E2E_BASE_URL,
    locale: 'ko-KR',
    timezoneId: 'Asia/Seoul',
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chrome-mobile', use: { ...devices['Pixel 7'], channel: 'chrome' } }],
  webServer: {
    command:
      'rm -f prisma/e2e.db prisma/e2e.db-journal && npx prisma migrate deploy && npx tsx prisma/seed.ts && npx next build && npx next start -p ' +
      E2E_PORT,
    url: `${E2E_BASE_URL}/welcome`,
    reuseExistingServer: false,
    timeout: 420_000,
    stdout: 'ignore',
    stderr: 'pipe',
    env: {
      DATABASE_URL: E2E_DATABASE_URL,
      DEPLOY_ENV: 'local',
      NEXT_DIST_DIR: '.next-e2e',
      AUTH_DEV_LOGIN: 'true',
      APP_BASE_URL: E2E_BASE_URL,
      RECEIPT_STUB_MODE: 'filename',
      PRISMA_HIDE_UPDATE_MESSAGE: '1',
    },
  },
});
