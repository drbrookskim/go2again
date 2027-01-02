'use client';
// 원형 베이스 + tick-02(SketchTick) 커스텀 접근성 체크박스.
// 네이티브 <input type="checkbox" className="sr-only">를 유지해 키보드(Space)·스크린리더 호환성을 100% 보장한다.
import { SketchTick } from './SketchIcons';

type Props = {
  checked: boolean;
  disabled?: boolean;
  ariaLabel?: string;
  onChange: (checked: boolean) => void;
  className?: string;
};

export function CircularCheckbox({
  checked,
  disabled = false,
  ariaLabel,
  onChange,
  className = '',
}: Props) {
  return (
    <span className={`relative inline-flex shrink-0 items-center justify-center ${className}`}>
      <input
        type="checkbox"
        aria-label={ariaLabel}
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
        className="peer sr-only"
      />
      <span
        aria-hidden="true"
        className={`flex h-6 w-6 items-center justify-center rounded-full border-2 transition-all duration-150 peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-brand ${
          disabled
            ? checked
              ? 'border-line bg-surface-2 text-ink-muted'
              : 'border-line/60 bg-surface-2/40 text-transparent'
            : checked
              ? 'scale-[1.02] border-brand bg-brand text-brand-ink shadow-sm'
              : 'border-line bg-surface-2/60 text-transparent group-hover:border-brand/55'
        }`}
      >
        <SketchTick
          size={13}
          className={`transition-transform duration-150 ${checked ? 'scale-100 opacity-100' : 'scale-75 opacity-0'}`}
        />
      </span>
    </span>
  );
}
