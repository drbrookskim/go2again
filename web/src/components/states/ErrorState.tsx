// WF 0-4 조회 오류: 문구 + `[ 다시 시도 ]`. 화면별 오류("기록하지 못했어요" 등)는 message로 넘긴다.
import type { ApiFailureKind } from '@/lib/fetch-api';
import { Button } from '@/components/ui/Button';

export const NETWORK_ERROR_MESSAGE = '연결이 불안정해요';
export const SERVER_ERROR_MESSAGE = '잠시 후 다시 시도해 주세요';
export const RETRY_LABEL = '다시 시도';

/** 조회 실패 종류 → WF 0-4 문구. 4xx도 사용자가 할 수 있는 일은 다시 시도뿐이라 서버 오류 문구를 쓴다 */
export function queryErrorMessage(kind: ApiFailureKind): string {
  return kind === 'network' ? NETWORK_ERROR_MESSAGE : SERVER_ERROR_MESSAGE;
}

type Props = { onRetry: () => void } & ({ kind: ApiFailureKind; message?: never } | { message: string; kind?: never });

export function ErrorState(props: Props) {
  const text = props.message ?? queryErrorMessage(props.kind as ApiFailureKind);
  return (
    <div role="alert" className="flex flex-col items-center gap-3 px-4 py-10 text-center">
      <p className="text-base text-ink">{text}</p>
      <Button variant="secondary" onClick={props.onRetry}>
        {RETRY_LABEL}
      </Button>
    </div>
  );
}
