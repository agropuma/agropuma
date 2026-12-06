import { get, push, ref, serverTimestamp, set, update } from "firebase/database";
import { db } from "@/lib/firebase";
import { mergeLocal, readLocal, setLocal } from "@/lib/localStore";

export const SUPPORTED_GATEWAY_DEVICES = new Set(["AGROPUMA1"]);

const NO_DB = "Firebase belum dikonfigurasi";

export type GatewayStatus = Record<string, unknown> & {
  isOffline: boolean;
  lastSeen: number;
  ip?: string;
};

export function normalizeDeviceId(value: unknown) {
  return typeof value === "string" ? value.trim().toUpperCase() : "";
}

function withOfflineFlag(value: Record<string, unknown> | null): GatewayStatus | null {
  if (!value) return null;
  const lastSeen = Number(value.lastSeen || 0);
  return {
    ...value,
    isOffline: !lastSeen || Date.now() - lastSeen > 90_000,
    lastSeen,
  };
}

export async function saveGatewayHeartbeat(
  deviceId: string,
  data: Record<string, unknown> = {},
) {
  if (!db) {
    await mergeLocal(["gateway", "status", deviceId], {
      ...data,
      deviceId,
      lastSeen: Date.now(),
    });
    return;
  }

  // Merge heartbeat baru agar metadata parsial (misalnya commandPoll atau
  // lastAckCommand) tidak menghapus telemetry terakhir dari perangkat.
  await update(ref(db, `gateway/status/${deviceId}`), {
    ...data,
    deviceId,
    lastSeen: serverTimestamp(),
  });
}

export async function readGatewayStatus(deviceId: string): Promise<GatewayStatus | null> {
  if (!db) {
    return withOfflineFlag(
      await readLocal<Record<string, unknown>>(["gateway", "status", deviceId]),
    );
  }

  const snapshot = await get(ref(db, `gateway/status/${deviceId}`));
  if (!snapshot.exists()) return null;

  return withOfflineFlag(snapshot.val() as Record<string, unknown>);
}

export async function queueGatewayCommand(command: {
  commandId: string;
  deviceId: string;
  command: string;
  parameter: string;
  createdAt: number;
}) {
  if (!db) {
    await setLocal(["gateway", "commands", command.deviceId, command.commandId], {
      ...command,
      status: "PENDING",
    });
    return;
  }

  await set(ref(db, `gateway/commands/${command.deviceId}/${command.commandId}`), {
    ...command,
    status: "PENDING",
    createdAt: serverTimestamp(),
  });
}

export async function readPendingGatewayCommand(deviceId: string) {
  if (!db) {
    const all = await readLocal<Record<string, Record<string, unknown>>>([
      "gateway",
      "commands",
      deviceId,
    ]);
    if (!all) return null;
    const commands = Object.values(all)
      .filter((item) => item.status === "PENDING")
      .sort((a, b) => Number(a.createdAt || 0) - Number(b.createdAt || 0));
    return commands[0] || null;
  }

  const snapshot = await get(ref(db, `gateway/commands/${deviceId}`));
  if (!snapshot.exists()) return null;

  const commands = Object.values(snapshot.val() as Record<string, Record<string, unknown>>)
    .filter((item) => item.status === "PENDING")
    .sort((a, b) => Number(a.createdAt || 0) - Number(b.createdAt || 0));

  return commands[0] || null;
}

export async function readGatewayCommand(deviceId: string, commandId: string) {
  if (!db) {
    return readLocal<Record<string, unknown>>(["gateway", "commands", deviceId, commandId]);
  }

  const snapshot = await get(ref(db, `gateway/commands/${deviceId}/${commandId}`));
  return snapshot.exists() ? (snapshot.val() as Record<string, unknown>) : null;
}

export async function updateGatewayCommand(
  deviceId: string,
  commandId: string,
  values: Record<string, unknown>,
) {
  if (!db) {
    await mergeLocal(["gateway", "commands", deviceId, commandId], {
      ...values,
      updatedAt: Date.now(),
    });
    return;
  }

  await update(ref(db, `gateway/commands/${deviceId}/${commandId}`), {
    ...values,
    updatedAt: serverTimestamp(),
  });
}

export async function saveGatewayEvent(
  deviceId: string,
  data: Record<string, unknown>,
) {
  if (!db) {
    const eventId = `evt-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    await setLocal(["gateway", "events", deviceId, eventId], {
      ...data,
      receivedAt: Date.now(),
    });
    await saveGatewayHeartbeat(deviceId, data);
    return;
  }

  const eventRef = push(ref(db, `gateway/events/${deviceId}`));
  await set(eventRef, { ...data, receivedAt: serverTimestamp() });
  await saveGatewayHeartbeat(deviceId, data);
}

export { NO_DB };
