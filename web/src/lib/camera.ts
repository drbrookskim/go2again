// 영수증 촬영용 카메라(TD-06). 클라이언트 전용.
// 화면 안 카메라(getUserMedia) + 자체 [ 촬영 ] 버튼으로 3탭을 지킨다. 못 쓰면 null → 파일 입력으로 대체.

/** 카메라 응답을 기다리는 최대 시간. 넘기면 파일 입력으로 바꾼다(QA M1-FE-3) */
export const CAMERA_OPEN_TIMEOUT_MS = 4000;

export async function openRearCamera(timeoutMs = CAMERA_OPEN_TIMEOUT_MS): Promise<MediaStream | null> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) return null;
  let timedOut = false;
  const request = navigator.mediaDevices
    .getUserMedia({ video: { facingMode: 'environment' }, audio: false })
    .then((stream) => {
      // 시간 제한 뒤에 늦게 열린 카메라는 바로 닫는다
      if (timedOut) {
        stopStream(stream);
        return null;
      }
      return stream;
    })
    .catch(() => null);
  const timeout = new Promise<null>((resolve) =>
    setTimeout(() => {
      timedOut = true;
      resolve(null);
    }, timeoutMs),
  );
  return Promise.race([request, timeout]);
}

export function stopStream(stream: MediaStream | null): void {
  stream?.getTracks().forEach((t) => t.stop());
}

/** 지금 비디오 프레임을 JPEG Blob으로 */
export function captureFrame(video: HTMLVideoElement, quality = 0.85): Promise<Blob | null> {
  const w = video.videoWidth;
  const h = video.videoHeight;
  if (!w || !h) return Promise.resolve(null);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return Promise.resolve(null);
  ctx.drawImage(video, 0, 0, w, h);
  return new Promise((resolve) => canvas.toBlob((b) => resolve(b), 'image/jpeg', quality));
}
