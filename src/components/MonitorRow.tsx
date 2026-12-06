import StatusDot from "@/components/StatusDot";

type MonitorRowProps = {
  title: string;
  /** Gambar alat, bukan hiasan: membedakan dua baris dengan cepat. */
  icon: "bird" | "lamp";
  /** Keadaan alat saat ini. Kosongkan saat alat tidak melapor. */
  state?: string;
  tone: "active" | "idle" | "offline";
  /** Jadwal berikutnya atau alasannya, dalam satu baris pendek. */
  detail: string;
};

const ICONS: Record<MonitorRowProps["icon"], string> = {
  // Alat ini bekerja dengan bunyi, jadi gambarnya pengeras suara, bukan burung.
  bird: "M3.5 8.2h1.9L8.6 5.6v8.8L5.4 11.8H3.5zM11.4 7.6a3.3 3.3 0 0 1 0 4.8M13.4 5.7a6 6 0 0 1 0 8.6",
  lamp: "M10 3.4a4.1 4.1 0 0 0-2.4 7.4c.5.4.8 1 .8 1.6h3.2c0-.6.3-1.2.8-1.6A4.1 4.1 0 0 0 10 3.4ZM8.4 14.6h3.2M9.1 16.5h1.8",
};

/**
 * Satu baris pemantauan: nama alat, keadaan sekarang, dan kapan alat bekerja
 * berikutnya. Tidak ada tombol di sini; kendali ada di kartu terpisah supaya
 * keadaan dan aksi tidak tertukar.
 */
export default function MonitorRow({ title, icon, state, tone, detail }: MonitorRowProps) {
  return (
    <div className="flex items-center gap-3 px-3.5 py-2.5">
      <span
        aria-hidden="true"
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-control bg-field-soft text-field"
      >
        <svg viewBox="0 0 20 20" className="h-[18px] w-[18px]">
          <path
            d={ICONS[icon]}
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
        </svg>
      </span>

      <div className="min-w-0 flex-1">
        <p className="truncate text-[13.5px] font-bold leading-tight text-ink">{title}</p>
        <p className="mt-0.5 truncate text-[11px] leading-snug text-ink-soft">{detail}</p>
      </div>

      {state && (
        <span className="flex shrink-0 items-center gap-1.5">
          <StatusDot tone={tone} />
          <span className="text-[10px] font-semibold uppercase tracking-[0.08em] text-ink-soft">
            {state}
          </span>
        </span>
      )}
    </div>
  );
}