"use client";

import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import AppHeader from "@/components/AppHeader";
import ConfirmModal from "@/components/ConfirmModal";
import Toast from "@/components/Toast";
import ModePanel from "@/components/ModePanel";
import MonitorRow from "@/components/MonitorRow";
import ManualActions from "@/components/ManualActions";
import FieldPlots from "@/components/FieldPlots";
import { BRANDING } from "@/lib/branding";
import { parseDeviceRtc, formatWibClock } from "@/lib/agropumaClock";
import { primaryDevice } from "@/data/devices";
import {
  DEFAULT_AGROPUMA_SCHEDULE,
  getNextBirdClock,
  getAgropumaMode,
  AGROPUMA_SCHEDULE_STORAGE_KEY,
  type AgropumaMode,
  type AgropumaSchedule,
} from "@/lib/agropumaSchedule";

// Jam sistem memakai RTC perangkat lebih dulu. Hanya bila RTC rusak atau tidak
// ada, nilainya diambil dari server (/api/time). Jam ponsel jadi pilihan
// terakhir, dan sumbernya selalu ditulis di panel.
type ClockSource = "rtc" | "ntp" | "device";

const DEVICE_ID = "AGROPUMA1";

function ageText(seconds: number) {
  if (seconds < 90) return `${Math.max(1, Math.round(seconds))} detik`;
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} menit`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} jam`;
  return `${Math.round(hours / 24)} hari`;
}

export default function HomePage() {
  const [isMounted, setIsMounted] = useState(false);
  const lastNotifiedMode = useRef<string | null>(null);
  const [agropumaSchedule, setAgropumaSchedule] = useState<AgropumaSchedule>(DEFAULT_AGROPUMA_SCHEDULE);

  // Nilai awal sengaja deterministik: render di server dan render pertama di
  // browser harus sama. Cache localStorage dibaca di effect, bukan di sini.
  const [realtimeData, setRealtimeData] = useState<{
    rtcTime: string;
    ledStatus: boolean;
    birdStatus: boolean;
  }>({ rtcTime: "", ledStatus: false, birdStatus: false });

  // Cache bukan bukti device masih hidup; tunggu heartbeat cloud terbaru.
  const [isOffline, setIsOffline] = useState(true);
  const [lastDataTimestamp, setLastDataTimestamp] = useState<number>(0);
  const [nowTick, setNowTick] = useState<number>(0);

  // Jam sistem dan mode hanya boleh dihitung dari waktu alat, bukan dari cache.
  const [clockBase, setClockBase] = useState<{
    epoch: number;
    at: number;
    source: ClockSource;
  } | null>(null);
  const [nowMs, setNowMs] = useState(0);

  const [showBirdModal, setShowBirdModal] = useState(false);
  const [showLampModal, setShowLampModal] = useState(false);

  // Mode dan sisa kontrol manual berasal dari heartbeat alat, bukan dari
  // hitungan atau cache perangkat yang sedang dibuka. Karena itu semua
  // perangkat menampilkan nilai yang sama.
  const [deviceMode, setDeviceMode] = useState<AgropumaMode | null>(null);
  const [overrideSeconds, setOverrideSeconds] = useState(0);
  const [overrideSeenAt, setOverrideSeenAt] = useState(0);
  const overrideConfirmed = useRef(false);

  // Jam berjalan tiap detik. Epoch dasar berasal dari RTC atau server, jadi
  // tampilan tidak bergantung pada jam ponsel pengguna.
  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  // NTP: cadangan saat RTC perangkat tidak ada atau rusak. Nilai dari server
  // dipakai lebih dulu karena sumbernya sama dengan yang dipakai firmware.
  useEffect(() => {
    let active = true;

    const sync = async () => {
      try {
        const res = await fetch("/api/time", { cache: "no-store" });
        const data = await res.json();
        if (!active) return;
        if (!data?.success || !data.epoch) throw new Error("Waktu server tidak sah");

        setClockBase((prev) =>
          prev && prev.source === "rtc"
            ? prev
            : { epoch: Number(data.epoch) * 1000, at: Date.now(), source: "ntp" },
        );
      } catch {
        if (!active) return;
        setClockBase((prev) =>
          prev && prev.source !== "device"
            ? prev
            : { epoch: Date.now(), at: Date.now(), source: "device" },
        );
      }
    };

    void sync();
    const interval = setInterval(sync, 300000);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, []);

  // Detik yang sudah lewat sejak sumber jam terakhir dibaca. Sebelum tick
  // pertama nilainya nol, jadi jam langsung tampil tanpa menunggu satu detik.
  // Bila RTC dan server sama-sama belum menjawab, jam ponsel dipakai sebagai
  // angka sementara, dan sumbernya ikut ditulis supaya tidak menyesatkan.
  const fallbackBase = nowMs > 0 ? { epoch: nowMs, at: nowMs, source: "device" as const } : null;
  const clockBaseUsed = clockBase ?? fallbackBase;
  const elapsedMs =
    clockBaseUsed && nowMs > clockBaseUsed.at ? nowMs - clockBaseUsed.at : 0;
  const systemClock = clockBaseUsed
    ? formatWibClock(clockBaseUsed.epoch + elapsedMs)
    : "--:--";
  const systemHourMinute = clockBaseUsed ? systemClock : null;

  const scheduledMode = systemHourMinute
    ? getAgropumaMode(systemHourMinute, agropumaSchedule)
    : "Malam";
  // Selama alat melapor, mode alat yang dipakai. Jadwal di halaman ini hanya
  // berlaku saat alat offline atau firmware belum mengirim mode.
  const currentMode = deviceMode ?? scheduledMode;
  const defaultLampState = currentMode === "Malam";

  // Sisa kontrol manual dihitung dari detik yang dilaporkan alat, jadi semua
  // perangkat menunjukkan angka yang sama dan berhenti pada saat yang sama.
  const remainingSeconds =
    overrideSeconds > 0 && nowMs > overrideSeenAt
      ? Math.max(0, overrideSeconds - Math.floor((nowMs - overrideSeenAt) / 1000))
      : overrideSeconds;
  const manualOverride = remainingSeconds > 0;
  const nextBirdClock = systemHourMinute
    ? getNextBirdClock(systemHourMinute, agropumaSchedule) ?? "--:--"
    : "--:--";

  const [showCountdown, setShowCountdown] = useState<boolean>(true);
  const lampAutoRestoreNotified = useRef(false);
  const lampManualOverrideConfirmed = useRef(false);
  const statusRequestInFlight = useRef(false);

  const notifyLampAutoRestored = () => {
    if (lampAutoRestoreNotified.current) return;
    lampAutoRestoreNotified.current = true;
    void fetch("/api/gateway/event", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        deviceId: DEVICE_ID,
        type: "LAMP_AUTO_RESTORED",
        source: "agropuma1-manual-override-v2",
        time: realtimeData.rtcTime || new Date().toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit", hour12: false }),
        mode: currentMode,
        automaticState: defaultLampState ? "menyala" : "mati",
        reason: "Waktu manual 1 menit sudah selesai",
      }),
    }).catch(() => undefined);
  };

  const notifyLampManual = (lampOn: boolean, returnedToAutomatic: boolean) => {
    void fetch("/api/gateway/event", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        deviceId: DEVICE_ID,
        type: "LED_MANUAL",
        source: "agropuma1-manual-override-v2",
        command: "LED",
        parameter: lampOn ? "ON" : "OFF",
        time: realtimeData.rtcTime || new Date().toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit", hour12: false }),
        mode: currentMode,
        automaticState: defaultLampState ? "menyala" : "mati",
        manualAuto: returnedToAutomatic,
      }),
    }).catch(() => undefined);
  };

  useEffect(() => {
    const handleStorage = (e: StorageEvent) => {
      if (e.key === AGROPUMA_SCHEDULE_STORAGE_KEY && e.newValue !== null) {
        try {
          setAgropumaSchedule(JSON.parse(e.newValue));
        } catch {
          // abaikan data rusak
        }
      }
    };
    window.addEventListener("storage", handleStorage);
    return () => window.removeEventListener("storage", handleStorage);
  }, []);

  useEffect(() => {
    if (!manualOverride) return;

    const blink = setInterval(() => {
      setShowCountdown((prev) => !prev);
    }, 1000);

    return () => clearInterval(blink);
  }, [manualOverride]);

  const [sending, setSending] = useState(false);
  const [actionText, setActionText] = useState("");

  const [showSuccess, setShowSuccess] = useState(false);
  const [showError, setShowError] = useState(false);
  const [successTitle, setSuccessTitle] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [errorTitle, setErrorTitle] = useState("");
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    // Data localStorage hanya ada di browser. Render pertama harus sama dengan
    // server agar tidak terjadi hydration mismatch.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setIsMounted(true);
    const saved = localStorage.getItem(AGROPUMA_SCHEDULE_STORAGE_KEY);
    if (saved) {
      try {
        setAgropumaSchedule(JSON.parse(saved));
      } catch {
        // abaikan data rusak
      }
    }

    // Jadwal utama diambil dari server karena firmware memakai nilai yang
    // sama. localStorage hanya cadangan agar tampilan tidak kosong saat offline.
    const loadSchedule = () => {
      void fetch("/api/agropuma/schedule", { cache: "no-store" })
        .then((res) => res.json())
        .then((data) => {
          if (data?.success && data.schedule?.dayStart && data.schedule?.dayEnd) {
            setAgropumaSchedule(data.schedule);
            localStorage.setItem(
              AGROPUMA_SCHEDULE_STORAGE_KEY,
              JSON.stringify(data.schedule),
            );
          }
        })
        .catch(() => undefined);
    };

    // Perangkat yang baru dibuka atau kembali ke depan langsung menyusul jadwal
    // terbaru, jadi tampilannya tidak menunggu putaran polling berikutnya.
    const refreshOnVisible = () => {
      if (document.visibilityState === "visible") loadSchedule();
    };

    loadSchedule();
    const interval = setInterval(loadSchedule, 60000);
    document.addEventListener("visibilitychange", refreshOnVisible);
    window.addEventListener("focus", refreshOnVisible);
    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", refreshOnVisible);
      window.removeEventListener("focus", refreshOnVisible);
    };
  }, []);

  useEffect(() => {
    if (!isMounted || isOffline || !realtimeData.rtcTime) return;
    if (lastNotifiedMode.current === null) {
      lastNotifiedMode.current = currentMode;
      return;
    }
    if (lastNotifiedMode.current === currentMode) return;
    lastNotifiedMode.current = currentMode;
    void fetch("/api/telegram/agropuma-mode", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ device: primaryDevice.name, mode: currentMode, time: realtimeData.rtcTime }),
    }).catch(() => undefined);
  }, [currentMode, isOffline, isMounted, realtimeData.rtcTime]);

  const getNextBirdScheduleForNotification = () => {
    if (currentMode === "Malam") return agropumaSchedule.dayStart;
    return nextBirdClock !== "--:--" ? nextBirdClock : agropumaSchedule.dayStart;
  };

  // Ambil data status terbaru dengan parameter IP dinamis
  useEffect(() => {
    if (!isMounted) return;

    let effectActive = true;

    const fetchRealtimeStatus = async () => {
      if (!effectActive || statusRequestInFlight.current) return;
      statusRequestInFlight.current = true;
      try {
        const res = await fetch(`/api/gateway/status?deviceId=${DEVICE_ID}`, { cache: "no-store" });
        const data = await res.json();

        if (!effectActive) return;

        if (res.ok && data.success && data.deviceData) {
          // Alat tetap dianggap terhubung walaupun RTC-nya rusak. Nilai
          // "RTC_OFFLINE" dari firmware bukan alasan menyembunyikan data lain.
          const rtcEpoch = parseDeviceRtc(String(data.deviceData.rtc || ""));
          const activeTime = rtcEpoch ? formatWibClock(rtcEpoch) : "";

          if (rtcEpoch) {
            setClockBase({ epoch: rtcEpoch, at: Date.now(), source: "rtc" });
          }

          const isLedOn = data.deviceData.led === "ON";
          const isBirdActive =
            data.deviceData.birdRepeller === "RUNNING" ||
            data.deviceData.buzzer === "ON" ||
            data.deviceData.motor === "ON";

          // Mode dari alat dipakai apa adanya. Dashboard tidak menghitung mode
          // sendiri selama alat melapor, supaya tidak berbeda dengan alat.
          const reportedMode = String(data.deviceData.mode || "");
          setDeviceMode(
            reportedMode === "SIANG"
              ? "Siang"
              : reportedMode === "MALAM"
                ? "Malam"
                : reportedMode === "MATI_TOTAL"
                  ? "Mati Total"
                  : null,
          );

          // Sisa kontrol manual juga dari alat, bukan dari perangkat yang
          // menekan tombol. Semua perangkat melihat hitungan yang sama.
          const reportedOverride = Number(data.deviceData.override || 0);
          if (Number.isFinite(reportedOverride) && reportedOverride > 0) {
            overrideConfirmed.current = true;
            setOverrideSeconds(Math.round(reportedOverride));
            setOverrideSeenAt(Date.now());
          } else if (overrideConfirmed.current) {
            overrideConfirmed.current = false;
            setOverrideSeconds(0);
            if (lampManualOverrideConfirmed.current) {
              notifyLampAutoRestored();
              lampManualOverrideConfirmed.current = false;
            }
          }

          setRealtimeData({
            rtcTime: activeTime,
            ledStatus: isLedOn,
            birdStatus: isBirdActive,
          });

          setLastDataTimestamp(Date.now());
          setIsOffline(false);
        } else {
          setDeviceMode(null);
          // Alat bisa saja sudah terhubung sebelumnya. Waktu terakhir terlihat
          // diambil dari server supaya keterangannya bukan "belum pernah".
          const reportedLastSeen = Number(data.lastSeen || 0);
          if (Number.isFinite(reportedLastSeen) && reportedLastSeen > 0) {
            setLastDataTimestamp(reportedLastSeen);
          }
          setIsOffline(true);
        }
      } catch {
        if (effectActive) {
          setDeviceMode(null);
          setIsOffline(true);
        }
      } finally {
        statusRequestInFlight.current = false;
      }
    };

    // Perangkat yang baru dibuka atau kembali ke depan langsung meminta status
    // terbaru, jadi tidak menunggu putaran polling berikutnya.
    const refreshOnVisible = () => {
      if (document.visibilityState === "visible") void fetchRealtimeStatus();
    };

    fetchRealtimeStatus();
    const interval = setInterval(fetchRealtimeStatus, 2000);
    document.addEventListener("visibilitychange", refreshOnVisible);
    window.addEventListener("focus", refreshOnVisible);
    return () => {
      effectActive = false;
      clearInterval(interval);
      document.removeEventListener("visibilitychange", refreshOnVisible);
      window.removeEventListener("focus", refreshOnVisible);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [defaultLampState, isMounted, agropumaSchedule]);

  // Pengecekan timeout offline, sekaligus menghitung umur data terakhir.
  useEffect(() => {
    if (!isMounted) return;

    const timer = setInterval(() => {
      const now = Date.now();
      setNowTick(now);
      if (now - lastDataTimestamp > 4000) {
        setIsOffline(true);
      }
    }, 1000);

    return () => clearInterval(timer);
  }, [lastDataTimestamp, isMounted]);

  const handleBirdManual = async () => {
    setShowBirdModal(false);

    try {
      setSending(true);
      setActionText(`Mengirim perintah ke ${primaryDevice.name}...`);

      const res = await fetch("/api/gateway/command", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          deviceId: DEVICE_ID,
          command: "BIRD",
          parameter: "ON",
          rtc: realtimeData.rtcTime,
          nextSchedule: getNextBirdScheduleForNotification(),
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.message || "Gagal mengirim perintah");

      setActionText("Menunggu ACK fisik dari ESP32...");
      let acknowledged = false;
      for (let i = 0; i < 7; i++) {
        await new Promise((resolve) => setTimeout(resolve, 1000));
        const checkRes = await fetch(
          `/api/gateway/check-ack?deviceId=${DEVICE_ID}&commandId=${encodeURIComponent(data.commandId)}`,
        );
        const checkData = await checkRes.json();
        if (checkData.success && checkData.acknowledged) {
          acknowledged = true;
          break;
        }
      }

      if (!acknowledged) throw new Error("Gagal: Alat tidak mengirimkan ACK.");

      void fetch("/api/gateway/event", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          deviceId: DEVICE_ID,
          type: "BIRD_MANUAL",
          source: "agropuma1-manual-override-v2",
          command: "BIRD",
          parameter: "ON",
          time: realtimeData.rtcTime || "--:--",
          nextSchedule: getNextBirdScheduleForNotification(),
        }),
      }).catch(() => undefined);

      setSuccessTitle("Perintah berhasil");
      setSuccessMessage("Pengusir burung sedang berbunyi.");
      setShowSuccess(true);
    } catch (error) {
      setErrorTitle("Gagal atau timeout");
      setErrorMessage(
        error instanceof Error ? error.message : "Perintah tidak direspon alat.",
      );
      setShowError(true);
    } finally {
      setSending(false);
      setActionText("");
    }
  };

  const handleLampToggle = async () => {
    setShowLampModal(false);

    try {
      setSending(true);
      const nextLampState = !realtimeData.ledStatus;
      const parameter = nextLampState ? "ON" : "OFF";

      setActionText(realtimeData.ledStatus ? "Mematikan lampu..." : "Menyalakan lampu...");

      const res = await fetch("/api/gateway/command", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          deviceId: DEVICE_ID,
          command: "LED",
          parameter,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.message || "Gagal mengirim perintah");

      setActionText("Menunggu ACK fisik dari ESP32...");
      let acknowledged = false;
      for (let i = 0; i < 7; i++) {
        await new Promise((resolve) => setTimeout(resolve, 1000));
        const checkRes = await fetch(
          `/api/gateway/check-ack?deviceId=${DEVICE_ID}&commandId=${encodeURIComponent(data.commandId)}`,
        );
        const checkData = await checkRes.json();
        if (checkData.success && checkData.acknowledged) {
          acknowledged = true;
          break;
        }
      }

      if (!acknowledged) throw new Error("Gagal: Alat tidak mengirimkan ACK.");

      // Alat hanya memulai hitung mundur bila lampu dipaksa menyimpang dari
      // jadwal. Mengembalikan lampu ke keadaan otomatis berarti hitungan
      // langsung berhenti, sama seperti yang dilakukan firmware.
      const deviatesFromSchedule = nextLampState !== defaultLampState;
      lampManualOverrideConfirmed.current = deviatesFromSchedule;
      lampAutoRestoreNotified.current = false;
      setOverrideSeconds(deviatesFromSchedule ? 60 : 0);
      setOverrideSeenAt(Date.now());

      notifyLampManual(nextLampState, nextLampState === defaultLampState);

      setRealtimeData((prevData: { rtcTime: string; ledStatus: boolean; birdStatus: boolean }) => ({
        ...prevData,
        ledStatus: nextLampState,
      }));

      setSuccessTitle("Perintah berhasil");
      setSuccessMessage(nextLampState ? "Lampu wereng menyala." : "Lampu wereng padam.");
      setShowSuccess(true);
    } catch (error) {
      setErrorTitle("Gagal atau timeout");
      setErrorMessage(
        error instanceof Error ? error.message : "Gagal mengirim perintah ke alat.",
      );
      setShowError(true);
    } finally {
      setSending(false);
      setActionText("");
    }
  };

  const secondsAgo =
    lastDataTimestamp > 0 && nowTick > 0
      ? Math.max(0, Math.floor((nowTick - lastDataTimestamp) / 1000))
      : null;

  // Saat alat tidak melapor, yang perlu diketahui hanya apakah pernah
  // terhubung dan kapan terakhir. Saat alat melapor, jangan dihitung sebagai
  // "terakhir": itu keadaan sekarang, bukan masa lalu.
  const lastSeen = !isOffline
    ? "Langsung terhubung ke alat"
    : lastDataTimestamp === 0 || secondsAgo === null
      ? "Belum pernah terhubung"
      : `Terakhir terhubung ${ageText(secondsAgo)} lalu`;

  // Pemantauan: keadaan alat sekarang dan kapan alat bekerja berikutnya.
  // Angka jadwal di sini selalu berasal dari jadwal yang tersimpan, bukan
  // perkiraan tampilan.
  const birdState = isOffline
    ? undefined
    : realtimeData.birdStatus
      ? "Aktif"
      : currentMode === "Siang"
        ? "Siaga"
        : "Nonaktif";

  // Saat alat tidak melapor, jadwal di dalam alat tetap berjalan sendiri, jadi
  // yang ditulis adalah jadwal itu, bukan angka keadaan yang tidak diketahui.
  const birdDetail = isOffline
    ? currentMode === "Siang"
      ? "Aktif berkala mengikuti jadwal alat"
      : currentMode === "Mati Total"
        ? "Nonaktif selama mode mati total"
        : "Aktif lagi saat mode siang"
    : realtimeData.birdStatus
      ? "Berbunyi sekarang, berhenti sendiri"
      : currentMode === "Siang"
        ? nextBirdClock === "--:--"
          ? "Menunggu jadwal berikutnya"
          : `Berbunyi lagi ${nextBirdClock}`
        : currentMode === "Mati Total"
          ? `Nonaktif, aktif lagi ${agropumaSchedule.dayStart}`
          : `Aktif lagi ${agropumaSchedule.dayStart}`;

  const lampState = isOffline
    ? undefined
    : realtimeData.ledStatus
      ? "Menyala"
      : "Padam";

  const lampDetail = isOffline
    ? currentMode === "Malam"
      ? "Menyala mengikuti jadwal alat"
      : currentMode === "Mati Total"
        ? "Padam selama mode mati total"
        : "Menyala nanti saat mode malam"
    : manualOverride
      ? "Kontrol manual, kembali otomatis"
      : currentMode === "Malam"
        ? realtimeData.ledStatus
          ? "Mengikuti mode malam"
          : "Seharusnya menyala di mode malam"
        : currentMode === "Mati Total"
          ? realtimeData.ledStatus
            ? "Menyala di luar jadwal"
            : "Padam selama mode mati total"
          : realtimeData.ledStatus
            ? "Menyala di luar jadwal"
            : `Menyala nanti ${agropumaSchedule.dayEnd}`;

  return (
    <main
      data-mode={
        currentMode !== "Siang" && (deviceMode !== null || systemHourMinute !== null)
          ? "night"
          : "day"
      }
      className="app-bg flex min-h-[100dvh] flex-col px-4 pb-3 pt-3 transition-colors duration-500"
    >
      <FieldPlots />

      <div className="relative z-10 mx-auto flex w-full max-w-md flex-1 flex-col">
        <AppHeader label={BRANDING.productName} />

        <ModePanel
          mode={systemHourMinute ? currentMode : null}
          clock={systemClock}
          online={!isOffline}
          lastSeen={lastSeen}
          override={manualOverride ? { remainingSeconds, showCountdown } : null}
        />

        <section
          aria-labelledby="pantau-title"
          className="mt-2.5 overflow-hidden rounded-panel border border-line bg-surface"
        >
          <h2
            id="pantau-title"
            className="px-3.5 pb-2 pt-2.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-ink-soft"
          >
            Pemantauan
          </h2>

          <div className="divide-y divide-line border-t border-line">
            <MonitorRow
              title="Pengusir burung"
              icon="bird"
              state={birdState}
              tone={realtimeData.birdStatus ? "active" : "idle"}
              detail={birdDetail}
            />

            <MonitorRow
              title="Lampu wereng"
              icon="lamp"
              state={lampState}
              tone={realtimeData.ledStatus ? "active" : "idle"}
              detail={lampDetail}
            />
          </div>
        </section>

        <ManualActions
          disabled={sending || isOffline}
          note={sending ? actionText : isOffline ? "Alat offline" : null}
          lampOn={realtimeData.ledStatus}
          onBird={() => setShowBirdModal(true)}
          onLamp={() => setShowLampModal(true)}
        />

        <Link
          href="/pengaturan"
          className="mt-2.5 flex min-h-[48px] items-center gap-3 rounded-panel border border-line bg-surface px-3.5 transition hover:border-ink-soft"
        >
          <span
            aria-hidden="true"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-control bg-field-soft text-field"
          >
            <svg viewBox="0 0 20 20" className="h-[18px] w-[18px]">
              <path
                d="M10 4.6a5.4 5.4 0 1 0 0 10.8 5.4 5.4 0 0 0 0-10.8ZM10 7.6V10l1.9 1.1"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                fill="none"
              />
            </svg>
          </span>

          <span className="min-w-0 flex-1 text-[13.5px] font-bold text-ink">Jadwal mode</span>

          <svg
            viewBox="0 0 20 20"
            className="h-4 w-4 shrink-0 text-ink-soft"
            aria-hidden="true"
          >
            <path
              d="M8 5l5 5-5 5"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
          </svg>
        </Link>

        <ConfirmModal
          open={showBirdModal}
          title="Jalankan pengusir burung?"
          message="Pengusir burung berbunyi 10 detik, lalu berhenti sendiri."
          confirmText="Jalankan"
          cancelText="Batal"
          onCancel={() => setShowBirdModal(false)}
          onConfirm={handleBirdManual}
        />

        <ConfirmModal
          open={showLampModal}
          title={realtimeData.ledStatus ? "Matikan lampu wereng?" : "Nyalakan lampu wereng?"}
          message={
            realtimeData.ledStatus
              ? "Lampu akan padam. Alat kembali otomatis setelah 1 menit."
              : "Lampu akan menyala. Alat kembali otomatis setelah 1 menit."
          }
          confirmText={realtimeData.ledStatus ? "Matikan" : "Nyalakan"}
          cancelText="Batal"
          onCancel={() => setShowLampModal(false)}
          onConfirm={handleLampToggle}
        />

        <Toast
          open={showSuccess}
          title={successTitle}
          message={successMessage}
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
