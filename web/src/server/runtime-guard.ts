// 운영 배포 가드(M6, QA M0 m-1). 기본 차단(fail-closed):
// NODE_ENV=production이면 '운영'으로 본다. DEPLOY_ENV가 명시적으로 local 또는 qa일 때만 예외(로컬·QA의 next start 스모크).
// 운영에서 위험한 설정(dev 로그인, 개발 비밀값, SQLite)이면 기동을 실패시킨다. DEPLOY_ENV를 빠뜨려도 열리지 않는다.
// 엣지 안전(순수 함수). next.config.ts와 src/instrumentation.ts가 부른다.

type Env = Record<string, string | undefined>;

export const NON_PRODUCTION_DEPLOY_ENVS = ['local', 'qa'] as const;

const DEV_DEFAULT_SECRETS = new Set([
  'dev-only-secret-change-me-0123456789abcdef',
  'dev-only-location-proof-secret',
  'test-secret-0123456789abcdef0123456789',
  'test-location-proof-secret',
]);

/** DEPLOY_ENV가 명시적으로 local·qa인가(예외 허용) */
export function isExplicitNonProduction(env: Env = process.env): boolean {
  return (NON_PRODUCTION_DEPLOY_ENVS as readonly string[]).includes(env.DEPLOY_ENV ?? '');
}

/** 운영으로 취급하는가: NODE_ENV=production이고 DEPLOY_ENV가 local·qa가 아님(미지정 포함) */
export function isProductionDeploy(env: Env = process.env): boolean {
  return env.NODE_ENV === 'production' && !isExplicitNonProduction(env);
}

/** dev 로그인이 운영에서 켜져 있는가(next.config.ts가 설정 로드 때 검사) */
export function devLoginViolation(env: Env = process.env): string | null {
  return isProductionDeploy(env) && env.AUTH_DEV_LOGIN === 'true'
    ? 'AUTH_DEV_LOGIN=true: 운영(NODE_ENV=production, DEPLOY_ENV가 local·qa 아님)에서 dev 로그인을 켤 수 없다'
    : null;
}

/**
 * QA-M6-L3: DEPLOY_ENV는 .env 파일이 아니라 실행 명령(npm run start:local, playwright webServer env)에서만 준다.
 * .env*가 운영 이미지에 따라가도 예외(local·qa)가 열리지 않게, production 빌드·기동에서 .env* 안의 DEPLOY_ENV 줄을 거부한다.
 * files: { 파일 이름: 내용 }. 위반한 파일 이름 목록을 돌려준다.
 */
export function envFileDeployEnvViolations(files: Record<string, string>, env: Env = process.env): string[] {
  if (env.NODE_ENV !== 'production') return [];
  return Object.entries(files)
    .filter(([, text]) => /^\s*(export\s+)?DEPLOY_ENV\s*=/m.test(text))
    .map(([name]) => `${name}: DEPLOY_ENV를 .env 파일에 두지 않는다. 실행 명령에서 명시한다(npm run start:local 등)`);
}

/** 운영에서 지켜야 할 설정 위반 목록. 비어 있으면 안전 */
export function productionViolations(env: Env = process.env): string[] {
  if (!isProductionDeploy(env)) return [];
  const v: string[] = [];
  const dev = devLoginViolation(env);
  if (dev) v.push(dev);
  for (const key of ['AUTH_SECRET', 'LOCATION_PROOF_SECRET']) {
    const val = env[key];
    if (!val || val.length < 32 || DEV_DEFAULT_SECRETS.has(val)) v.push(`${key}: 운영용 비밀값(32자 이상, 개발 기본값 아님)이 필요하다`);
  }
  if ((env.DATABASE_URL ?? '').startsWith('file:')) v.push('DATABASE_URL: 운영은 SQLite 파일이 아니라 Postgres를 쓴다');
  return v;
}

export function assertSafeRuntime(env: Env = process.env): void {
  const v = productionViolations(env);
  if (v.length > 0) throw new Error(`[dasigam] 운영 배포 설정 오류로 기동을 멈춘다:\n- ${v.join('\n- ')}`);
}
