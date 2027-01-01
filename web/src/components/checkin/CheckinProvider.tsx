'use client';
// REQ-01·REQ-02·REQ-10 체크인 흐름의 상태: S-02 시트 열림, S-03 결과 모달 대기열, 오프라인 큐 반영.
// - 공통 CTA가 openCheckin(entryPoint)을 부르면 시트가 열리고 그 순간 checkin_started(entry_point)를 1회 보낸다.
// - 오프라인 임시저장 건(EX-03)은 앱 진입 때 보내고, 반영 결과를 "연결되어 기록했어요"와 함께 S-03으로 보여 준다.
//   앱을 켜 둔 채 연결이 돌아오면 보내기만 하고 S-03은 다음 앱 진입 때 띄운다(WF S-02 EX-03).
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useToast } from '@/components/feedback/ToastProvider';
import { markDataMutated } from '@/lib/mutation-sync';
import { flushOfflineQueue, takeOfflineOutcomes, type OfflineOutcome } from '@/lib/offline-queue';
import { trackClient } from '@/lib/track-client';
import type { CheckinResult, EntryPoint } from '@/types/api';
import { CheckinResultModal, ResultModalBoundary } from './CheckinResultModal';
import { CheckinSheet, type SheetStep } from './CheckinSheet';
import { RESULT_FALLBACK_TOAST, offlineDroppedToast } from './copy';

type SheetState = { open: false } | { open: true; entryPoint: EntryPoint; initialStep?: SheetStep; key: number };
type PendingResult = { result: CheckinResult; offline: boolean };

type CheckinContextValue = {
  sheetOpen: boolean;
  openCheckin: (entryPoint: EntryPoint) => void;
  closeCheckin: () => void;
  /** 체크인이 반영될 때마다 1씩 오른다. 화면이 목록을 다시 불러올 때 쓴다 */
  recordedVersion: number;
};

const CheckinContext = createContext<CheckinContextValue | null>(null);

export function CheckinProvider({ children, flushOnMount = true }: { children: React.ReactNode; flushOnMount?: boolean }) {
  const { showToast } = useToast();
  const [sheet, setSheet] = useState<SheetState>({ open: false });
  const [results, setResults] = useState<PendingResult[]>([]);
  const [recordedVersion, setRecordedVersion] = useState(0);
  // 연타로 시트가 두 번 열리며 checkin_started가 중복 기록되지 않게 막는다
  const isOpen = useRef(false);
  const sheetKey = useRef(0);

  const openCheckin = useCallback((entryPoint: EntryPoint) => {
    if (isOpen.current) return;
    isOpen.current = true;
    trackClient('checkin_started', { entry_point: entryPoint });
    sheetKey.current += 1;
    setSheet({ open: true, entryPoint, key: sheetKey.current });
  }, []);

  const closeCheckin = useCallback(() => {
    isOpen.current = false;
    setSheet({ open: false });
  }, []);

  const onRecorded = useCallback(
    (result: CheckinResult) => {
      closeCheckin();
      setResults((prev) => [...prev, { result, offline: false }]);
      setRecordedVersion((v) => v + 1);
      if (typeof window !== 'undefined') {
        markDataMutated();
        window.dispatchEvent(new CustomEvent('dg:checkin-recorded', { detail: { placeId: result.placeId } }));
      }
    },
    [closeCheckin],
  );

  const presentOutcomes = useCallback((outcomes: OfflineOutcome[]) => {
    const dropped = outcomes.filter((o) => o.kind === 'dropped').length;
    if (dropped > 0) showToast(offlineDroppedToast(dropped));
    const done = outcomes.flatMap((o) => (o.kind === 'result' ? [{ result: o.result, offline: true }] : []));
    if (done.length > 0) {
      setResults((prev) => [...prev, ...done]);
      setRecordedVersion((v) => v + 1);
    }
    // 연결 뒤 영수증을 읽지 못한 건은 S-02 EX-05 단계로 이어 간다(checkin_started는 다시 보내지 않는다)
    const unreadable = outcomes.find((o) => o.kind === 'receipt_unreadable');
    if (unreadable && unreadable.kind === 'receipt_unreadable' && !isOpen.current) {
      isOpen.current = true;
      sheetKey.current += 1;
      setSheet({
        open: true,
        entryPoint: unreadable.entryPoint ?? 'home',
        initialStep: { name: 'receipt_failed', receiptId: unreadable.receiptId },
        key: sheetKey.current,
      });
    }
  }, [showToast]);

  // 앱 진입: 큐를 보내고 반영 결과를 보여 준다. 켜 둔 채 연결이 돌아오면 보내기만 한다
  useEffect(() => {
    if (!flushOnMount) return;
    let alive = true;
    void flushOfflineQueue()
      .then(() => takeOfflineOutcomes())
      .then((outcomes) => {
        if (alive) presentOutcomes(outcomes);
      });
    const onOnline = () => void flushOfflineQueue();
    window.addEventListener('online', onOnline);
    return () => {
      alive = false;
      window.removeEventListener('online', onOnline);
    };
  }, [flushOnMount, presentOutcomes]);

  const popResult = useCallback(() => setResults((prev) => prev.slice(1)), []);
  const onModalFail = useCallback(() => {
    showToast(RESULT_FALLBACK_TOAST);
    popResult();
  }, [showToast, popResult]);

  const value = useMemo(
    () => ({ sheetOpen: sheet.open, openCheckin, closeCheckin, recordedVersion }),
    [sheet.open, openCheckin, closeCheckin, recordedVersion],
  );

  const current = results[0];

  return (
    <CheckinContext.Provider value={value}>
      {children}
      {current ? (
        <ResultModalBoundary key={current.result.visitId} onFail={onModalFail}>
          <CheckinResultModal
            result={current.result}
            offline={current.offline}
            onClose={popResult}
          />
        </ResultModalBoundary>
      ) : sheet.open ? (
        <CheckinSheet
          key={sheet.key}
          entryPoint={sheet.entryPoint}
          initialStep={sheet.initialStep}
          onClose={closeCheckin}
          onRecorded={onRecorded}
        />
      ) : null}
    </CheckinContext.Provider>
  );
}

export function useCheckin(): CheckinContextValue {
  const ctx = useContext(CheckinContext);
  if (!ctx) throw new Error('useCheckin은 CheckinProvider 안에서만 쓴다');
  return ctx;
}
