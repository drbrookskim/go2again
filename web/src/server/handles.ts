// /m/[handle]용 무작위 핸들(REQ-05). 이름에서 만들지 않는다(tech_design 2.1 User.handle).
import { randomBytes } from 'node:crypto';
import type { PrismaClient } from '@prisma/client';

const ALPHABET = 'abcdefghijkmnpqrstuvwxyz23456789';

export function randomCode(prefix: string, length = 5): string {
  const bytes = randomBytes(length);
  let out = '';
  for (let i = 0; i < length; i++) out += ALPHABET[bytes[i] % ALPHABET.length];
  return `${prefix}${out}`;
}

export async function generateHandle(db: Pick<PrismaClient, 'user'>): Promise<string> {
  for (let i = 0; i < 10; i++) {
    const handle = randomCode('h_', 5 + Math.floor(i / 3));
    const exists = await db.user.findUnique({ where: { handle }, select: { id: true } });
    if (!exists) return handle;
  }
  throw new Error('handle generation failed');
}
