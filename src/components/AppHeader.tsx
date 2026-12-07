"use client";

import { useState } from "react";
import MenuSheet from "@/components/MenuSheet";

type AppHeaderProps = {
  /** Teks di kanan header: nama produk di beranda, nama halaman di halaman lain. */
  label: string;
};

/**
 * Header bersama untuk semua halaman. Hanya berisi tombol Menu dan satu teks
 * pendek: nama produk di beranda, nama halaman di halaman lain.
 */
export default function AppHeader({ label }: AppHeaderProps) {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <>
      <header className="mb-3 flex h-11 items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => setMenuOpen(true)}
          aria-expanded={menuOpen}
          aria-controls="app-menu"
          aria-haspopup="dialog"
          className="inline-flex h-11 shrink-0 items-center gap-2 rounded-control border border-line bg-surface px-3 text-[13px] font-semibold text-ink transition hover:border-ink-soft"
        >
          <svg viewBox="0 0 20 20" className="h-4 w-4" aria-hidden="true">
            <path
              d="M3 5.5h14M3 10h14M3 14.5h14"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
            />
          </svg>
          <span>Menu</span>
        </button>

        <span className="truncate text-[10.5px] font-semibold uppercase tracking-[0.18em] text-ink-soft">
          {label}
        </span>
      </header>

      <MenuSheet open={menuOpen} onOpenChange={setMenuOpen} />
    </>
  );
}