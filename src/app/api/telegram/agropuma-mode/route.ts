import { NextResponse } from "next/server";
import { notifyDeviceEvent } from "@/lib/telegramDeviceEvents";
import { primaryDevice } from "@/data/devices";

// Nama yang diterima dari dashboard adalah label tampilan (AGROPUMA 1).
// Pengenal yang dipakai notifikasi tetap id protokol (AGROPUMA1).
const validNames = new Set([primaryDevice.name]);
const validModes = new Set(["Siang", "Malam"]);

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const device = typeof body.device === "string" ? body.device : "";
    const mode = typeof body.mode === "string" ? body.mode : "";
    const time = typeof body.time === "string" ? body.time : "";

    if (!validNames.has(device) || !validModes.has(mode)) {
      return NextResponse.json({ success: false, message: "Data mode AGROPUMA tidak valid." }, { status: 400 });
    }

    await notifyDeviceEvent(primaryDevice.id, "MODE", { mode, time });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("AGROPUMA mode Telegram error:", error);
    return NextResponse.json(
      { success: false, message: error instanceof Error ? error.message : "Gagal mengirim notifikasi mode AGROPUMA." },
      { status: 502 }
    );
  }
}
