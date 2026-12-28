// FileStorage 어댑터(TD-19). 로컬은 web/storage/receipts/(git 제외). 운영은 S3 호환 + 수명 주기 30일.
import { mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';

export interface FileStorage {
  /** 저장 후 저장소 안 경로(key)를 돌려준다 */
  put(key: string, buf: Buffer): Promise<string>;
  delete(key: string): Promise<void>;
}

function safeKey(key: string): string {
  const normalized = path.posix.normalize(key.replace(/\\/g, '/')).replace(/^(\.\.\/|\/)+/, '');
  if (!normalized || normalized.startsWith('..')) throw new Error('invalid storage key');
  return normalized;
}

export class LocalFileStorage implements FileStorage {
  constructor(private readonly root = path.resolve(process.cwd(), process.env.RECEIPT_STORAGE_DIR || 'storage/receipts')) {}

  async put(key: string, buf: Buffer): Promise<string> {
    const k = safeKey(key);
    const full = path.join(this.root, k);
    await mkdir(path.dirname(full), { recursive: true });
    await writeFile(full, buf);
    return k;
  }

  async delete(key: string): Promise<void> {
    await rm(path.join(this.root, safeKey(key)), { force: true });
  }
}

let instance: FileStorage | null = null;
export function getFileStorage(): FileStorage {
  instance ??= new LocalFileStorage();
  return instance;
}
