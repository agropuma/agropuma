type ClockSource = "rtc" | "ntp" | "device";

type ModePanelProps = {
  /** Mode yang sedang berlaku. Null hanya sesaat sebelum jam tersedia. */
  mode: "Siang" | "Malam" | null;
  /** Jam sistem berjalan, bentuk 08:30:15. */
  clock: string;
  clockSource: ClockSource | null;
  online: boolean;
  /** Keterangan saat alat tidak melapor, misalnya "Belum pernah terhubung". */
  lastSeen: string;
  override?: {
    remainingSeconds: number;
    showCountdown: boolean;
  } | null;
};

// Sumber jam ditulis apa adanya: RTC alat, NTP, atau jam ponsel bila keduanya
// tidak tersedia. Ini urutan yang benar-benar dipakai, bukan hiasan.
const SOURCE_LABEL: Record<ClockSource, string> = {
  rtc: "RTC alat",
  ntp: "NTP",
  device: "Jam ponsel",
};

const SUN =
  "M10 4.6v1.6M13.8 6.2l-1.1 1.1M15.4 10h-1.6M6.2 6.2l1.1 1.1M4.6 10h1.6M10 7.4a2.6 2.6 0 1 0 0 5.2 2.6 2.6 0 0 0 0-5.2";
const MOON = "M12.6 5.1a5.4 5.4 0 1 0 2.5 9.6 6.2 6.2 0 0 1-2.5-9.6Z";

function countdownText(seconds: number) {
  const minutes = Math.floor(seconds / 60);
  return `${String(minutes).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
}

/**
 * Instrumen utama: jam sistem dan mode yang sedang berlaku. Jadwal lengkap
 * tidak ditampilkan di sini, cukup mode aktifnya; rentang jam tinggal di
 * halaman Pengaturan.
 */
export default function ModePanel({
  mode,
  clock,
  clockSource,
  online,
  lastSeen,
  override,
}: ModePanelProps) {
  return (
    <section className="on-hero rounded-hero bg-hero px-4 pb-3.5 pt-3.5 text-hero-ink">
      <div className="flex items-center justify-between gap-3">
        <span className="inline-flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-hero-soft">
          <span aria-hidden="true" className="straw-rule" />
          Waktu sistem
        </span>

        <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.1em] text-hero-soft">
          <span
            aria-hidden="true"
            className={`h-2 w-2 shrink-0 rounded-full ${
              online ? "bg-hero-accent" : "border border-hero-accent"
            }`}
          />
          {online ? "Terhubung" : "Offline"}
        </span>
      </div>

      <div className="mt-3 flex items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[9.5px] font-semibold uppercase tracking-[0.18em] text-hero-soft">
            Mode sekarang
          </p>
          <p className="mt-1 flex items-center gap-2 text-[26px] font-extrabold leading-none tracking-[-0.02em] min-[360px]:text-[28px]">
            <svg
              viewBox="0 0 20 20"
              className="h-5 w-5 shrink-0 text-hero-accent"
              aria-hidden="true"
            >
              <path
                d={mode === "Malam" ? MOON : SUN}
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                fill="none"
              />
            </svg>
            {mode ?? "--"}
          </p>
        </div>

        <div className="shrink-0 text-right">
          <p className="text-[9.5px] font-semibold uppercase tracking-[0.18em] text-hero-soft">
            Jam
          </p>
          <p className="tnum mt-1 text-[26px] font-extrabold leading-none tracking-[-0.03em] min-[360px]:text-[28px]">
            {clock}
          </p>
          <p className="mt-1.5 text-[9.5px] font-semibold uppercase tracking-[0.14em] text-hero-soft">
            {clockSource ? SOURCE_LABEL[clockSource] : "\u00a0"}
          </p>
        </div>
      </div>

      {!online && <p className="mt-2 text-[11px] text-hero-soft">{lastSeen}</p>}

      {override && (
        <div className="mt-2.5 flex items-center justify-between gap-3 border-t border-hero-line pt-2.5">
          <span className="text-[11.5px] font-medium text-hero-soft">
            Kontrol manual tersisa
          </span>
          <span className="tnum text-[14px] font-bold">
            {override.showCountdown
              ? countdownText(override.remainingSeconds)
              : "\u00a0\u00a0:\u00a0\u00a0"}
          </span>
        </div>
      )}
    </section>
  );
}