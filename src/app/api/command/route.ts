import { NextRequest, NextResponse } from "next/server";

import { getPrisma } from "@/lib/db";
import { jsonError } from "@/lib/utils/errors";
import { formatINR, formatInrCompact } from "@/lib/utils/money";
import { loadDashboard, loadRecoveryQueue, runSimulator } from "@/lib/workspace/queries";
import { runRevenueAgent } from "@/lib/agent/revenue-agent";
import { DEFAULT_MERCHANT_POLICY } from "@/lib/types";
import { answerDemoCommand } from "@/lib/demo/commands";
import { parseDemoIntent } from "@/lib/demo/intent";
import { isDemoRequest } from "@/lib/demo/http";
import { buildIntelligenceFromTwin } from "@/lib/intelligence/from-twin";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as { q?: string };
    const q = body.q?.trim() ?? "";
    if (!q) {
      return NextResponse.json({ ok: false, error: "Ask a question first." }, { status: 400 });
    }

    if (isDemoRequest(request)) {
      return NextResponse.json({ ok: true, ...answerDemoCommand(q), disclaimer: "DEMO MODE — simulated rupees. Not a Razorpay settlement." });
    }

    const intent = parseDemoIntent(q);
    const db = getPrisma();

    if (intent === "recoverable" || intent === "leakage" || intent === "causal") {
      const dash = await loadDashboard(db, "7d");
      if (intent === "causal") {
        const causal = buildIntelligenceFromTwin(dash.twin).causal;
        const [primary, secondary, third] = causal.causes;
        return NextResponse.json({
          ok: true,
          intent,
          title: "What caused the revenue drop?",
          body: `${formatInrCompact(causal.declinePaise)} at risk. Primary: ${primary?.label} (${formatInrCompact(primary?.amountPaise ?? 0)}). Secondary: ${secondary?.label} (${formatInrCompact(secondary?.amountPaise ?? 0)}). Third: ${third?.label} (${formatInrCompact(third?.amountPaise ?? 0)}). ${causal.recommendation}`,
          data: causal,
          demoAction: "none",
          source: "live",
        });
      }
      const bodyText =
        intent === "recoverable"
          ? `${formatINR(dash.hero.recoverablePaise)} recoverable of ${formatINR(dash.hero.revenueAtRiskPaise)} still at risk.`
          : `Payment ${formatInrCompact(dash.twin.leakage.failedRevenuePaise)}, checkout ${formatInrCompact(dash.twin.leakage.abandonedCheckoutPaise)}, subscription ${formatInrCompact(dash.twin.leakage.subscriptionFailurePaise)}.`;
      return NextResponse.json({
        ok: true,
        intent,
        title: intent === "recoverable" ? "Recoverable revenue" : "Where we are losing money",
        body: bodyText,
        data: intent === "recoverable" ? dash.hero : dash.twin.leakage,
        demoAction: "none",
        source: "live",
      });
    }

    if (intent === "prioritize") {
      const queue = await loadRecoveryQueue(db, { sort: "expected", limit: 5 });
      return NextResponse.json({
        ok: true,
        intent,
        title: "Priority customers",
        body: queue.items.map((row) => `${row.customer} · ${formatINR(row.expectedRecoveryPaise)}`).join("; ") || "No open opportunities.",
        data: queue.items,
        demoAction: "none",
        source: "live",
      });
    }

    if (intent === "simulate_retry") {
      const result = await runSimulator(db, { strategy: "SMART_RETRY", minProbability: 0.55 });
      const sim = "winner" in result ? result.winner : result;
      return NextResponse.json({
        ok: true,
        intent,
        title: "Simulation",
        body: `Smart Retry on high-probability failures: expected ${formatINR(sim.expectedRecoveryPaise)} net ${formatINR(sim.netRevenueImpactPaise)}.`,
        data: sim,
        demoAction: "simulate",
        source: "live",
      });
    }

    if (intent === "recover") {
      const desk = await loadDashboard(db, "7d");
      const tick = await runRevenueAgent(db, {
        merchantId: desk.twin.merchant.merchantId,
        policy: { ...DEFAULT_MERCHANT_POLICY, allowedActions: [...DEFAULT_MERCHANT_POLICY.allowedActions], autopilotEnabled: true },
        mode: "FULL_AUTOPILOT",
        limit: 3,
      });
      return NextResponse.json({
        ok: true,
        intent,
        title: "Agent tick",
        body: `${tick.reason} Recovered ${formatINR(tick.recoveredPaise)} on this tick (live mock rail, not Razorpay unless keys are configured).`,
        data: { recoveredPaise: tick.recoveredPaise, steps: tick.steps },
        demoAction: "recover",
        source: "live",
      });
    }

    if (intent === "safety") {
      return NextResponse.json({
        ok: true,
        intent,
        title: "Live / mock mode",
        body: "This session is not DEMO MODE. Numbers come from the live Digital Revenue Twin. Captures use the configured payment provider (mock unless Razorpay keys are set). Simulated demo rupees are not mixed in.",
        demoAction: "none",
        source: "live",
      });
    }

    if (intent === "recommend") {
      const result = await runSimulator(db, { compare: true });
      const winner = "winner" in result ? result.winner : result;
      return NextResponse.json({
        ok: true,
        intent,
        title: "Recommended strategy",
        body: `${winner.strategy.replaceAll("_", " ")} has the highest expected net revenue on the live failed inventory (${formatINR(winner.netRevenueImpactPaise)}).`,
        data: winner,
        demoAction: "simulate",
        source: "live",
      });
    }

    return NextResponse.json({
      ok: true,
      intent: "unknown",
      title: "Not in the live twin for that question",
      body: "I don't have a backed answer for that. Ask how much is recoverable, where money is leaking, why revenue dropped, who to prioritize, simulate retries, or recover eligible payments.",
      demoAction: "none",
      source: "live",
    });
  } catch (error) {
    const body = jsonError(error);
    return NextResponse.json(body, { status: body.status });
  }
}
