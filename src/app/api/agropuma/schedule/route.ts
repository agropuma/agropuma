import { NextResponse } from "next/server";
import {
  isValidAgropumaSchedule,
  readAgropumaSchedule,
  writeAgropumaSchedule,
} from "@/lib/agropumaScheduleStore";

export const dynamic = "force-dynamic";

export async function GET() {
  const schedule = await readAgropumaSchedule();
  return NextResponse.json(
    { success: true, schedule },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  if (!isValidAgropumaSchedule(body)) {
    return NextResponse.json(
      {
        success: false,
        message:
          "Jadwal tidak valid. Format jam harus HH:MM dan jam selesai harus lebih besar dari jam mulai.",
      },
      { status: 400 },
    );
  }

  const schedule = { dayStart: body.dayStart, dayEnd: body.dayEnd };

  try {
    await writeAgropumaSchedule(schedule);
  } catch {
    return NextResponse.json(
      { success: false, message: "Gagal menyimpan jadwal ke server." },
      { status: 500 },
    );
  }

  return NextResponse.json({ success: true, schedule });
}
