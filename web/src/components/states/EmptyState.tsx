// 빈 화면 공통 틀. 문구는 화면이 WF 문구 그대로 넘기고, 버튼은 children으로 받는다.
export function EmptyState({ message, children }: { message: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-4 px-4 py-10 text-center">
      <p className="whitespace-pre-line text-base text-ink">{message}</p>
      {children ? <div className="flex flex-wrap justify-center gap-2">{children}</div> : null}
    </div>
  );
}
