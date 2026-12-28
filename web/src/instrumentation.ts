// Next.js 기동 훅. 운영 배포 설정 가드를 서버가 요청을 받기 전에 실행한다.
// 위반이면 오류를 남기고 프로세스를 끝낸다(Next는 훅 오류를 500으로만 바꾸므로 직접 종료한다).
import { productionViolations } from './server/runtime-guard';

export function register() {
  const v = productionViolations(process.env);
  if (v.length === 0) return;
  const msg = `[dasigam] 운영 배포 설정 오류로 기동을 멈춘다:\n- ${v.join('\n- ')}`;
  console.error(msg);
  // Node 런타임이면 종료한다(엣지 런타임에는 process.exit이 없다)
  if (typeof (globalThis as { EdgeRuntime?: string }).EdgeRuntime === 'undefined' && typeof process.exit === 'function') {
    process.exit(1);
  }
  throw new Error(msg);
}
