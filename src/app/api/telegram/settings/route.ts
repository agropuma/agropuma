import { NextResponse } from "next/server";
import { sendTelegramMessage } from "@/lib/telegram";

const validSettings = new Set(["JAM_MODE", "INTERVAL_BURUNG"]);

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const device = typeof body.device === "string" ? body.device : "";
    const setting = typeof body.setting === "string" ? body.setting : "";
    const details = typeof body.details === "string" ? body.details : "";

    if (!device || !validSettings.has(setting) || !details.trim()) {
      return NextResponse.json({ success: false, message: "Data pengaturan tidak valid." }, { status: 400 });
    }

    await sendTelegramMessage(
      `✅ <b>Pengaturan ${device} Berhasil Disimpan</b>\n\n` +
        `Pengaturan: <b>${setting.replace("_", " ")}</b>\n${details}`,
    );
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Telegram settings error:", error);
    return NextResponse.json(
      { success: false, message: error instanceof Error ? error.message : "Gagal mengirim notifikasi pengaturan." },
      { status: 502 },
    );
  }
}
