import { NextResponse } from "next/server";
import { readGatewayCommand } from "@/lib/cloudGatewayStore";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const deviceId = (searchParams.get("deviceId") || "AGROPUMA1").toUpperCase();
  const commandId = searchParams.get("commandId");
  if (!["AGROPUMA1"].includes(deviceId)) {
    return NextResponse.json({
      success: false,
      acknowledged: false,
      message: "Device not found"
    });
  }

  try {
    if (!commandId) return NextResponse.json({ success: false, acknowledged: false, message: "commandId belum tersedia" });

    const command = await readGatewayCommand(deviceId, commandId);
    return NextResponse.json({ success: command?.status === "SUCCESS", acknowledged: command?.status === "SUCCESS", command });
  } catch {
    return NextResponse.json({
      success: false,
      acknowledged: false,
      message: "Device offline"
    });
  }
}
