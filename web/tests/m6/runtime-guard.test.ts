// M6 운영 배포 가드(기본 차단): NODE_ENV=production이면 DEPLOY_ENV가 local·qa일 때만 dev 로그인 허용
import { describe, expect, test } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  assertSafeRuntime,
  devLoginViolation,
  envFileDeployEnvViolations,
  isProductionDeploy,
  productionViolations,
} from '@/server/runtime-guard';
import { isDevLoginEnabled } from '@/server/dev-login';

const PROD_OK = {
  NODE_ENV: 'production',
  AUTH_SECRET: 'x'.repeat(40),
  LOCATION_PROOF_SECRET: 'y'.repeat(40),
  DATABASE_URL: 'postgresql://u:p@db:5432/dasigam',
};

describe('운영 배포 가드(fail-closed)', () => {
  test('M6: NODE_ENV=production + DEPLOY_ENV 미지정 + AUTH_DEV_LOGIN=true는 기동 실패', () => {
    expect(isProductionDeploy({ NODE_ENV: 'production' })).toBe(true);
    expect(() => assertSafeRuntime({ ...PROD_OK, AUTH_DEV_LOGIN: 'true' })).toThrow(/AUTH_DEV_LOGIN/);
    expect(devLoginViolation({ NODE_ENV: 'production', AUTH_DEV_LOGIN: 'true' })).not.toBeNull();
    // DEPLOY_ENV가 production·오타·빈 값이어도 같다
    for (const d of ['production', 'prod', 'Local', '']) {
      expect(devLoginViolation({ NODE_ENV: 'production', AUTH_DEV_LOGIN: 'true', DEPLOY_ENV: d }), d).not.toBeNull();
    }
    expect(() => assertSafeRuntime(PROD_OK)).not.toThrow();
  });

  test('M6: DEPLOY_ENV=local·qa만 예외(next start 스모크 허용)', () => {
    for (const d of ['local', 'qa']) {
      const env = { NODE_ENV: 'production', AUTH_DEV_LOGIN: 'true', DEPLOY_ENV: d, DATABASE_URL: 'file:./dev.db' };
      expect(productionViolations(env), d).toEqual([]);
      expect(isDevLoginEnabled(env), d).toBe(true);
    }
  });

  test('M6 QA-M6-L3: production에서 .env* 파일의 DEPLOY_ENV 줄은 거부하고, 저장소 .env.example에는 그 줄이 없다', () => {
    const prod = { NODE_ENV: 'production' };
    expect(envFileDeployEnvViolations({ '.env': 'A=1\nDEPLOY_ENV="local"\n' }, prod)).toHaveLength(1);
    expect(envFileDeployEnvViolations({ '.env.local': 'export DEPLOY_ENV=qa' }, prod)).toHaveLength(1);
    expect(envFileDeployEnvViolations({ '.env': '# DEPLOY_ENV는 이 파일에 두지 않는다\nA=1' }, prod)).toEqual([]);
    expect(envFileDeployEnvViolations({ '.env': 'DEPLOY_ENV=local' }, { NODE_ENV: 'development' })).toEqual([]);
    const example = readFileSync(join(__dirname, '../../.env.example'), 'utf8');
    expect(envFileDeployEnvViolations({ '.env.example': example }, prod)).toEqual([]);
  });

  test('M6: development는 허용', () => {
    expect(productionViolations({ NODE_ENV: 'development', AUTH_DEV_LOGIN: 'true' })).toEqual([]);
    expect(isDevLoginEnabled({ NODE_ENV: 'development' })).toBe(true);
    expect(isDevLoginEnabled({ NODE_ENV: 'test' })).toBe(true);
  });

  test('M6: 운영은 개발 기본 비밀값·짧은 비밀값·SQLite를 거부하고 dev 로그인 provider를 등록하지 않는다', () => {
    expect(productionViolations({ ...PROD_OK, AUTH_SECRET: 'dev-only-secret-change-me-0123456789abcdef' })).toHaveLength(1);
    expect(productionViolations({ ...PROD_OK, LOCATION_PROOF_SECRET: 'short' })).toHaveLength(1);
    expect(productionViolations({ ...PROD_OK, DATABASE_URL: 'file:./dev.db' })).toHaveLength(1);
    expect(isDevLoginEnabled({ ...PROD_OK, AUTH_DEV_LOGIN: 'true' })).toBe(false);
    expect(isDevLoginEnabled({ ...PROD_OK, AUTH_DEV_LOGIN: 'true', DEPLOY_ENV: 'production' })).toBe(false);
    expect(isDevLoginEnabled({ NODE_ENV: 'production', DEPLOY_ENV: 'local' })).toBe(false); // 예외 환경이라도 AUTH_DEV_LOGIN이 있어야 켜짐
  });
});
