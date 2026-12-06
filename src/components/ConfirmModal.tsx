"use client";

import { useEffect, useRef } from "react";

type ConfirmModalProps = {
  open: boolean;
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  onConfirm: () => void;
  onCancel: () => void;
};

export default function ConfirmModal({
  open,
  title,
  message,
  confirmText = "Ya",
  cancelText = "Tidak",
  onConfirm,
  onCancel,
}: ConfirmModalProps) {
  const cancelRef = useRef<HTMLButtonElement>(null);
  const restoreRef = useRef<HTMLElement | null>(null);
  const cancelCb = useRef(onCancel);
  useEffect(() => {
    cancelCb.current = onCancel;
  }, [onCancel]);

  useEffect(() => {
    if (!open) return;

    restoreRef.current = document.activeElement as HTMLElement | null;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") cancelCb.current();
    };
    document.addEventListener("keydown", onKey);

    const focusTimer = window.setTimeout(() => cancelRef.current?.focus(), 0);

    return () => {
      document.removeEventListener("keydown", onKey);
      window.clearTimeout(focusTimer);
      restoreRef.current?.focus();
    };
  }, [open]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/45 p-4"
      onClick={onCancel}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-title"
        aria-describedby="confirm-message"
        className="w-full max-w-sm rounded-panel bg-surface p-5"
        onClick={(event) => event.stopPropagation()}
      >
        <h2 id="confirm-title" className="text-[17px] font-bold text-ink">
          {title}
        </h2>

        <p id="confirm-message" className="mt-2 text-[14px] leading-relaxed text-ink-soft">
          {message}
        </p>

        <div className="mt-5 flex gap-2">
          <button
            ref={cancelRef}
            type="button"
            onClick={onCancel}
            className="min-h-[48px] flex-1 rounded-control bg-paper-2 px-4 text-[14px] font-bold text-ink transition hover:opacity-90"
          >
            {cancelText}
          </button>

          <button
            type="button"
            onClick={onConfirm}
            className="min-h-[48px] flex-1 rounded-control bg-action px-4 text-[14px] font-bold text-action-ink transition hover:opacity-90"
          >
            {confirmText}
          </button>
        </div>
      </div>
    </div>
  );
}
