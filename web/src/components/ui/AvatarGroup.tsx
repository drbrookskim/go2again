'use client';
// 아바타 그룹: 겹쳐진 원형 프로필 목록(이미지 · 이니셜/아이콘 폴백 · 얇은 링 · 호버 이름 툴팁 · +N 초과 카운트 · 접근성).
import { useState } from 'react';
import { SketchUser } from './SketchIcons';

export type AvatarGroupItem = {
  id: string;
  name: string;
  image?: string | null;
  highlight?: boolean;
};

type AvatarSize = 'sm' | 'md';

const SIZE_STYLES: Record<AvatarSize, { circle: string; overlap: string; icon: number; countText: string }> = {
  sm: {
    circle: 'h-[22px] w-[22px] text-[10px]',
    overlap: '-space-x-1.5',
    icon: 11,
    countText: 'text-[9px]',
  },
  md: {
    circle: 'h-7 w-7 text-[11px]',
    overlap: '-space-x-2',
    icon: 14,
    countText: 'text-[10px]',
  },
};

function AvatarCircle({
  item,
  size,
  zIndex,
}: {
  item: AvatarGroupItem;
  size: AvatarSize;
  zIndex: number;
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const spec = SIZE_STYLES[size];
  const initial = Array.from(item.name.trim())[0] ?? '';
  const tone = item.highlight
    ? 'border-brand/45 bg-brand-soft text-brand'
    : 'border-line bg-surface-2 text-ink-muted';

  return (
    <span
      title={item.name}
      style={{ zIndex }}
      className="group/avatar relative inline-flex shrink-0 rounded-full ring-[1.5px] ring-surface transition-transform duration-150 hover:z-30 hover:-translate-y-0.5"
    >
      {item.image && !imgFailed ? (
        /* eslint-disable-next-line @next/next/no-img-element */
        <img
          src={item.image}
          alt={item.name}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className={`${spec.circle} shrink-0 rounded-full border border-line/80 object-cover`}
        />
      ) : (
        <span
          aria-hidden="true"
          className={`${spec.circle} ${tone} inline-flex shrink-0 items-center justify-center rounded-full border font-bold leading-none`}
        >
          {initial || <SketchUser size={spec.icon} />}
        </span>
      )}

      {/* 호버 시 이름 툴팁 */}
      <span
        role="tooltip"
        aria-hidden="true"
        className="pointer-events-none absolute bottom-full left-1/2 z-40 mb-1.5 -translate-x-1/2 whitespace-nowrap rounded-md border border-line bg-canvas/95 px-2 py-0.5 text-[10px] font-bold leading-tight text-ink opacity-0 shadow-md transition-opacity duration-150 group-hover/avatar:opacity-100"
      >
        {item.name}
      </span>
    </span>
  );
}

export function AvatarGroup({
  items,
  max = 3,
  size = 'sm',
  /** true이면 우측 항목이 가장 위로 오도록 캐스캐이드(좌측=이전/아래, 우측=최신/위)한다 */
  reverseOrder = false,
  label = '참여자',
}: {
  items: AvatarGroupItem[];
  max?: number;
  size?: AvatarSize;
  reverseOrder?: boolean;
  label?: string;
}) {
  if (items.length === 0) return null;

  const spec = SIZE_STYLES[size];
  const visible = items.slice(0, max);
  const displayOrder = reverseOrder ? [...visible].reverse() : visible;
  const overflowItems = items.slice(max);
  const overflowCount = overflowItems.length;

  const visibleNames = visible.map((i) => i.name).join(', ');
  const ariaLabel =
    overflowCount > 0
      ? `${label}: ${visibleNames} 외 ${overflowCount}명`
      : `${label}: ${visibleNames}`;

  return (
    <span
      role="group"
      aria-label={ariaLabel}
      className={`inline-flex shrink-0 items-center ${spec.overlap}`}
    >
      {displayOrder.map((item, idx) => (
        <AvatarCircle
          key={`${item.id}-${idx}`}
          item={item}
          size={size}
          zIndex={idx + 1}
        />
      ))}

      {overflowCount > 0 ? (
        <span
          title={overflowItems.map((i) => i.name).join(', ')}
          style={{ zIndex: displayOrder.length + 1 }}
          className={`group/avatar relative inline-flex ${spec.circle} ${spec.countText} shrink-0 items-center justify-center rounded-full border border-brand/40 bg-brand-soft font-bold leading-none tabular-nums text-brand ring-[1.5px] ring-surface`}
        >
          <span aria-hidden="true">+{overflowCount}</span>
          <span
            role="tooltip"
            aria-hidden="true"
            className="pointer-events-none absolute bottom-full left-1/2 z-40 mb-1.5 -translate-x-1/2 whitespace-nowrap rounded-md border border-line bg-canvas/95 px-2 py-0.5 text-[10px] font-bold leading-tight text-ink opacity-0 shadow-md transition-opacity duration-150 group-hover/avatar:opacity-100"
          >
            {overflowItems.map((i) => i.name).join(', ')}
          </span>
        </span>
      ) : null}
    </span>
  );
}
