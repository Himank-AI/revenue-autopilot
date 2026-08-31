import { NextRequest, NextResponse } from "next/server";

import { getPrisma } from "@/lib/db";
import { jsonError } from "@/lib/utils/errors";
import { runSimulator } from "@/lib/workspace/queries";
import type { SimulationStrategy } from "@/lib/types";
import { isDemoRequest } from "@/lib/demo/http";
import { DEMO } from "@/lib/demo/snapshot";
import { simulateDemoWhatIf } from "@/lib/demo/state";
import { runDemoEngine } from "@/lib/demo/commands";

export const dynamic = "force-dynamic";

interface SimulateBody {
  compare?: boolean;
  strategy?: SimulationStrategy;
  minProbability?: number;
  highValueOnly?: boolean;
  retryShare?: number;
  linkShare?: number;
  reminderShare?: number;
  alternateShare?: number;
  maxRetries?: number;
  approvalThresholdPaise?: number;
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json().catch(() => ({}))) as SimulateBody;
    if (isDemoRequest(request)) {
      const engine = runDemoEngine();
      const sim = simulateDemoWhatIf({
        minProbability: body.minProbability,
        highValueOnly: body.highValueOnly,
        retryShare: body.retryShare,
        linkShare: body.linkShare,
        reminderShare: body.reminderShare,
        alternateShare: body.alternateShare,
        maxRetries: body.maxRetries,
        approvalThresholdPaise: body.approvalThresholdPaise,
      });
      if (body.compare) {
        return NextResponse.json({
          ok: true,
          demo: true,
          disclaimer: DEMO.disclaimer,
          result: {
            results: sim.results,
            winner: sim.winner,
            why: sim.why,
            engineWinner: engine.winner.strategy,
          },
        });
      }
      const row = sim.results.find((item) => item.strategy === body.strategy) ?? sim.results[0]!;
      return NextResponse.json({
        ok: true,
        demo: true,
        disclaimer: DEMO.disclaimer,
        result: row,
        why: sim.why,
        winner: sim.winner,
      });
    }
    const result = await runSimulator(getPrisma(), {
      strategy: body.strategy,
      compare: body.compare,
      minProbability: body.minProbability,
      highValueOnly: body.highValueOnly,
    });
    const why =
      "winner" in result
        ? whyFromComparison(result.winner.strategy, result.results)
        : undefined;
    return NextResponse.json({ ok: true, result: "winner" in result ? { ...result, why } : result, why });
  } catch (error) {
    const body = jsonError(error);
    return NextResponse.json(body, { status: body.status });
  }
}

function whyFromComparison(
  winner: string,
  results: { strategy: string; netRevenueImpactPaise: number }[],
) {
  const best = results.find((row) => row.strategy === winner);
  const runner = results
    .filter((row) => row.strategy !== winner)
    .sort((a, b) => b.netRevenueImpactPaise - a.netRevenueImpactPaise)[0];
  if (!best || !runner) return `${winner.replaceAll("_", " ")} is the only evaluated strategy.`;
  const lift = runner.netRevenueImpactPaise > 0
    ? (best.netRevenueImpactPaise - runner.netRevenueImpactPaise) / runner.netRevenueImpactPaise
    : 1;
  return `${winner.replaceAll("_", " ")} produces ${(lift * 100).toFixed(1)}% more expected net revenue than ${runner.strategy.replaceAll("_", " ")} on the live failed inventory after cost and policy.`;
}
