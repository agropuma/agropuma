import { get, ref, serverTimestamp, set } from "firebase/database";
import { db } from "@/lib/firebase";
import { readLocal, setLocal } from "@/lib/localStore";
import {
  DEFAULT_AGROPUMA_SCHEDULE,
  type AgropumaSchedule,
} from "@/lib/agropumaSchedule";

const SCHEDULE_PATH = "settings/agropuma/schedule";

function timeToMinutes(value: string): number | null {
  const match = value.match(/^([01]\d|2[0-3]):([0-5]\d)$/);
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

export function isValidAgropumaSchedule(value: unknown): value is AgropumaSchedule {
  if (!value || typeof value !== "object") return false;
  const { dayStart, dayEnd, offEnabled, offStart, offEnd } = value as Partial<AgropumaSchedule>;
  if (typeof dayStart !== "string" || typeof dayEnd !== "string") return false;

  const start = timeToMinutes(dayStart);
  const end = timeToMinutes(dayEnd);
  if (start === null || end === null || start === end) return false;

  if (!offEnabled) {
    return start < end;
  }

  if (typeof offStart !== "string" || typeof offEnd !== "string") return false;
  const offS = timeToMinutes(offStart);
  const offE = timeToMinutes(offEnd);
  if (offS === null || offE === null || offS === offE) return false;

  // Pastikan rentang Siang dan Mati Total tidak bertabrakan dalam siklus 24 jam.
  for (let m = 0; m < 1440; m++) {
    const inDay = start < end ? m >= start && m < end : m >= start || m < end;
    const inOff = offS < offE ? m >= offS && m < offE : m >= offS || m < offE;
    if (inDay && inOff) return false;
  }
  return true;
}

function normalizeSchedule(value: Partial<AgropumaSchedule>): AgropumaSchedule {
  return {
    dayStart: value.dayStart ?? DEFAULT_AGROPUMA_SCHEDULE.dayStart,
    dayEnd: value.dayEnd ?? DEFAULT_AGROPUMA_SCHEDULE.dayEnd,
    offEnabled: Boolean(value.offEnabled),
    offStart: value.offStart ?? DEFAULT_AGROPUMA_SCHEDULE.offStart,
    offEnd: value.offEnd ?? DEFAULT_AGROPUMA_SCHEDULE.offEnd,
  };
}

export async function readAgropumaSchedule(): Promise<AgropumaSchedule> {
  if (!db) {
    const value = await readLocal<Record<string, unknown>>(["settings", "agropuma", "schedule"]);
    if (!isValidAgropumaSchedule(value)) return DEFAULT_AGROPUMA_SCHEDULE;
    return normalizeSchedule(value);
  }

  try {
    const snapshot = await get(ref(db, SCHEDULE_PATH));
    if (!snapshot.exists()) return DEFAULT_AGROPUMA_SCHEDULE;

    const value = snapshot.val();
    if (!isValidAgropumaSchedule(value)) return DEFAULT_AGROPUMA_SCHEDULE;

    return normalizeSchedule(value);
  } catch {
    return DEFAULT_AGROPUMA_SCHEDULE;
  }
}

export async function writeAgropumaSchedule(schedule: AgropumaSchedule) {
  const normalized = normalizeSchedule(schedule);
  if (!db) {
    await setLocal(["settings", "agropuma", "schedule"], {
      ...normalized,
      updatedAt: Date.now(),
    });
    return;
  }

  await set(ref(db, SCHEDULE_PATH), {
    ...normalized,
    updatedAt: serverTimestamp(),
  });
}
