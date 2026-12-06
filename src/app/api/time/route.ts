import { NextResponse } from "next/server";

// Endpoint waktu server untuk sinkronisasi RTC perangkat AGROPUMA.
// Nilai epoch selalu UTC; perangkat yang menambahkan offset zona waktunya.
export const dynamic = "force-dynamic";

export async function GET() {
  const now = Date.now();
  return NextResponse.json(
    {
      success: true,
      epoch: Math.floor(now / 1000),
      iso: new Date(now).toISOString(),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
