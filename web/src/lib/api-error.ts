// 서비스 계층이 던지는 API 오류. Route Handler 래퍼(src/lib/api.ts)가 C-1 응답으로 바꾼다.
// next·next-auth를 가져오지 않아 시드·스크립트·테스트에서도 쓸 수 있다.
import type { ErrorCode } from '@/types/api';

export class ApiFailure extends Error {
  constructor(
    public readonly status: number,
    public readonly code: ErrorCode,
    message?: string,
  ) {
    super(message ?? code);
  }
}
