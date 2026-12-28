// 테스트 DB를 실행마다 고유한 파일로 만들고(vitest.config.mts의 DASIGAM_TEST_DB_FILE) 마이그레이션을 적용한다.
// 실행이 끝나면 그 파일과 영수증 테스트 저장소를 지운다. 다른 실행의 파일은 건드리지 않는다(QA m-4).
// 각 테스트는 helpers/db.ts의 resetDb·seedDb로 행을 초기화한다.
// Prisma의 파괴적 명령(reset·force-reset)은 쓰지 않는다. 새 파일에 migrate deploy만 한다.
import { execSync } from 'node:child_process';
import { readdirSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export default function setup() {
  const file = process.env.DASIGAM_TEST_DB_FILE;
  if (!file || !/^test-[a-z0-9-]+\.db$/.test(file)) throw new Error('DASIGAM_TEST_DB_FILE is not set by vitest.config.mts');
  const prismaDir = (name: string) => fileURLToPath(new URL(`../prisma/${name}`, import.meta.url));
  const removeDb = () => {
    for (const f of [file, `${file}-journal`]) rmSync(prismaDir(f), { force: true });
  };

  removeDb();
  removeStaleRuns(prismaDir('.'));
  execSync('npx prisma migrate deploy', {
    stdio: 'pipe',
    env: { ...process.env, DATABASE_URL: `file:./${file}`, PRISMA_HIDE_UPDATE_MESSAGE: '1' },
  });

  return () => {
    if (process.env.DASIGAM_DEBUG_TEARDOWN) console.log("[teardown]", file);
    removeDb();
    const storage = fileURLToPath(new URL(`../storage/test-receipts-${file.slice(5, -3)}`, import.meta.url));
    rmSync(storage, { recursive: true, force: true });
  };
}

/** 비정상 종료로 남은 다른 실행의 DB 파일만 지운다. 살아 있는 프로세스의 파일은 건드리지 않는다 */
function removeStaleRuns(dir: string) {
  for (const name of readdirSync(dir)) {
    const m = /^test-(\d+)-[a-z0-9]+\.db(-journal)?$/.exec(name);
    if (!m || isAlive(Number(m[1]))) continue;
    rmSync(`${dir}/${name}`, { force: true });
  }
}

function isAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return (err as NodeJS.ErrnoException).code === 'EPERM';
  }
}
