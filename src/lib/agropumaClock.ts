// Waktu sistem berlapis: jam RTC perangkat dipakai lebih dulu, dan hanya bila
// RTC rusak atau tidak ada, dashboard memakai jam dari server (NTP).
// WIB tidak memakai daylight saving, jadi selisihnya tetap 7 jam.

const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;

// Firmware menulis RTC sebagai 2026-12-04_08:30:15, atau "RTC_OFFLINE" saat
// DS3231 tidak terdeteksi.
const RTC_PATTERN = /^(\d{4})-(\d{2})-(\d{2})[T_ ](\d{2}):(\d{2})(?::(\d{2}))?$/;

/** Epoch milidetik dari jam RTC perangkat, atau null bila nilainya tidak sah. */
export function parseDeviceRtc(value: string): number | null {
  const match = value.match(RTC_PATTERN);
  if (!match) return null;

  const [, year, month, day, hour, minute, second = "0"] = match;
  const epoch = Date.UTC(+year, +month - 1, +day, +hour, +minute, +second) - WIB_OFFSET_MS;

  // RTC dengan baterai habis bisa melapor tahun 2000. Itu bukan jam alat.
  return epoch > Date.UTC(2023, 10, 1) ? epoch : null;
}

/** Jam WIB berbentuk 08:30:15, dipakai untuk angka besar di panel. */
export function formatWibClock(epochMs: number): string {
  const date = new Date(epochMs + WIB_OFFSET_MS);
  const hour = String(date.getUTCHours()).padStart(2, "0");
  const minute = String(date.getUTCMinutes()).padStart(2, "0");
  const second = String(date.getUTCSeconds()).padStart(2, "0");
  return `${hour}:${minute}:${second}`;
}