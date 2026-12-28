// Prisma 클라이언트 단일 인스턴스(개발 중 핫 리로드에서 연결이 늘지 않게 global에 둔다).
import { PrismaClient, type Prisma } from '@prisma/client';

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma: PrismaClient = globalForPrisma.prisma ?? new PrismaClient();

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = prisma;

/** 트랜잭션 클라이언트와 기본 클라이언트 모두 받는 타입 */
export type Tx = Prisma.TransactionClient;
