import { NextResponse } from "next/server";

import { getPublicRuntimeStatus } from "@/lib/env";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({
    ok: true,
    product: "Revenue Autopilot",
    tagline: "Recover lost revenue. Automatically.",
    loop: ["DETECT", "PREDICT", "SIMULATE", "DECIDE", "ACT", "MEASURE", "LEARN"],
    ...getPublicRuntimeStatus(),
    timestamp: new Date().toISOString(),
  });
}
