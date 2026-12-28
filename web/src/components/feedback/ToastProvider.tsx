'use client';
// 전역 토스트. 체크인 오프라인("연결되면 바로 기록할게요"), 신고, 공개 범위, 맞팔 결과 등에 쓴다.
// 문구는 각 화면이 WF 문구 그대로 넘긴다. 스크린리더에는 aria-live로 읽힌다.
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';

export const TOAST_DURATION_MS = 3000;

type ToastContextValue = { showToast: (message: string) => void };

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [message, setMessage] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((next: string) => {
    if (timer.current) clearTimeout(timer.current);
    setMessage(next);
    timer.current = setTimeout(() => setMessage(null), TOAST_DURATION_MS);
  }, []);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      <div
        role="status"
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 bottom-[calc(9rem+env(safe-area-inset-bottom))] z-50 mx-auto flex w-full max-w-[480px] justify-center px-[var(--spacing-05)]"
      >
        {message ? (
          <p className="rounded-full bg-neutral-900 px-4 py-2 text-sm text-white shadow-lg">{message}</p>
        ) : null}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast는 ToastProvider 안에서만 쓴다');
  return ctx;
}
