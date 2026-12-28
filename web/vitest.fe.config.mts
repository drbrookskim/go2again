// 프런트엔드 컴포넌트 테스트 전용 설정(tests/fe). DB를 쓰지 않으므로 globalSetup(test.db 재생성)을 돌리지 않는다.
// backend 테스트와 같은 시간에 돌려도 prisma/test.db를 건드리지 않는다.
// 사용: npx vitest run --config vitest.fe.config.mts
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  test: {
    environment: 'node',
    include: ['tests/fe/**/*.test.{ts,tsx}'],
  },
});
