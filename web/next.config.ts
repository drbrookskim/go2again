import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { NextConfig } from 'next';
import { devLoginViolation, envFileDeployEnvViolations } from './src/server/runtime-guard';

// 운영 배포 가드(DEPLOY.md 1절, 기본 차단): NODE_ENV=production이면서 DEPLOY_ENV가 local·qa가 아니면
// AUTH_DEV_LOGIN=true는 설정을 읽는 순간(next build·start) 실패한다.
// QA-M6-L3: DEPLOY_ENV는 .env* 파일에 두지 않고 실행 명령에서만 준다. production에서 .env*에 그 줄이 있으면 거부한다.
// 비밀값·DB 검사는 런타임 값이 필요하므로 src/instrumentation.ts가 기동 때 한다.
const ENV_FILES = ['.env', '.env.local', '.env.production', '.env.production.local'];
const envFiles: Record<string, string> = {};
for (const name of ENV_FILES) {
  const path = join(__dirname, name);
  if (existsSync(path)) envFiles[name] = readFileSync(path, 'utf8');
}
const violations = [...envFileDeployEnvViolations(envFiles, process.env), devLoginViolation(process.env)].filter(
  (v): v is string => Boolean(v),
);
if (violations.length > 0) throw new Error(`[dasigam] ${violations.join(' / ')} (DEPLOY.md 1절)`);

const nextConfig: NextConfig = {
  reactStrictMode: true,
  devIndicators: false,
  // E2E(playwright.config.ts)는 NEXT_DIST_DIR=.next-e2e로 따로 빌드해, 같은 폴더에서 도는 dev 서버의 .next를 덮지 않는다
  ...(process.env.NEXT_DIST_DIR ? { distDir: process.env.NEXT_DIST_DIR } : {}),
};

export default nextConfig;
