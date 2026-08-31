import { NextRequest, NextResponse } from "next/server";

import { describeProvider } from "@/lib/payment-provider";
import { getPublicRuntimeStatus } from "@/lib/env";
import { isDemoRequest } from "@/lib/demo/http";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const provider = describeProvider();
  const demo = isDemoRequest(request);

  return NextResponse.json({
    ok: true,
    ...getPublicRuntimeStatus(),
    demoMode: demo,
    operatingMode: demo ? "DEMO" : provider.effective === "razorpay" ? "LIVE_RAZORPAY" : "LIVE_MOCK",
    provider: {
      mode: provider.runtimeMode,
      requested: provider.requested,
      effective: provider.effective,
      fallbackReason: provider.fallbackReason,
    },
    modules: {
      db: "ready",
      ai: "ready",
      agent: "ready",
      revenueTwin: "ready",
      simulation: "ready",
      paymentProvider: provider.effective,
      policy: "ready",
      analytics: "ready",
      demo: "ready",
    },
  });
}
