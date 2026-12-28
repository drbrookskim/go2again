// 운영자용 보류 체크인 해제(Q-02, M6). API는 없다.
//   npm run jobs:release-held -- --list              보류 목록
//   npm run jobs:release-held -- <visitId> [--dry-run]
// 해제 시 PlaceStat을 counted Visit으로 다시 계산하고, 2회가 되면 승격(promoted)한다. checkin_completed 1회 기록.
import { prisma } from '../src/server/db';
import { listHeldVisits, releaseHeldVisit } from '../src/server/services/held-release';

async function main() {
  const args = process.argv.slice(2);
  if (args.includes('--list')) {
    const rows = await listHeldVisits();
    for (const r of rows) {
      console.log(`${r.id}\t${r.userId}\t${r.placeId}\t${r.heldReason}\t${r.occurredAt.toISOString()}\t${r.method}`);
    }
    console.log(`[release-held] held=${rows.length}`);
    return;
  }
  const visitId = args.find((a) => !a.startsWith('--'));
  if (!visitId) {
    console.error('usage: npm run jobs:release-held -- <visitId> [--dry-run] | --list');
    process.exitCode = 2;
    return;
  }
  const r = await releaseHeldVisit(visitId, { dryRun: args.includes('--dry-run') });
  console.log(`[release-held]${args.includes('--dry-run') ? ' (dry-run)' : ''} ${JSON.stringify(r)}`);
}

main()
  .catch((e) => {
    console.error('[release-held] failed:', e instanceof Error ? e.message : e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
