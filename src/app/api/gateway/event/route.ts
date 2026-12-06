import { NextResponse } from "next/server";
import { handleGatewayEvent } from "@/lib/deviceStore";
import { notifyDeviceEvent } from "@/lib/telegramDeviceEvents";
import { normalizeDeviceId, saveGatewayEvent, SUPPORTED_GATEWAY_DEVICES } from "@/lib/cloudGatewayStore";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { deviceId: rawDeviceId, type, command, parameter, ...payload } = body;
    const deviceId = normalizeDeviceId(rawDeviceId);

    // Tolak event restore dari client lama/cache lama. Event restore yang valid
    // harus dibuat oleh alur override lampu versi terbaru setelah ACK berhasil.
    if (type === "LAMP_AUTO_RESTORED" && payload.source !== "agropuma1-manual-override-v2") {
      return NextResponse.json({ success: true, ignored: true, message: "Legacy lamp restore event ignored" });
    }

    if (SUPPORTED_GATEWAY_DEVICES.has(deviceId)) {
      handleGatewayEvent(deviceId, type || "STATUS", command || "", parameter || "");
      await saveGatewayEvent(deviceId, { type: type || "STATUS", command: command || "", parameter: parameter || "", ...payload });
      await notifyDeviceEvent(deviceId, type || command || "STATUS", {
        ...payload,
        command,
        parameter,
      });
    }

    return NextResponse.json({ success: true, message: "Event received" });
  } catch {
    return NextResponse.json({ success: false, message: "Invalid JSON" }, { status: 400 });
  }
}
