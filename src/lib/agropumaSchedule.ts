export const AGROPUMA_SCHEDULE_STORAGE_KEY = "agropuma_mode_schedule_v2";

export type AgropumaSchedule = {
  dayStart: string;
  dayEnd: string;
  offEnabled?: boolean;
  offStart?: string;
  offEnd?: string;
};

export type AgropumaMode = "Siang" | "Malam" | "Mati Total";

// Default: Mode Siang 06:00 - 18:00, Mode Malam 18:00 - 06:00, Mati Total nonaktif.
// Nilai ini bisa diubah lewat halaman Pengaturan > Jam Mode Sistem.
export const DEFAULT_AGROPUMA_SCHEDULE: AgropumaSchedule = {
  dayStart: "06:00",
  dayEnd: "18:00",
  offEnabled: false,
  offStart: "00:00",
  offEnd: "05:30",
};

// Jadwal pengusir burung (harus sama dengan firmware AGROPUMA1):
// - mode siang (06:00 - 18:00) : nyala tiap 15 menit
// - mode malam (18:00 - 06:00) : nonaktif
// Setiap aktivasi berlangsung 10 detik, sama dengan tombol manual.
export const AGROPUMA_BIRD_RULES = {
  peakIntervalMinutes: 15,
  dayIntervalMinutes: 15,
  durationSeconds: 10,
} as const;

export function isMinuteInRange(minute: number, start: number, end: number): boolean {
  if (start === end) return false;
  if (start < end) return minute >= start && minute < end;
  return minute >= start || minute < end;
}

export function getAgropumaMode(
  time: string,
  schedule: AgropumaSchedule = DEFAULT_AGROPUMA_SCHEDULE,
): AgropumaMode {
  const current = timeToMinutes(time);
  const start = timeToMinutes(schedule.dayStart);
  const end = timeToMinutes(schedule.dayEnd);

  // Data RTC/jadwal yang tidak valid tidak boleh dianggap sebagai Siang.
  if (current === null || start === null || end === null || start === end) return "Malam";

  if (schedule.offEnabled && schedule.offStart && schedule.offEnd) {
    const offS = timeToMinutes(schedule.offStart);
    const offE = timeToMinutes(schedule.offEnd);
    if (offS !== null && offE !== null && offS !== offE && isMinuteInRange(current, offS, offE)) {
      return "Mati Total";
    }
  }

  return isMinuteInRange(current, start, end) ? "Siang" : "Malam";
}

export function extractRtcClock(value: string): string | null {
  // Mendukung RTC seperti 2026-09-25_23:46:00 maupun 23:46:00.
  const match = value.match(/(?:^|[_T\s])([01]\d|2[0-3]):([0-5]\d)(?::[0-5]\d)?/);
  return match ? `${match[1]}:${match[2]}` : null;
}

// Interval pengusir burung pada jam tertentu.
// null berarti pengusir burung nonaktif (mode malam).
export function getBirdIntervalMinutes(
  clock: string,
  schedule: AgropumaSchedule = DEFAULT_AGROPUMA_SCHEDULE
): number | null {
  const current = timeToMinutes(clock);
  const start = timeToMinutes(schedule.dayStart);
  const end = timeToMinutes(schedule.dayEnd);

  if (current === null || start === null || end === null || start >= end) return null;
  if (current < start || current >= end) return null;

  const hour = Math.floor(current / 60);
  const startHour = Math.floor(start / 60);
  const lastDayHour = Math.ceil(end / 60) - 1;

  // Semua jam mode siang memakai interval yang sama.
  if (hour === startHour || hour >= lastDayHour) {
    return AGROPUMA_BIRD_RULES.peakIntervalMinutes;
  }

  return AGROPUMA_BIRD_RULES.dayIntervalMinutes;
}

// Titik awal jendela interval pada jam tersebut.
function getBirdWindowStartMinute(
  clock: string,
  schedule: AgropumaSchedule = DEFAULT_AGROPUMA_SCHEDULE
): number | null {
  const current = timeToMinutes(clock);
  const start = timeToMinutes(schedule.dayStart);
  const end = timeToMinutes(schedule.dayEnd);

  if (current === null || start === null || end === null || start >= end) return null;
  if (current < start || current >= end) return null;

  const hour = Math.floor(current / 60);
  const startHour = Math.floor(start / 60);
  const lastDayHour = Math.ceil(end / 60) - 1;

  if (hour === startHour) return start;
  if (hour >= lastDayHour) return hour * 60;
  return (startHour + 1) * 60;
}

export function isBirdTriggerMinute(
  clock: string,
  schedule: AgropumaSchedule = DEFAULT_AGROPUMA_SCHEDULE
): boolean {
  const interval = getBirdIntervalMinutes(clock, schedule);
  if (!interval) return false;

  const current = timeToMinutes(clock);
  const windowStart = getBirdWindowStartMinute(clock, schedule);
  if (current === null || windowStart === null) return false;

  return (current - windowStart) % interval === 0;
}

// Waktu pengusir burung berikutnya setelah jam tertentu.
// null jika RTC/jadwal tidak valid.
export function getNextBirdClock(
  clock: string,
  schedule: AgropumaSchedule = DEFAULT_AGROPUMA_SCHEDULE
): string | null {
  const current = timeToMinutes(clock);
  if (current === null) return null;

  for (let step = 1; step <= 24 * 60; step++) {
    const total = (current + step) % (24 * 60);
    const candidate = `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
    if (isBirdTriggerMinute(candidate, schedule)) return candidate;
  }

  return null;
}

function timeToMinutes(value: string): number | null {
  const match = value.match(/^([01]\d|2[0-3]):([0-5]\d)(?::[0-5]\d)?$/);
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}
