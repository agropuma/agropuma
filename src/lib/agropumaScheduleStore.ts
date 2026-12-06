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
  const { dayStart, dayEnd } = value as Partial<AgropumaSchedule>;
  if (typeof dayStart !== "string" || typeof dayEnd !== "string") return false;

  const start = timeToMinutes(dayStart);
  const end = timeToMinutes(dayEnd);
  if (start === null || end === null) return false;
  return start < end;
}

export async function readAgropumaSchedule(): Promise<AgropumaSchedule> {
  if (!db) {
    const value = await readLocal<Record<string, unknown>>(["settings", "agropuma", "schedule"]);
    if (!isValidAgropumaSchedule(value)) return DEFAULT_AGROPUMA_SCHEDULE;
    return { dayStart: value.dayStart, dayEnd: value.dayEnd };
  }

  try {
    const snapshot = await get(ref(db, SCHEDULE_PATH));
    if (!snapshot.exists()) return DEFAULT_AGROPUMA_SCHEDULE;

    const value = snapshot.val();
    if (!isValidAgropumaSchedule(value)) return DEFAULT_AGROPUMA_SCHEDULE;

    return { dayStart: value.dayStart, dayEnd: value.dayEnd };
  } catch {
    return DEFAULT_AGROPUMA_SCHEDULE;
  }
}

export async function writeAgropumaSchedule(schedule: AgropumaSchedule) {
  if (!db) {
    await setLocal(["settings", "agropuma", "schedule"], {
      dayStart: schedule.dayStart,
      dayEnd: schedule.dayEnd,
      updatedAt: Date.now(),
    });
    return;
  }

  await set(ref(db, SCHEDULE_PATH), {
    dayStart: schedule.dayStart,
    dayEnd: schedule.dayEnd,
    updatedAt: serverTimestamp(),
  });
}
