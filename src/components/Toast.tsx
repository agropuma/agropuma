"use client";

import { useEffect, useRef } from "react";

type ToastProps = {
  open: boolean;
  title?: string;
  message: string;
  type?: "success" | "error";
  onClose?: () => void;
};

export default function Toast({
  open,
  title,
  message,
  type = "success",
  onClose,
}: ToastProps) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const restoreRef = useRef<HTMLElement | null>(null);
  const closeCb = useRef(onClose);
  useEffect(() => {
    closeCb.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!open) return;

    restoreRef.current = document.activeElement as HTMLElement | null;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeCb.current?.();
    };
    document.addEventListener("keydown", onKey);

    const focusTimer = window.setTimeout(() => closeRef.current?.focus(), 0);

    return () => {
      document.removeEventListener("keydown", onKey);
      window.clearTimeout(focusTimer);
      restoreRef.current?.focus();
    };
  }, [open]);

  if (!open) return null;

  const success = type === "success";

  return (
    <>
      <div className="fixed inset-0 z-50 bg-black/40" aria-hidden="true" />

      <div className="fixed inset-0 z-50 flex items-center justify-center px-5">
        <div
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="toast-title"
          aria-describedby="toast-message"
          className="w-full max-w-sm rounded-panel bg-surface p-6"
        >
          <p
            className={`text-[13px] font-semibold ${success ? "text-field" : "text-clay"}`}
          >
            {success ? "Berhasil" : "Gagal"}
          </p>

          <h2 id="toast-title" className="mt-1 text-[18px] font-bold text-ink">
            {title ?? (success ? "Perintah berhasil" : "Perintah gagal")}
          </h2>

          <p id="toast-message" className="mt-2 text-[14px] leading-relaxed text-ink-soft">
            {message}
          </p>

          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            className="mt-6 min-h-[48px] w-full rounded-control bg-action px-4 text-[14px] font-bold text-action-ink transition hover:opacity-90"
          >
            Tutup
          </button>
        </div>
      </div>
    </>
  );
}
