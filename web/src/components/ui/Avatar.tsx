'use client';
// WF `(O)` 아바타. 계정 프로필 이미지가 있으면 표시하고, 없거나 로드 실패 시 이름 첫 글자로 폴백한다.
import { useState } from 'react';

export function Avatar({ name, image = null }: { name: string; image?: string | null }) {
  const [failed, setFailed] = useState(false);

  if (image && !failed) {
    return (
      /* eslint-disable-next-line @next/next/no-img-element */
      <img
        src={image}
        alt=""
        aria-hidden="true"
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="h-9 w-9 shrink-0 rounded-full border border-line object-cover"
      />
    );
  }

  return (
    <span
      aria-hidden="true"
      className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-peach-soft text-sm font-bold text-terra-strong"
    >
      {Array.from(name)[0] ?? ''}
    </span>
  );
}
