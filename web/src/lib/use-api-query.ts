'use client';
// 조회 화면 공통 훅: 로딩 → 성공 | 오류(WF 0-4). retry()로 다시 시도한다.
import { useCallback, useEffect, useRef, useState } from 'react';
import type { ErrorCode } from '@/types/api';
import { apiFetch, type ApiFailureKind } from './fetch-api';

export type QueryState<T> =
  | { status: 'loading' }
  | { status: 'success'; data: T }
  | { status: 'error'; kind: ApiFailureKind; code: ErrorCode | null };

export function useApiQuery<T>(
  path: string | null,
  options?: { initialData?: T; revalidateOnMount?: boolean },
): QueryState<T> & {
  retry: () => void;
  setData: (update: (prev: T) => T) => void;
} {
  const hasInitial = options?.initialData !== undefined;
  const revalidateOnMount = Boolean(options?.revalidateOnMount);
  const [state, setState] = useState<QueryState<T>>(() =>
    hasInitial ? { status: 'success', data: options.initialData as T } : { status: 'loading' },
  );
  const [attempt, setAttempt] = useState(0);
  const initialPathRef = useRef<string | null>(hasInitial && !revalidateOnMount ? path : null);

  useEffect(() => {
    if (!path) return;
    if (attempt === 0 && initialPathRef.current !== null && path === initialPathRef.current) {
      return;
    }
    let alive = true;
    // 이미 initialData를 화면에 보여 주고 있는 재검증이면 스켈레톤으로 깜빡이지 않게 유지한다
    setState((prev) => (prev.status === 'success' && revalidateOnMount && attempt === 0 ? prev : { status: 'loading' }));
    apiFetch<T>(path).then((r) => {
      if (!alive) return;
      setState(r.ok ? { status: 'success', data: r.data } : { status: 'error', kind: r.kind, code: r.code });
    });
    return () => {
      alive = false;
    };
  }, [path, attempt, revalidateOnMount]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  const setData = useCallback((update: (prev: T) => T) => {
    setState((s) => (s.status === 'success' ? { status: 'success', data: update(s.data) } : s));
  }, []);

  return { ...state, retry, setData };
}
