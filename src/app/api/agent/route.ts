import { NextRequest, NextResponse } from "next/server";

import { getPrisma } from "@/lib/db";
import { jsonError } from "@/lib/utils/errors";
import { loadAgentDesk } from "@/lib/workspace/queries";
import { runRevenueAgent } from "@/lib/agent/revenue-agent";
import { computeRevenueTwin } from "@/lib/revenue-twin/build";
import { buildIntelligenceFromTwin } from "@/lib/intelligence/from-twin";
import { DEFAULT_MERCHANT_POLICY } from "@/lib/types";
import type { AutopilotRunMode } from "@/lib/types";
import { isDemoRequest } from "@/lib/demo/http";
import { completeDemoRuntime, demoActivityPayload, getDemoRuntime, setDemoApproval } from "@/lib/demo/runtime";
import { DEMO } from "@/lib/demo/snapshot";
import { buildDemoIntelligence } from "@/lib/demo/state";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    if (isDemoRequest(request)) {
      const runtime = getDemoRuntime();
      const intelligence = buildDemoIntelligence(runtime);
      return NextResponse.json({
        ok: true,
        demo: true,
        disclaimer: DEMO.disclaimer,
        merchant: { id: "merch_meadowbox", name: "Meadowbox Wellness", autopilotStatus: runtime.completed ? "FULL" : "APPROVAL" },
        stats: {
          analyzed: DEMO.transactions,
          opportunities: DEMO.opportunities,
          actions: runtime.completed ? DEMO.policySplit.allow : 0,
          recoveredPaise: runtime.recoveredPaise,
        },
        current: runtime.completed
          ? { task: "LEARN", reasoning: intelligence.reasoning.at(-1)?.summary ?? "Twin updated.", at: new Date().toISOString() }
          : { task: "DETECT", reasoning: "Analyzing failed payment clusters...", at: null },
        activity: demoActivityPayload().items,
        policy: { autopilotMode: runtime.completed ? "full" : "approval" },
        intelligence,
      });
    }
    const db = getPrisma();
    const data = await loadAgentDesk(db);
    const twin = await computeRevenueTwin(db);
    return NextResponse.json({ ok: true, ...data, intelligence: buildIntelligenceFromTwin(twin) });
  } catch (error) {
    const body = jsonError(error);
    return NextResponse.json(body, { status: body.status });
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json().catch(() => ({}))) as {
      mode?: AutopilotRunMode;
      limit?: number;
      transactionIds?: string[];
      approval?: "WAITING" | "APPROVED" | "REJECTED";
    };
    if (isDemoRequest(request)) {
      if (body.approval === "APPROVED" || body.approval === "REJECTED") {
        const runtime = setDemoApproval(body.approval);
        const intelligence = buildDemoIntelligence(runtime);
        return NextResponse.json({
          ok: true,
          demo: true,
          disclaimer: DEMO.disclaimer,
          tick: {
            ran: false,
            reason: body.approval === "APPROVED"
              ? "High-value ticket approved. Remaining allowed actions still need Enable Autopilot."
              : "High-value ticket rejected. Policy held.",
            steps: intelligence.reasoning.map((row) => ({ stage: row.stage, ok: true, summary: row.summary })),
            mode: "APPROVAL_REQUIRED",
            selectedStrategy: intelligence.decision.strategy,
            recoveredPaise: runtime.recoveredPaise,
            predictedRecoveryPaise: DEMO.projectedPaise,
            detectedAtRiskPaise: DEMO.atRiskPaise,
            policyCounts: DEMO.policySplit,
          },
          intelligence,
        });
      }
      const runtime = completeDemoRuntime();
      const intelligence = buildDemoIntelligence(runtime);
      return NextResponse.json({
        ok: true,
        demo: true,
        disclaimer: DEMO.disclaimer,
        tick: {
          ran: true,
          reason: intelligence.decision.why,
          steps: intelligence.reasoning.map((row) => ({ stage: row.stage, ok: true, summary: row.summary })),
          mode: "FULL_AUTOPILOT",
          selectedStrategy: intelligence.decision.strategy,
          recoveredPaise: runtime.recoveredPaise,
          predictedRecoveryPaise: DEMO.projectedPaise,
          detectedAtRiskPaise: DEMO.atRiskPaise,
          policyCounts: DEMO.policySplit,
        },
        intelligence,
      });
    }
    const db = getPrisma();
    const desk = await loadAgentDesk(db);
    const tick = await runRevenueAgent(db, {
      merchantId: desk.merchant.id,
      policy: {
        ...DEFAULT_MERCHANT_POLICY,
        ...desk.policy,
        allowedActions: desk.policy.allowedActions,
        autopilotEnabled: true,
      },
      mode: body.mode ?? "ANALYSIS_ONLY",
      limit: Math.min(8, Math.max(1, body.limit ?? 3)),
      transactionIds: body.transactionIds,
    });
    return NextResponse.json({
      ok: true,
      tick: {
        ran: tick.ran,
        reason: tick.reason,
        steps: tick.steps,
        mode: tick.mode,
        selectedStrategy: tick.selectedStrategy,
        recoveredPaise: tick.recoveredPaise,
        predictedRecoveryPaise: tick.predictedRecoveryPaise,
        detectedAtRiskPaise: tick.detectedAtRiskPaise,
        policyCounts: tick.policyCounts,
      },
    });
  } catch (error) {
    const body = jsonError(error);
    return NextResponse.json(body, { status: body.status });
  }
}
