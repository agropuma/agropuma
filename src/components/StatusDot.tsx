type Tone = "online" | "active" | "idle" | "offline";

const dotClass: Record<Tone, string> = {
  online: "bg-field",
  active: "bg-field",
  idle: "bg-ink-soft",
  offline: "bg-clay",
};

// Titik ini hanya menandai keadaan nyata perangkat, tidak berdenyut,
// supaya tidak bersaing dengan angka waktu yang perlu dibaca sekilas.
export default function StatusDot({ tone }: { tone: Tone }) {
  return (
    <span
      aria-hidden="true"
      className={`inline-block h-2 w-2 shrink-0 rounded-full ${dotClass[tone]}`}
    />
  );
}
