// 영수증 30일 삭제 잡(REQ-06 AC-5, D-04, TD-19). 실행: npm run jobs:purge-receipts
// 만료(expiresAt ≤ 지금) 영수증 파일을 지우고 filePath = null, deletedAt을 기록한다. 행은 남긴다.
import { prisma } from '../src/server/db';
import { purgeExpiredReceipts } from '../src/server/services/receipts';

purgeExpiredReceipts()
  .then(async (n) => {
    console.log(`[purge-receipts] deleted=${n}`);
    await prisma.$disconnect();
  })
  .catch(async (e) => {
    console.error('[purge-receipts] failed:', e instanceof Error ? e.message : e);
    await prisma.$disconnect();
    process.exit(1);
  });
