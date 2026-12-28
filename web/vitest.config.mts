import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

// 기본 환경은 node(도메인·서비스·라우트 핸들러). 컴포넌트 테스트는 파일 맨 위에
// `// @vitest-environment jsdom` 주석을 단다.
// 테스트 DB는 실행(vitest 프로세스)마다 고유한 파일(prisma/test-{pid}-{시각}.db)을 쓴다.
// 여러 에이전트가 동시에 npm test를 돌려도 서로의 DB를 지우지 않는다(QA m-4).
// globalSetup이 이 파일에 마이그레이션을 적용하고 실행이 끝나면 지운다.
// 한 실행 안에서는 DB 하나를 같이 쓰므로 파일을 순서대로 돌린다.
const RUN_ID = `${process.pid}-${Date.now().toString(36)}`;
const TEST_DB_FILE = `test-${RUN_ID}.db`;
process.env.DASIGAM_TEST_DB_FILE = TEST_DB_FILE; // globalSetup(같은 프로세스)이 읽는다

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.{ts,tsx}', 'src/**/*.test.{ts,tsx}'],
    exclude: ['tests/e2e/**', 'node_modules/**'],
    globalSetup: ['tests/global-setup.ts'],
    fileParallelism: false,
    env: {
      DATABASE_URL: `file:./${TEST_DB_FILE}`,
      AUTH_SECRET: 'test-secret-0123456789abcdef0123456789',
      AUTH_DEV_LOGIN: 'true',
      LOCATION_PROOF_SECRET: 'test-location-proof-secret',
      NEXT_PUBLIC_CONTACT_HASH_SALT: 'dasigam-dev-salt',
      RECEIPT_STUB_MODE: 'filename',
      RECEIPT_STORAGE_DIR: `storage/test-receipts-${RUN_ID}`,
      APP_BASE_URL: 'http://localhost:3000',
    },
  },
});
