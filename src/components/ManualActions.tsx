type ManualActionsProps = {
  disabled: boolean;
  /** Alasan tombol mati, misalnya "Alat offline" atau "Menunggu ACK". */
  note?: string | null;
  lampOn: boolean;
  onBird: () => void;
  onLamp: () => void;
};

const BIRD_ICON =
  "M3.5 8.2h1.9L8.6 5.6v8.8L5.4 11.8H3.5zM11.4 7.6a3.3 3.3 0 0 1 0 4.8M13.4 5.7a6 6 0 0 1 0 8.6";
const LAMP_ICON =
  "M10 3.4a4.1 4.1 0 0 0-2.4 7.4c.5.4.8 1 .8 1.6h3.2c0-.6.3-1.2.8-1.6A4.1 4.1 0 0 0 10 3.4ZM8.4 14.6h3.2M9.1 16.5h1.8";

type ActionProps = {
  label: string;
  icon: string;
  tone: "primary" | "danger";
  disabled: boolean;
  onClick: () => void;
};

function ActionButton({ label, icon, tone, disabled, onClick }: ActionProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`flex min-h-[48px] items-center justify-center gap-1.5 rounded-control px-2 text-[12px] font-bold leading-tight transition ${
        disabled
          ? "bg-paper-2 text-ink-soft"
          : tone === "danger"
            ? "bg-danger text-danger-ink hover:opacity-90"
            : "bg-action text-action-ink hover:opacity-90"
      }`}
    >
      <svg viewBox="0 0 20 20" className="h-4 w-4 shrink-0" aria-hidden="true">
        <path
          d={icon}
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
      </svg>
      <span>{label}</span>
    </button>
  );
}

/**
 * Kendali manual: dua aksi langsung, terpisah dari bagian pemantauan. Tombol
 * dinonaktifkan saat alat tidak melapor, dan alasannya ditulis sekali di judul
 * kartu, bukan diulang di kedua tombol.
 */
export default function ManualActions({
  disabled,
  note,
  lampOn,
  onBird,
  onLamp,
}: ManualActionsProps) {
  return (
    <section
      aria-labelledby="manual-title"
      className="mt-2.5 rounded-panel border border-line bg-surface px-3 pb-3 pt-2.5"
    >
      <div className="flex items-center justify-between gap-2">
        <h2
          id="manual-title"
          className="shrink-0 text-[10px] font-semibold uppercase tracking-[0.16em] text-ink-soft"
        >
          Kendali manual
        </h2>
        {note && (
          <span role="status" className="truncate text-[10.5px] font-medium text-ink-soft">
            {note}
          </span>
        )}
      </div>

      <div className="mt-2 grid grid-cols-2 gap-2">
        <ActionButton
          label="Jalankan pengusir"
          icon={BIRD_ICON}
          tone="primary"
          disabled={disabled}
          onClick={onBird}
        />
        <ActionButton
          label={lampOn ? "Padamkan lampu" : "Nyalakan lampu"}
          icon={LAMP_ICON}
          tone={lampOn ? "danger" : "primary"}
          disabled={disabled}
          onClick={onLamp}
        />
      </div>
    </section>
  );
}