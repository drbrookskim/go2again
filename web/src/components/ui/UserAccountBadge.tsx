'use client';
// 로그인된 사용자 아바타 아이콘(설정 화면 /me로 이동). Google 프로필 이미지가 있으면 우선 표시하고, 없으면 이름 첫 글자.
import Link from 'next/link';
import { useState } from 'react';
import { SketchUser } from '@/components/ui/SketchIcons';

export function UserAccountBadge({
  name,
  image = null,
}: {
  name?: string | null;
  image?: string | null;
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const trimmed = name?.trim() ?? '';
  const initial = trimmed ? Array.from(trimmed)[0] : '';
  const label = trimmed ? `${trimmed} 계정 · 설정으로 이동` : '로그인됨 · 설정으로 이동';
  const tip = trimmed ? `${trimmed} · 설정` : '로그인됨 · 설정';
  const showImage = Boolean(image && !imgFailed);

  return (
    <Link
      href="/me"
      aria-label={label}
      title={label}
      data-testid="logged-in-user-badge"
      className="group relative inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-brand/50 bg-brand-soft text-sm font-bold text-brand transition hover:border-brand hover:bg-brand/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
    >
      {showImage ? (
        /* eslint-disable-next-line @next/next/no-img-element */
        <img
          src={image!}
          alt=""
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="h-full w-full rounded-full object-cover"
        />
      ) : initial ? (
        <span aria-hidden="true">{initial}</span>
      ) : (
        <SketchUser size={18} />
      )}
      <span
        aria-hidden="true"
        className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full border-2 border-surface bg-emerald-500"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute right-0 top-full z-30 mt-1.5 whitespace-nowrap rounded-md border border-line bg-surface px-2 py-1 text-[11px] font-medium text-ink opacity-0 shadow-float transition group-hover:opacity-100 group-focus-visible:opacity-100"
      >
        {tip}
      </span>
    </Link>
  );
}
