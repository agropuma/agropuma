import { NextResponse } from "next/server";
import {
  normalizeDeviceId,
  readGatewayStatus,
  saveGatewayHeartbeat,
  SUPPORTED_GATEWAY_DEVICES,
} from "@/lib/cloudGatewayStore";
import { notifyDeviceConnection } from "@/lib/telegramDeviceEvents";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const targetDevice = normalizeDeviceId(body.deviceId || "AGROPUMA1");
    if (!SUPPORTED_GATEWAY_DEVICES.has(targetDevice)) {
      return NextResponse.json({ success: false, message: "Device not found" }, { status: 400 });
    }

    const { ip, ...heartbeatData } = body;
    void ip;
    await saveGatewayHeartbeat(targetDevice, {
      ...heartbeatData,
      receivedAt: new Date().toISOString(),
    });
    return NextResponse.json({ success: true, deviceId: targetDevice, message: "Heartbeat diterima" });
  } catch (error) {
    console.error("Gateway heartbeat error:", error);
    return NextResponse.json({
      success: false,
      message: "Gagal menyimpan heartbeat",
    }, { status: 500 });
  }
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const deviceId = normalizeDeviceId(searchParams.get("deviceId") || "AGROPUMA1");
  if (!SUPPORTED_GATEWAY_DEVICES.has(deviceId)) {
    return NextResponse.json({
      success: false,
      message: "Device not found",
      isOffline: true,
    });
  }

  try {
    const status = await readGatewayStatus(deviceId);
    if (!status || status.isOffline) {
      await notifyDeviceConnection(deviceId, false, {
        ip: typeof status?.ip === "string" ? status.ip : undefined,
        lastSeen: status?.lastSeen ? new Date(Number(status.lastSeen)).toISOString() : undefined,
      });
      return NextResponse.json({ success: false, message: "Perangkat offline", isOffline: true, lastSeen: status?.lastSeen || null });
    }
    await notifyDeviceConnection(deviceId, true);
    return NextResponse.json({
      success: true,
      deviceData: status,
      isOffline: false,
    });
  } catch (error) {
    console.error("Gateway status error:", error);
    return NextResponse.json({
      success: false,
      message: "Gagal membaca status perangkat",
      isOffline: true,
    }, { status: 500 });
  }
}
