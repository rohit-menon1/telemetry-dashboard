import { useLayoutEffect, useRef, type ReactNode } from 'react';

interface Props {
  open: boolean;
  title: string;
  role?: 'dialog' | 'alertdialog';
  busy?: boolean;
  onClose: () => void;
  children: ReactNode;
}

// Native <dialog>: the browser traps focus, handles Escape and returns focus on close.
export function Modal({ open, title, role = 'dialog', busy = false, onClose, children }: Props) {
  const ref = useRef<HTMLDialogElement>(null);

  useLayoutEffect(() => {
    if (!open) return;
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      className="dialog"
      role={role}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) onClose();
      }}
      onClose={() => {
        if (!open || ref.current?.open) return;
        if (busy) ref.current?.showModal();
        else onClose();
      }}
    >
      <h2>{title}</h2>
      {children}
    </dialog>
  );
}
