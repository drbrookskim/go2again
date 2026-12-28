// QA M1-FE-3: 카메라가 응답하지 않으면 시간 제한 뒤 null(→ 파일 입력)
import { afterEach, describe, expect, test, vi } from 'vitest';
import { openRearCamera } from '@/lib/camera';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('카메라', () => {
  test('REQ-01 AC-2(TD-06): getUserMedia가 응답하지 않으면 시간 제한 뒤 null, 늦게 열린 카메라는 닫는다', async () => {
    vi.useFakeTimers();
    let resolveStream: (s: MediaStream) => void = () => undefined;
    const stop = vi.fn();
    vi.stubGlobal('navigator', {
      mediaDevices: { getUserMedia: () => new Promise<MediaStream>((r) => (resolveStream = r)) },
    });
    const p = openRearCamera(4000);
    await vi.advanceTimersByTimeAsync(4000);
    expect(await p).toBeNull();
    resolveStream({ getTracks: () => [{ stop }] } as unknown as MediaStream);
    await vi.runAllTimersAsync();
    expect(stop).toHaveBeenCalled();
  });
});
