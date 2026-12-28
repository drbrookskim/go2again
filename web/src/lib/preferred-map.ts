'use client';
// 자주 사용하는 외부 지도 앱 설정(브라우저 localStorage 저장).
// 설정하면 장소 상세(S-04)에서는 선택한 지도 앱 외 나머지가 disabled 처리되고,
// 지도 카드의 '길찾기' 버튼도 선택한 지도 앱으로 열린다.
import { useCallback, useEffect, useState } from 'react';
import { EXTERNAL_MAP_TARGETS, isOneOf } from '@/domain/constants';
import type { ExternalMapTarget } from '@/types/api';

export const PREFERRED_MAP_KEY = 'dg_preferred_map';
const PREFERRED_MAP_EVENT = 'dg:preferred-map-changed';

export function readPreferredMap(): ExternalMapTarget | null {
  try {
    const v = window.localStorage.getItem(PREFERRED_MAP_KEY);
    return isOneOf(EXTERNAL_MAP_TARGETS, v) ? v : null;
  } catch {
    return null;
  }
}

export function writePreferredMap(target: ExternalMapTarget | null): void {
  try {
    if (target === null) window.localStorage.removeItem(PREFERRED_MAP_KEY);
    else window.localStorage.setItem(PREFERRED_MAP_KEY, target);
  } catch {
    // 저장 못 해도 동작에는 지장 없음
  }
  try {
    window.dispatchEvent(new CustomEvent(PREFERRED_MAP_EVENT, { detail: target }));
  } catch {
    // SSR / 테스트 환경 무시
  }
}

export function usePreferredMap(): [ExternalMapTarget | null, (next: ExternalMapTarget | null) => void] {
  const [preferred, setPreferred] = useState<ExternalMapTarget | null>(null);

  useEffect(() => {
    setPreferred(readPreferredMap());
    const onCustom = (e: Event) => {
      const detail = (e as CustomEvent<ExternalMapTarget | null>).detail;
      setPreferred(detail !== undefined ? detail : readPreferredMap());
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === PREFERRED_MAP_KEY) setPreferred(readPreferredMap());
    };
    window.addEventListener(PREFERRED_MAP_EVENT, onCustom);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(PREFERRED_MAP_EVENT, onCustom);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const update = useCallback((next: ExternalMapTarget | null) => {
    writePreferredMap(next);
    setPreferred(next);
  }, []);

  return [preferred, update];
}
