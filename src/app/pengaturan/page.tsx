"use client";

import { useEffect, useState } from "react";
import AppHeader from "@/components/AppHeader";
import FieldPlots from "@/components/FieldPlots";
import Toast from "@/components/Toast";
import ConfirmModal from "@/components/ConfirmModal";
import {
  DEFAULT_AGROPUMA_SCHEDULE,
  AGROPUMA_SCHEDULE_STORAGE_KEY,
  getAgropumaMode,
  type AgropumaSchedule,
} from "@/lib/agropumaSchedule";
import { BRANDING } from "@/lib/branding";

// Pilihan jam bulat. Dipakai select, bukan input time bawaan, karena input time
// mengikuti locale browser dan bisa tampil sebagai 06:00 AM. Menit tidak
// ditawarkan karena firmware hanya membaca dua digit jam, jadi 06:30 akan
// dijalankan alat sebagai 06:00.
const TIME_OPTIONS = Array.from(
  { length: 24 },
  (_, hour) => `${String(hour).padStart(2, "0")}:00`,
);

// Jadwal lama bisa berisi menit. Dibulatkan ke jam supaya dashboard dan alat
// menampilkan waktu yang sama.
function hourValue(value: string) {
  const hour = value.slice(0, 2);
  return /^([01]\d|2[0-3])$/.test(hour) ? `${hour}:00` : value;
}

// Nilai dari server bisa saja di luar daftar, jadi tetap ditampilkan agar
// pilihan tidak kosong.
function optionsFor(value: string) {
  return TIME_OPTIONS.includes(value)
    ? TIME_OPTIONS
    : [...TIME_OPTIONS, value].sort();
}

type TimeSelectProps = {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
};

function TimeSelect({ id, label, value, onChange }: TimeSelectProps) {
  return (
    <label htmlFor={id} className="min-w-0 flex-1">
      <span className="block text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-soft">
        {label}
      </span>
      <span className="relative mt-1 block">
        <select
          id={id}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className="tnum h-13 w-full appearance-none rounded-control border border-line-strong bg-surface-2 pl-3 pr-9 text-[17px] font-bold text-ink transition focus:border-field"
        >
          {optionsFor(value).map((time) => (
            <option key={time} value={time}>
              {time}
            </option>
          ))}
        </select>
        <svg
          viewBox="0 0 20 20"
          className="pointer-events-none absolute right-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-soft"
          aria-hidden="true"
        >
          <path
            d="M5 8l5 5 5-5"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
        </svg>
      </span>
    </label>
  );
}

export default function PengaturanPage() {
  const [dayStart, setDayStart] = useState(DEFAULT_AGROPUMA_SCHEDULE.dayStart);
  const [dayEnd, setDayEnd] = useState(DEFAULT_AGROPUMA_SCHEDULE.dayEnd);
  const nightStart = dayEnd;
  const nightEnd = dayStart;

  const [showSuccess, setShowSuccess] = useState(false);
  const [showError, setShowError] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [errorTitle, setErrorTitle] = useState("");
  const [errorMessage, setErrorMessage] = useState("");

  // Tema malam harus sama dengan beranda. Alat yang melapor lebih dulu; bila
  // alat offline atau firmware lama, dipakai jam server dan jadwal tersimpan.
  const [nightMode, setNightMode] = useState(false);

  useEffect(() => {
    let active = true;

    const sync = async () => {
      try {
        const res = await fetch("/api/gateway/status?deviceId=AGROPUMA1", { cache: "no-store" });
        const data = await res.json();
        const reported = String(data?.deviceData?.mode || "");
        if (active && (reported === "SIANG" || reported === "MALAM")) {
          setNightMode(reported === "MALAM");
          return;
        }
      } catch {
        // alat belum melapor, lanjut ke jam server
      }

      try {
        const res = await fetch("/api/time", { cache: "no-store" });
        const data = await res.json();
        if (!active || !data?.epoch) return;
        const wib = new Date(Number(data.epoch) * 1000 + 7 * 3600_000);
        const clock = `${String(wib.getUTCHours()).padStart(2, "0")}:${String(wib.getUTCMinutes()).padStart(2, "0")}`;
        if (active) setNightMode(getAgropumaMode(clock, { dayStart, dayEnd }) === "Malam");
      } catch {
        // biarkan tampilan terakhir
      }
    };

    void sync();
    const timer = setInterval(sync, 60000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [dayStart, dayEnd]);

  useEffect(() => {
    const saved = localStorage.getItem(AGROPUMA_SCHEDULE_STORAGE_KEY);
    if (saved) {
      try {
        const schedule = JSON.parse(saved) as AgropumaSchedule;
        if (schedule.dayStart && schedule.dayEnd) {
          // eslint-disable-next-line react-hooks/set-state-in-effect
          setDayStart(hourValue(schedule.dayStart));
          setDayEnd(hourValue(schedule.dayEnd));
        }
      } catch {
        // abaikan data rusak
      }
    }

    // Sumber utama jadwal adalah server, supaya alat dan dashboard memakai
    // nilai yang sama. localStorage hanya cadangan saat offline.
    void fetch("/api/agropuma/schedule", { cache: "no-store" })
      .then((res) => res.json())
      .then((data) => {
        if (data?.success && data.schedule?.dayStart && data.schedule?.dayEnd) {
          setDayStart(hourValue(data.schedule.dayStart));
          setDayEnd(hourValue(data.schedule.dayEnd));
          localStorage.setItem(
            AGROPUMA_SCHEDULE_STORAGE_KEY,
            JSON.stringify(data.schedule),
          );
        }
      })
      .catch(() => undefined);
  }, []);

  function handleSave() {
    if (dayStart.trim() === "" || dayEnd.trim() === "") {
      setErrorTitle("Data belum lengkap");
      setErrorMessage("Jam mode siang harus diisi.");
      setShowError(true);
      return;
    }

    if (dayStart.replace(":", "") >= dayEnd.replace(":", "")) {
      setErrorTitle("Jam tidak valid");
      setErrorMessage("Jam selesai mode siang harus lebih besar daripada jam mulai.");
      setShowError(true);
      return;
    }

    setShowConfirm(true);
  }

  async function confirmSave() {
    setShowConfirm(false);
    const schedule: AgropumaSchedule = { dayStart, dayEnd };
    localStorage.setItem(AGROPUMA_SCHEDULE_STORAGE_KEY, JSON.stringify(schedule));

    // Simpan ke server lebih dulu: firmware AGROPUMA1 mengambil jadwal dari sini
    // setiap 1 menit, jadi perubahan dashboard benar-benar sampai ke alat.
    try {
      const res = await fetch("/api/agropuma/schedule", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(schedule),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || "Gagal menyimpan jadwal.");
      }
    } catch {
      setErrorTitle("Gagal menyimpan ke server");
      setErrorMessage(
        "Jadwal tersimpan di perangkat ini, tetapi alat belum menerima perubahan. Periksa koneksi lalu simpan lagi.",
      );
      setShowError(true);
      return;
    }

    void fetch("/api/telegram/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        device: BRANDING.productName,
        setting: "JAM_MODE",
        details: `Mode Siang: <b>${dayStart} - ${dayEnd}</b>\nMode Malam: <b>${dayEnd} - ${dayStart}</b>`,
      }),
    }).catch(() => undefined);

    setShowSuccess(true);
  }

  return (
    <main data-mode={nightMode ? "night" : "day"} className="app-bg flex min-h-[100dvh] flex-col px-4 pb-4 pt-3">
      <FieldPlots />

      <div className="relative z-10 mx-auto flex w-full max-w-md flex-1 flex-col">
        <AppHeader label="Pengaturan" />

        <section
          aria-labelledby="jam-title"
          className="rounded-panel border border-line bg-surface p-4"
        >
          <div className="flex items-center gap-2">
            <span aria-hidden="true" className="straw-rule" />
            <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-ink-soft">
              Jadwal otomatis
            </p>
          </div>

          <h1
            id="jam-title"
            className="mt-2 text-[19px] font-extrabold leading-tight tracking-[-0.01em] text-ink"
          >
            Jam mode sistem
          </h1>

          <div className="mt-4 border-t border-line pt-3.5">
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="text-[13.5px] font-bold text-ink">Mode siang</h2>
              <span className="text-[11px] text-ink-soft">Lampu padam</span>
            </div>

            <div className="mt-2 grid grid-cols-2 gap-2">
              <TimeSelect
                id="day-start"
                label="Mulai"
                value={dayStart}
                onChange={setDayStart}
              />
              <TimeSelect
                id="day-end"
                label="Selesai"
                value={dayEnd}
                onChange={setDayEnd}
              />
            </div>
          </div>

          <div className="mt-3 flex items-center justify-between gap-3 rounded-control border border-line bg-paper px-3.5 py-3">
            <div className="min-w-0">
              <p className="text-[13.5px] font-bold text-ink">Mode malam</p>
              <p className="mt-0.5 text-[11px] leading-snug text-ink-soft">
                Kebalikan mode siang
              </p>
            </div>
            <p className="tnum shrink-0 text-[14px] font-bold text-ink-soft">
              {nightStart}
              <span aria-hidden="true" className="px-1">
                -
              </span>
              {nightEnd}
            </p>
          </div>
        </section>

        <button
          type="button"
          onClick={handleSave}
          className="mt-3 min-h-[54px] w-full rounded-control bg-action px-4 text-[14.5px] font-bold text-action-ink transition hover:opacity-90"
        >
          Simpan jadwal
        </button>

        <ConfirmModal
          open={showConfirm}
          title="Simpan jam sistem?"
          message="Jadwal disimpan ke server dan diterapkan ke alat dalam waktu maksimal 5 menit."
          confirmText="Ya, simpan"
          cancelText="Batal"
          onConfirm={confirmSave}
          onCancel={() => setShowConfirm(false)}
        />

        <Toast
          open={showSuccess}
          title="Jadwal tersimpan"
          message="Alat akan mengikuti jadwal baru dalam waktu maksimal 5 menit."
          onClose={() => setShowSuccess(false)}
        />

        <Toast
          open={showError}
          type="error"
          title={errorTitle}
          message={errorMessage}
          onClose={() => setShowError(false)}
        />
      </div>
    </main>
  );
}