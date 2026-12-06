import { NextResponse } from "next/server";
import crypto from "crypto";
import { queueGatewayCommand, SUPPORTED_GATEWAY_DEVICES } from "@/lib/cloudGatewayStore";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { deviceId, command, parameter, nextSchedule, rtc } = body;

    if (!deviceId || !command || !parameter) {
      return NextResponse.json(
        {
          success: false,
          message: "deviceId, command, dan parameter wajib diisi",
        },
        { status: 400 }
      );
    }

    const targetDevice = deviceId.toUpperCase();

    // Validasi device yang didukung
    if (!SUPPORTED_GATEWAY_DEVICES.has(targetDevice)) {
      return NextResponse.json(
        {
          success: false,
          message: "Device not found",
        },
        { status: 404 }
      );
    }

    const commandId = `cmd-${crypto.randomUUID()}`;
    await queueGatewayCommand({ commandId, deviceId: targetDevice, command, parameter, createdAt: Date.now() });

    return NextResponse.json(
      {
        success: true,
        message: "Command masuk antrean cloud; menunggu ESP32 mengambilnya",
        commandId,
        status: "PENDING",
        nextSchedule,
        rtc,
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("ESP32 command error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Command gagal disimpan ke cloud",
      },
      { status: 502 }
    );
  }
}
