'use client';
// S-02 단계 B-2 영수증 촬영(REQ-01 AC-1·AC-2, REQ-06 AC-5 안내, TD-06).
// 안내 문구(RECEIPT_GUIDE)는 시트 제목으로 쓴다. 화면 안 카메라와 [ 촬영 ] 버튼. 카메라를 못 쓰면 같은 [ 촬영 ] 자리에 파일 입력(capture)을 둔다.
import { useEffect, useRef, useState } from 'react';
import { captureFrame, openRearCamera, stopStream } from '@/lib/camera';
import { buttonClass } from '@/components/ui/Button';

export const RECEIPT_GUIDE = '영수증을 화면에 맞춰 찍어 주세요';
export const RECEIPT_RETENTION_NOTICE = '촬영한 사진은 가게 정보 추출에만 사용하고 저장하지 않아요';
export const SHUTTER_LABEL = '촬영';
export const GALLERY_LABEL = '사진에서 불러오기';

export type CapturedReceipt = { image: Blob; fileName: string; capturedAt: string };

export function ReceiptCamera({ onCapture, disabled }: { onCapture: (r: CapturedReceipt) => void; disabled?: boolean }) {
  const video = useRef<HTMLVideoElement>(null);
  const [mode, setMode] = useState<'starting' | 'live' | 'file'>('starting');

  useEffect(() => {
    let stream: MediaStream | null = null;
    let alive = true;
    openRearCamera().then((s) => {
      if (!alive) {
        stopStream(s);
        return;
      }
      stream = s;
      if (s && video.current) {
        video.current.srcObject = s;
        void video.current.play().catch(() => undefined);
        setMode('live');
      } else {
        setMode('file');
      }
    });
    return () => {
      alive = false;
      stopStream(stream);
    };
  }, []);

  async function shoot() {
    if (!video.current) return;
    const blob = await captureFrame(video.current);
    if (!blob) {
      setMode('file');
      return;
    }
    onCapture({ image: blob, fileName: 'receipt.jpg', capturedAt: new Date().toISOString() });
  }

  function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    onCapture({ image: file, fileName: file.name || 'receipt.jpg', capturedAt: new Date().toISOString() });
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="aspect-[3/4] w-full overflow-hidden rounded-xl bg-neutral-900">
        <video
          ref={video}
          playsInline
          muted
          aria-hidden="true"
          className={`h-full w-full object-cover ${mode === 'live' ? '' : 'hidden'}`}
        />
      </div>
      <div className="flex flex-col gap-2">
        {mode === 'file' ? (
          <label
            className={buttonClass(
              'primary',
              `w-full focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-brand ${disabled ? 'pointer-events-none opacity-50' : ''}`,
            )}
          >
            {SHUTTER_LABEL}
            <input
              type="file"
              accept="image/*"
              capture="environment"
              className="sr-only"
              disabled={disabled}
              onChange={onFile}
              data-testid="receipt-file"
            />
          </label>
        ) : (
          <button
            type="button"
            className={buttonClass('primary', 'w-full')}
            disabled={disabled || mode !== 'live'}
            onClick={() => void shoot()}
          >
            {SHUTTER_LABEL}
          </button>
        )}
        <label
          className={buttonClass(
            'secondary',
            `w-full focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-brand ${disabled ? 'pointer-events-none opacity-50' : ''}`,
          )}
        >
          {GALLERY_LABEL}
          <input
            type="file"
            accept="image/*"
            className="sr-only"
            disabled={disabled}
            onChange={onFile}
            data-testid="receipt-gallery"
          />
        </label>
      </div>
      <p className="text-sm text-ink-muted">{RECEIPT_RETENTION_NOTICE}</p>
    </div>
  );
}
