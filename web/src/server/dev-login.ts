// dev 로그인(Credentials) 자격 확인. api_contract G절: { userId } 또는 { newUserName }.
// REQ-06 AC-2: 새 사용자는 visibility 기본값(friends)으로 만든다(스키마 기본값).
import { prisma } from './db';
import { generateHandle } from './handles';
import { isProductionDeploy } from './runtime-guard';

export type DevLoginUser = { id: string; name: string };

/** 운영(NODE_ENV=production이고 DEPLOY_ENV가 local·qa 아님)에서는 어떤 설정으로도 켜지지 않는다(기동 가드는 runtime-guard.ts) */
export function isDevLoginEnabled(env: Record<string, string | undefined> = process.env): boolean {
  if (isProductionDeploy(env)) return false;
  return env.AUTH_DEV_LOGIN === 'true' || env.NODE_ENV !== 'production';
}

export async function authorizeDevLogin(
  credentials: Partial<Record<string, unknown>>,
  db = prisma,
): Promise<DevLoginUser | null> {
  if (!isDevLoginEnabled()) return null;

  const userId = typeof credentials.userId === 'string' ? credentials.userId.trim() : '';
  if (userId) {
    const user = await db.user.findUnique({ where: { id: userId }, select: { id: true, name: true } });
    return user ?? null;
  }

  const newUserName = typeof credentials.newUserName === 'string' ? credentials.newUserName.trim() : '';
  if (newUserName) {
    const handle = await generateHandle(db);
    const user = await db.user.create({
      data: { name: newUserName.slice(0, 20), handle },
      select: { id: true, name: true },
    });
    return user;
  }

  return null;
}
