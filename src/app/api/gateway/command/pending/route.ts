import { NextResponse } from "next/server";
import {
  normalizeDeviceId,
  readPendingGatewayCommand,
  saveGatewayHeartbeat,
  SUPPORTED_GATEWAY_DEVICES,
  updateGatewayCommand,
} from "@/lib/cloudGatewayStore";

export async function GET(request: Request) {
  const deviceId = normalizeDeviceId(new URL(request.url).searchParams.get("deviceId"));
  if (!SUPPORTED_GATEWAY_DEVICES.has(deviceId)) {
    return NextResponse.json({ success: false, message: "Device not found" }, { status: 400 });
  }
  const command = await readPendingGatewayCommand(deviceId);
  return NextResponse.json({ success: true, command: command || null });
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const deviceId = normalizeDeviceId(body.deviceId);
    const commandId = String(body.commandId || "");
    if (!SUPPORTED_GATEWAY_DEVICES.has(deviceId) || !commandId) {
      return NextResponse.json({ success: false, message: "deviceId dan commandId wajib diisi" }, { status: 400 });
    }
    const status = String(body.status || "SUCCESS").toUpperCase();
    await updateGatewayCommand(deviceId, commandId, {
      status: status === "SUCCESS" ? "SUCCESS" : "FAILED",
      ack: body.ack || body.parameter || "",
    });

    // ACK adalah konfirmasi fisik paling baru. Simpan state aktuator juga agar
    // halaman kontrol tidak membaca state heartbeat lama selama interval 30 s.
    const command = String(body.command || "").toUpperCase();
    const parameter = String(body.parameter || "").toUpperCase();
    const actuatorState: Record<string, unknown> = {
      lastAckCommand: command,
      lastAckTime: Date.now(),
    };
    if (status === "SUCCESS") {
      if (command === "LED" && (parameter === "ON" || parameter === "OFF")) {
        actuatorState.led = parameter;
      } else if ((command === "BIRD" || command === "HALAU") && (parameter === "ON" || parameter === "START")) {
        actuatorState.buzzer = "ON";
        actuatorState.motor = "ON";
        actuatorState.birdRepeller = "RUNNING";
      } else if ((command === "BIRD" || command === "HALAU") && parameter === "OFF") {
        actuatorState.buzzer = "OFF";
        actuatorState.motor = "OFF";
        actuatorState.birdRepeller = "IDLE";
      } else if (command === "BUZZER" && (parameter === "ON" || parameter === "OFF")) {
        actuatorState.buzzer = parameter;
      } else if (command === "MOTOR" && (parameter === "ON" || parameter === "OFF")) {
        actuatorState.motor = parameter;
      }
    }
    await saveGatewayHeartbeat(deviceId, actuatorState);

    return NextResponse.json({ success: true, acknowledged: true });
  } catch {
    return NextResponse.json({ success: false, message: "Invalid JSON" }, { status: 400 });
  }
}
