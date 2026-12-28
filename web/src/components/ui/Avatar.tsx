// WF `(O)` 아바타. 이름 첫 글자만 보이는 장식 요소(스크린리더에는 이름 텍스트가 따로 읽힌다).
export function Avatar({ name }: { name: string }) {
  return (
    <span
      aria-hidden="true"
      className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-peach-soft text-sm font-bold text-terra-strong"
    >
      {Array.from(name)[0] ?? ''}
    </span>
  );
}
