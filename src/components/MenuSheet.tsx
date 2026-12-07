"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import BrandMark from "@/components/BrandMark";
import { BRANDING } from "@/lib/branding";

const PANEL_WIDTH = 288;
// Geseran di bawah ini dianggap tap, bukan niat membuka atau menutup.
const OPEN_THRESHOLD = 56;
// Baru setelah jari bergerak sejauh ini arah geseran ditentukan.
const AXIS_LOCK = 10;

const items = [
  {
    label: "Beranda",
    href: "/",
    detail: "Keadaan alat dan kendali manual",
    path: "M3 9.5 10 4l7 5.5V16a1 1 0 0 1-1 1h-3.5v-5h-5v5H4a1 1 0 0 1-1-1Z",
  },
  {
    label: "Pengaturan",
    href: "/pengaturan",
    detail: "Jam mode siang dan malam",
    path: "M10 3.2a6.8 6.8 0 1 0 0 13.6 6.8 6.8 0 0 0 0-13.6M10 6.6V10l2.7 1.6",
  },
];

type MenuSheetProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

/**
 * Panel menu. Pembukaannya bisa lewat tombol Menu atau geseran ke kanan di
 * mana pun pada halaman, penutupannya lewat geseran ke kiri, tap di luar
 * panel, atau tombol Escape.
 *
 * Gestur sengaja ditangani di tingkat dokumen, bukan pada satu strip tipis di
 * tepi layar: di ponsel jari jarang mendarat tepat di 24 px pertama, dan
 * pointer capture pada elemen kecil gampang dilepas browser saat halaman
 * mulai menggulir.
 */
export default function MenuSheet({ open, onOpenChange }: MenuSheetProps) {
  const pathname = usePathname();
  const panelRef = useRef<HTMLDivElement>(null);
  const restoreRef = useRef<HTMLElement | null>(null);
  const changeRef = useRef(onOpenChange);
  const openRef = useRef(open);
  const offsetRef = useRef(-PANEL_WIDTH);
  const gesture = useRef<{
    type: "open" | "close";
    startX: number;
    startY: number;
    axis: "none" | "x" | "y";
    base: number;
    moved: boolean;
  } | null>(null);
  // Setelah menggeser panel, klik yang ikut terlepas jangan sampai menekan
  // tombol di bawahnya.
  const suppressClickUntil = useRef(0);
  const [dragOffset, setDragOffset] = useState<number | null>(null);

  useEffect(() => {
    changeRef.current = onOpenChange;
  }, [onOpenChange]);

  useEffect(() => {
    openRef.current = open;
    if (!open) offsetRef.current = -PANEL_WIDTH;
  }, [open]);

  useEffect(() => {
    const cancel = () => {
      gesture.current = null;
      setDragOffset(null);
    };

    const onDown = (event: PointerEvent) => {
      if (event.pointerType === "mouse" && event.button !== 0) return;
      const inPanel = panelRef.current?.contains(event.target as Node) ?? false;
      const isOpen = openRef.current;

      if (!isOpen) {
        if (inPanel) return;
        // Gestur membuka dimulai dari keadaan tertutup.
        gesture.current = {
          type: "open",
          startX: event.clientX,
          startY: event.clientY,
          axis: "none",
          base: -PANEL_WIDTH,
          moved: false,
        };
        offsetRef.current = -PANEL_WIDTH;
        setDragOffset(-PANEL_WIDTH);
        return;
      }

      // Saat panel terbuka, hanya geseran di dalam panel yang diurus di sini.
      // Tap di luar panel ditangani lapisan gelap sebagai penutup.
      if (!inPanel) return;
      gesture.current = {
        type: "close",
        startX: event.clientX,
        startY: event.clientY,
        axis: "none",
        base: 0,
        moved: false,
      };
      offsetRef.current = 0;
      setDragOffset(0);
    };

    const onMove = (event: PointerEvent) => {
      const current = gesture.current;
      if (!current) return;

      const dx = event.clientX - current.startX;
      const dy = event.clientY - current.startY;

      if (current.axis === "none") {
        if (Math.abs(dx) < AXIS_LOCK && Math.abs(dy) < AXIS_LOCK) return;
        // Geseran tegak dibiarkan ke halaman supaya daftar tetap bisa digulir.
        current.axis = Math.abs(dx) > Math.abs(dy) * 1.2 ? "x" : "y";
        if (current.axis === "y") {
          cancel();
          return;
        }
      }

      const next = Math.min(0, Math.max(-PANEL_WIDTH, current.base + dx));
      offsetRef.current = next;
      current.moved = true;
      setDragOffset(next);
    };

    const onUp = () => {
      const current = gesture.current;
      gesture.current = null;
      setDragOffset(null);
      if (!current) return;

      if (current.moved) suppressClickUntil.current = Date.now() + 350;
      if (current.axis !== "x") return;

      const value = offsetRef.current;
      const isOpen = openRef.current;
      // Membuka cukup geseran pendek, menutup butuh lebih dari separuh panel
      // sudah keluar layar.
      const shouldOpen = isOpen
        ? value > -PANEL_WIDTH / 2
        : value > -PANEL_WIDTH + OPEN_THRESHOLD;
      if (shouldOpen !== isOpen) changeRef.current(shouldOpen);
    };

    const onClickCapture = (event: MouseEvent) => {
      if (Date.now() >= suppressClickUntil.current) return;
      event.preventDefault();
      event.stopPropagation();
    };

    // Jaring pengaman untuk ponsel: begitu arahnya mendatar, jangan biarkan
    // browser mengubahnya jadi gulir atau gestur kembali.
    const onTouchMove = (event: TouchEvent) => {
      if (gesture.current?.axis === "x" && event.cancelable) {
        event.preventDefault();
      }
    };

    window.addEventListener("pointerdown", onDown);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", cancel);
    window.addEventListener("touchmove", onTouchMove, { passive: false });
    document.addEventListener("click", onClickCapture, true);

    return () => {
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", cancel);
      window.removeEventListener("touchmove", onTouchMove);
      document.removeEventListener("click", onClickCapture, true);
    };
  }, []);

  useEffect(() => {
    if (!open) return;

    restoreRef.current = document.activeElement as HTMLElement | null;
    document.body.style.overflow = "hidden";

    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") changeRef.current(false);
    };
    document.addEventListener("keydown", onKey);

    const focusTimer = window.setTimeout(() => {
      panelRef.current?.querySelector<HTMLElement>("nav a, nav button")?.focus();
    }, 0);

    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
      window.clearTimeout(focusTimer);
      restoreRef.current?.focus();
    };
  }, [open]);

  const offset = dragOffset ?? (open ? 0 : -PANEL_WIDTH);
  const progress = Math.min(1, Math.max(0, 1 + offset / PANEL_WIDTH));
  const dragging = dragOffset !== null;

  return (
    <>
      <div
        aria-hidden="true"
        onClick={() => onOpenChange(false)}
        style={{ opacity: progress }}
        className={`fixed inset-0 z-40 bg-black/45 ${
          progress > 0 ? "" : "pointer-events-none"
        }`}
      />

      <div
        ref={panelRef}
        id="app-menu"
        role="dialog"
        aria-modal="true"
        aria-label="Menu utama"
        aria-hidden={!open}
        inert={!open}
        style={{
          transform: `translateX(${offset}px)`,
          touchAction: "pan-y pinch-zoom",
        }}
        className={`fixed left-0 top-0 z-50 flex h-full w-[288px] flex-col border-r border-line bg-surface ${
          dragging ? "" : "transition-transform duration-300 ease-out"
        }`}
      >
        <div className="flex items-start justify-between gap-3 border-b border-line px-4 pb-3.5 pt-4">
          <div className="min-w-0">
            <BrandMark className="block text-[21px] tracking-[0.005em]" />
            <p className="mt-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-ink-soft">
              {BRANDING.productLongName}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            aria-label="Tutup menu"
            className="flex h-11 w-11 items-center justify-center rounded-control text-ink-soft transition hover:bg-paper-2 hover:text-ink"
          >
            <svg viewBox="0 0 20 20" className="h-4 w-4" aria-hidden="true">
              <path
                d="M5 5l10 10M15 5L5 15"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
              />
            </svg>
          </button>
        </div>

        <nav aria-label="Navigasi utama" className="flex-1 overflow-y-auto overflow-x-hidden p-2">
          <ul className="space-y-1">
            {items.map((item) => {
              const active = pathname === item.href;
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={() => onOpenChange(false)}
                    aria-current={active ? "page" : undefined}
                    className={`flex items-center gap-3 rounded-control px-2.5 py-2.5 transition ${
                      active ? "bg-field-soft" : "hover:bg-paper-2"
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-control ${
                        active ? "bg-field text-action-ink" : "bg-paper-2 text-ink-soft"
                      }`}
                    >
                      <svg viewBox="0 0 20 20" className="h-4 w-4">
                        <path
                          d={item.path}
                          stroke="currentColor"
                          strokeWidth="1.6"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          fill="none"
                        />
                      </svg>
                    </span>
                    <span className="min-w-0">
                      <span
                        className={`block text-[14.5px] ${
                          active ? "font-bold text-ink" : "font-semibold text-ink-soft"
                        }`}
                      >
                        {item.label}
                      </span>
                      <span className="mt-0.5 block text-[11.5px] leading-snug text-ink-soft">
                        {item.detail}
                      </span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="border-t border-line px-4 py-3">
          <BrandMark className="block text-[13px]" />
          <p className="mt-1 text-[10.5px] leading-relaxed text-ink-soft">
            © 2026 {BRANDING.productName}
          </p>
          <p className="mt-0.5 text-[10px] leading-relaxed text-ink-soft">
            {BRANDING.productLongName}
          </p>
        </div>
      </div>
    </>
  );
}