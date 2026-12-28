'use client';
// 삭제 확인용 공통 대화상자(모달). Esc·바깥 탭·취소 버튼으로 닫고, 확인 시 onConfirm 호출.
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';

type Props = {
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  busy?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
};

export function ConfirmDeleteDialog({
  title,
  description,
  confirmLabel = '삭제',
  cancelLabel = '취소',
  busy = false,
  onCancel,
  onConfirm,
}: Props) {
  return (
    <Dialog
      title={title}
      variant="center"
      busy={busy}
      onClose={busy ? undefined : onCancel}
      testId="confirm-delete-dialog"
    >
      <p className="text-sm leading-relaxed text-ink-muted">{description}</p>
      <div className="grid grid-cols-2 gap-2.5 pt-1">
        <Button variant="secondary" disabled={busy} onClick={onCancel}>
          {cancelLabel}
        </Button>
        <Button variant="accent" disabled={busy} aria-busy={busy || undefined} onClick={onConfirm}>
          {busy ? '삭제 중' : confirmLabel}
        </Button>
      </div>
    </Dialog>
  );
}
