'use client';
// 오프라인 임시저장 대기 건수(EX-03). S-05 상단 "연결되면 바로 기록할게요" 줄에 쓴다.
import { useEffect, useState } from 'react';
import { pendingCount, subscribeOfflineQueue } from './offline-queue';

export function useOfflinePending(): number {
  const [n, setN] = useState(0);
  useEffect(() => {
    let alive = true;
    const read = () => void pendingCount().then((c) => alive && setN(c));
    read();
    const off = subscribeOfflineQueue(read);
    return () => {
      alive = false;
      off();
    };
  }, []);
  return n;
}
