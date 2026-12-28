// REQ-06 AC-1·AC-4: 위치는 체크인 `현재 위치`를 누른 순간 getCurrentPosition 1회만 쓴다.
// 상시 위치 추적 API는 쓰지 않는다. 좌표는 돌려주기만 하고 어디에도 저장하지 않는다.

export type PositionOutcome =
  | { ok: true; lat: number; lng: number }
  /** denied: 권한 거부 / unavailable: 미지원·위치 확인 실패·시간 초과 */
  | { ok: false; reason: 'denied' | 'unavailable' };

export const POSITION_TIMEOUT_MS = 10000;

export function getPositionOnce(): Promise<PositionOutcome> {
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    return Promise.resolve({ ok: false, reason: 'unavailable' });
  }
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ ok: true, lat: pos.coords.latitude, lng: pos.coords.longitude }),
      (err) => resolve({ ok: false, reason: err.code === 1 ? 'denied' : 'unavailable' }),
      { enableHighAccuracy: true, timeout: POSITION_TIMEOUT_MS, maximumAge: 0 },
    );
  });
}
