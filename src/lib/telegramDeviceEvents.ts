import { sendTelegramMessage } from "@/lib/telegram";
import { ref, get, set } from "firebase/database";
import { db } from "@/lib/firebase";

type DeviceState = "online" | "offline";

const stateCache = new Map<string, DeviceState>();
const eventCache = new Map<string, number>();
const DEVICE_NAMES: Record<string, string> = {
  AGROPUMA1: "AGROPUMA 1",
};

function deviceName(deviceId: string) {
  return DEVICE_NAMES[deviceId.trim().toUpperCase()] || deviceId.trim().toUpperCase();
}

function value(payload: Record<string, unknown>, ...keys: string[]) {
  for (const key of keys) {
    const found = payload[key];
    if (found !== undefined && found !== null && String(found).trim() !== "") return String(found);
  }
  return "--";
}

const OFFLINE_COOLDOWN_MS = 30 * 60 * 1000;

async function getLastOfflineNotification(deviceId: string): Promise<number> {
  if (!db) return 0;
  try {
    const snapshot = await get(ref(db, `telegram/lastNotification/offline/${deviceId}`));
    if (!snapshot.exists()) return 0;
    return Number(snapshot.val() || 0);
  } catch {
    return 0;
  }
}

async function saveLastOfflineNotification(deviceId: string, timestamp: number) {
  if (!db) return;
  try {
    await set(ref(db, `telegram/lastNotification/offline/${deviceId}`), timestamp);
  } catch (error) {
    console.error("Failed to save offline notification timestamp:", error);
  }
}

function cleanTime(time: string) {
  const match = time.match(/(\d{2}:\d{2}(?::\d{2})?)/);
  return match?.[1] || time || "--";
}

function formatWibDate(isoString: string | undefined) {
  if (!isoString) return "--";
  const date = new Date(isoString);
  if (isNaN(date.getTime())) return "--";
  // WIB = UTC+7
  const wibOffsetMs = 7 * 60 * 60 * 1000;
  const local = new Date(date.getTime() + wibOffsetMs);
  const dd = String(local.getUTCDate()).padStart(2, "0");
  const mm = String(local.getUTCMonth() + 1).padStart(2, "0");
  const yyyy = local.getUTCFullYear();
  const hh = String(local.getUTCHours()).padStart(2, "0");
  const min = String(local.getUTCMinutes()).padStart(2, "0");
  return `${dd}-${mm}-${yyyy} ${hh}:${min} WIB`;
}

function actuatorIsOn(payload: Record<string, unknown>, normalized: string) {
  const parameter = String(payload.parameter || "").trim().toUpperCase();
  if (parameter === "ON" || parameter === "START") return true;
  if (parameter === "OFF" || parameter === "STOP") return false;
  return /ON|ACTIVE|AKTIF/.test(normalized) && !/OFF/.test(normalized);
}

async function notifyOnce(key: string, message: string, cooldownMs = 30_000) {
  const now = Date.now();
  const previous = eventCache.get(key) || 0;
  if (now - previous < cooldownMs) return false;
  eventCache.set(key, now);
  try {
    await sendTelegramMessage(message);
    return true;
  } catch (error) {
    eventCache.delete(key);
    console.error("Device Telegram notification error:", error);
    return false;
  }
}

export async function notifyDeviceConnection(deviceId: string, online: boolean, details: { ip?: string; lastSeen?: string } = {}) {
  const id = deviceId.trim().toUpperCase();
  if (!DEVICE_NAMES[id]) return;
  const previous = stateCache.get(id);
  stateCache.set(id, online ? "online" : "offline");
  if (previous === (online ? "online" : "offline")) return;

  const name = deviceName(id);
  if (!online) {
    const now = Date.now();
    const lastSent = await getLastOfflineNotification(id);
    if (now - lastSent < OFFLINE_COOLDOWN_MS) return;
    await saveLastOfflineNotification(id, now);
    try {
      await sendTelegramMessage(
        `⚠️ <b>[${name}] Perangkat Offline</b>\n\nTidak ada data dari perangkat.\nWaktu terakhir terhubung: ${formatWibDate(details.lastSeen)}`,
      );
    } catch (error) {
      console.error("Device Telegram notification error:", error);
    }
  }
}

export async function notifyDeviceEvent(deviceId: string, type: string, payload: Record<string, unknown> = {}) {
  const id = deviceId.trim().toUpperCase();
  if (!DEVICE_NAMES[id]) return;
  const name = deviceName(id);
  const normalized = `${type} ${value(payload, "command", "event", "action", "parameter")}`.toUpperCase().replace(/[\s-]+/g, "_");
  const time = cleanTime(value(payload, "rtc", "time", "timestamp"));
  const next = value(payload, "nextSchedule", "nextBirdClock", "next", "jadwalSelanjutnya");

  if (normalized.includes("BIRD")) {
    return notifyOnce(`bird-manual:${id}:${time}`, `🦅 <b>[${name}] Pengusir Burung Manual</b>\n\nPerintah: Manual\nWaktu: ${time}\nJadwal otomatis selanjutnya: ${next}`);
  }
  if (normalized.includes("LED") || normalized.includes("LAMP")) {
    if (payload.manualAuto === true) {
      const isOn = actuatorIsOn(payload, normalized);
      const mode = value(payload, "mode");
      const automaticState = value(payload, "automaticState", "autoState");
      return notifyOnce(
        `lamp-manual-auto:${id}:${isOn ? "on" : "off"}:${time}`,
        `💡 <b>[${name}] Lampu ${isOn ? "Dinyalakan" : "Dimatikan"}</b>\n\nMode: Manual lalu kembali otomatis\nMode sistem: ${mode}\nKondisi otomatis: Lampu ${automaticState}\nWaktu: ${time}`,
      );
    }
    if (normalized.includes("AUTO") || normalized.includes("RESTORED") || normalized.includes("OTOMATIS")) {
      const reason = value(payload, "reason", "sebab") === "--" ? "Waktu manual sudah selesai" : value(payload, "reason", "sebab");
      const mode = value(payload, "mode");
      const automaticState = value(payload, "automaticState", "autoState");
      return notifyOnce(`lamp-auto:${id}:${time}`, `💡 <b>[${name}] Lampu Dikembalikan ke Otomatis</b>\n\nMode sistem: ${mode}\nKondisi otomatis: Lampu ${automaticState}\nSebab: ${reason}\nWaktu: ${time}`);
    }
    const isOn = actuatorIsOn(payload, normalized);
    return notifyOnce(`lamp-manual:${id}:${isOn ? "on" : "off"}:${time}`, `💡 <b>[${name}] Lampu ${isOn ? "Diaktifkan" : "Dimatikan"}</b>\n\nMode: Manual\nWaktu: ${time}\n1 menit lagi akan dikembalikan ke otomatis`);
  }
  if (normalized.includes("MODE")) {
    const mode = value(payload, "mode").toLowerCase() === "siang" ? "Siang" : "Malam";
    const icon = mode === "Siang" ? "☀️" : "🌙";
    return notifyOnce(`mode:${id}:${mode}:${time}`, `${icon} <b>[${name}] Mode ${mode} Aktif</b>\n\nWaktu: ${time}${mode === "Siang" ? `\nJadwal otomatis selanjutnya: ${next}` : ""}`);
  }
  if (normalized.includes("RTC")) {
    if (/OK|READY|DETECTED|NORMAL|KEMBALI/.test(normalized)) return;
    return notifyOnce(`rtc:${id}:error`, `🚨 <b>[${name}] RTC Tidak Terdeteksi</b>\n\nJadwal otomatis mungkin tidak berjalan.`);
  }
  if (normalized.includes("IP") && /FAIL|ERROR|GAGAL/.test(normalized)) {
    return notifyDeviceConnection(id, false, { ip: "REPORT_FAILED", lastSeen: time });
  }
  if (normalized.includes("SERVER") || normalized.includes("GATEWAY")) {
    return notifyOnce(`server-error:${id}`, `🚨 <b>[${name}] Server Mengalami Gangguan</b>\n\nPerangkat mengalami gangguan komunikasi dengan server.\nWaktu pemeriksaan: ${time}`, 60_000);
  }
}
