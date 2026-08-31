import { NextRequest, NextResponse } from "next/server";

import { DEMO } from "@/lib/demo/snapshot";
import { completeDemoRuntime, getDemoRuntime, resetDemoRuntime } from "@/lib/demo/runtime";
import { withDemoCookie } from "@/lib/demo/http";
import { runDemoEngine } from "@/lib/demo/commands";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({
    ok: true,
    disclaimer: DEMO.disclaimer,
    snapshot: {
      transactions: DEMO.transactions,
      processedPaise: DEMO.processedPaise,
      atRiskPaise: DEMO.atRiskPaise,
      recoverablePaise: DEMO.recoverablePaise,
      projectedPaise: DEMO.projectedPaise,
      recoveredFinalPaise: DEMO.recoveredFinalPaise,
      opportunities: DEMO.opportunities,
      actions: DEMO.actions,
    },
    runtime: getDemoRuntime(),
  });
}

export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => ({}))) as {
    action?: "enable" | "disable" | "reset" | "complete" | "simulate";
  };
  const action = body.action ?? "enable";

  if (action === "disable") {
    return withDemoCookie(NextResponse.json({ ok: true, enabled: false, runtime: resetDemoRuntime() }), false);
  }
  if (action === "reset") {
    return withDemoCookie(NextResponse.json({ ok: true, enabled: true, runtime: resetDemoRuntime(), disclaimer: DEMO.disclaimer }), true);
  }
  if (action === "complete") {
    return withDemoCookie(NextResponse.json({ ok: true, enabled: true, runtime: completeDemoRuntime(), disclaimer: DEMO.disclaimer }), true);
  }
  if (action === "simulate") {
    const engine = runDemoEngine();
    return NextResponse.json({
      ok: true,
      disclaimer: DEMO.disclaimer,
      engine: {
        winner: engine.winner.strategy,
        netRevenueImpactPaise: engine.winner.netRevenueImpactPaise,
        results: engine.results.map((row) => ({
          strategy: row.strategy,
          expectedRecoveryPaise: row.expectedRecoveryPaise,
          netRevenueImpactPaise: row.netRevenueImpactPaise,
          confidence: row.confidence,
        })),
      },
    });
  }

  return withDemoCookie(NextResponse.json({ ok: true, enabled: true, runtime: getDemoRuntime(), disclaimer: DEMO.disclaimer }), true);
}
