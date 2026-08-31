import { PrismaClient } from "@prisma/client";

import { runRevenueAgent } from "../src/lib/agent/revenue-agent";
import { evaluateActionPolicy } from "../src/lib/agent/policy-engine";
import { persistAnalysis } from "../src/lib/ai/recovery-engine/analyze";
import { computeRevenueTwin } from "../src/lib/revenue-twin/build";
import {
  calculateNetRevenueImpact,
  calculateProjectedRecovery,
  calculateProjectedRevenue,
  compareStrategies,
  compareStrategiesOnTargets,
  projectAction,
  simulateStrategy,
  simulateStrategyOnTargets,
  simulateTransactionAction,
} from "../src/lib/simulation/engine";
import { answerWhatIf } from "../src/lib/simulation/what-if";
import { predictionAccuracyFromTotals } from "../src/lib/simulation/accuracy";
import type { SimulationTarget } from "../src/lib/simulation/types";
import { DEFAULT_MERCHANT_POLICY } from "../src/lib/types";
import { formatINR, formatPercent } from "../src/lib/utils/money";

const prisma = new PrismaClient();

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

function syntheticTargets(): SimulationTarget[] {
  const reasons = [
    "NETWORK_FAILURE",
    "GATEWAY_TIMEOUT",
    "BANK_DECLINE",
    "UPI_FAILURE",
    "INSUFFICIENT_FUNDS",
  ] as const;
  const amountPaise = 124_000;
  return Array.from({ length: 1000 }, (_, i) => ({
    transactionId: `sim_${i}`,
    amountPaise,
    failureReason: reasons[i % reasons.length]!,
    recoveryProbability: 0.38 + ((i % 7) * 0.02),
    retryCount: i % 4 === 0 ? 1 : 0,
    riskLevel: i % 11 === 0 ? "HIGH" : "LOW",
    customerId: `cust_${i}`,
    lifetimeValuePaise: amountPaise * 3,
  }));
}

async function main() {
  console.log("=== Layer 6 — Digital Revenue Twin simulation ===");

  const a = projectAction({
    amountPaise: 49_900,
    failureReason: "NETWORK_FAILURE",
    baseProbability: 0.62,
    retryCount: 0,
    strategy: "SMART_RETRY",
  });
  const b = projectAction({
    amountPaise: 49_900,
    failureReason: "NETWORK_FAILURE",
    baseProbability: 0.62,
    retryCount: 0,
    strategy: "SMART_RETRY",
  });
  assert(JSON.stringify(a) === JSON.stringify(b), "projectAction must be deterministic");

  const policy = { ...DEFAULT_MERCHANT_POLICY, allowedActions: [...DEFAULT_MERCHANT_POLICY.allowedActions] };
  const denied = evaluateActionPolicy({
    policy,
    action: "SMART_RETRY",
    amountPaise: 10_000,
    retryCount: 0,
    recoveryProbability: 0.7,
    remindersSent: 0,
    riskLevel: "HIGH",
  });
  assert(denied.verdict === "DENY", `HIGH risk must be DENY, got ${denied.verdict}`);

  const capped = evaluateActionPolicy({
    policy,
    action: "SMART_RETRY",
    amountPaise: 10_000,
    retryCount: 3,
    recoveryProbability: 0.8,
    remindersSent: 0,
    riskLevel: "LOW",
  });
  assert(capped.verdict === "DENY", "Retry cap must DENY");

  const approval = evaluateActionPolicy({
    policy,
    action: "PAYMENT_LINK",
    amountPaise: 600_000,
    retryCount: 0,
    recoveryProbability: 0.7,
    remindersSent: 0,
    riskLevel: "LOW",
  });
  assert(approval.verdict === "REQUIRE_APPROVAL", "High-value must require approval");

  const allow = evaluateActionPolicy({
    policy,
    action: "SMART_RETRY",
    amountPaise: 12_000,
    retryCount: 0,
    recoveryProbability: 0.7,
    remindersSent: 0,
    riskLevel: "LOW",
  });
  assert(allow.verdict === "ALLOW", "In-policy retry must ALLOW");

  const targets = syntheticTargets();
  const rates = new Map<string, { rate: number; n: number }>([
    ["SMART_RETRY", { rate: 0.41, n: 80 }],
    ["PAYMENT_LINK", { rate: 0.33, n: 40 }],
  ]);
  const comparison = compareStrategiesOnTargets(targets, rates, policy);
  const retry = comparison.results.find((row) => row.strategy === "SMART_RETRY");
  const none = comparison.results.find((row) => row.strategy === "NO_ACTION");
  assert(retry, "SMART_RETRY missing");
  assert(none, "NO_ACTION missing");
  assert(retry.revenueAtRiskPaise === 124_000_000, `At risk should be ₹12,40,000, got ${retry.revenueAtRiskPaise}`);
  assert(retry.expectedRecoveryPaise > 0, "Projected recovery was zero");
  assert(retry.expectedRecoveryRate > 0.1 && retry.expectedRecoveryRate < 0.7, `Recovery rate out of band: ${retry.expectedRecoveryRate}`);
  assert(none.netRevenueImpactPaise === 0, "NO_ACTION net should be 0");
  assert(
    comparison.winner.netRevenueImpactPaise ===
      Math.max(...comparison.results.map((row) => row.netRevenueImpactPaise)),
    "Winner is not highest net revenue",
  );
  const again = compareStrategiesOnTargets(targets, rates, policy);
  assert(JSON.stringify(comparison.results.map(stripProjections)) === JSON.stringify(again.results.map(stripProjections)), "compareStrategies must be deterministic");

  const skippedHighRisk = retry.projections.filter((row) => !row.policyAllowed).length;
  assert(skippedHighRisk > 0, "Policy should skip HIGH-risk synthetic rows");

  console.log({
    atRisk: formatINR(retry.revenueAtRiskPaise),
    smartRetryExpected: formatINR(retry.expectedRecoveryPaise),
    smartRetryRate: formatPercent(retry.expectedRecoveryRate),
    net: formatINR(retry.netRevenueImpactPaise),
    winner: comparison.winner.strategy,
    projectedRevenue: formatINR(calculateProjectedRevenue(retry)),
    projectedRecovery: formatPercent(calculateProjectedRecovery(retry)),
    netFn: formatINR(calculateNetRevenueImpact(retry)),
  });

  const liveRetry = await simulateStrategy(prisma, { strategy: "SMART_RETRY" });
  const liveAgain = await simulateStrategy(prisma, { strategy: "SMART_RETRY" });
  assert(
    liveRetry.expectedRecoveryPaise === liveAgain.expectedRecoveryPaise &&
      liveRetry.transactionsAffected === liveAgain.transactionsAffected,
    "Live simulateStrategy must be deterministic",
  );
  const liveCompare = await compareStrategies(prisma, {
    strategies: ["SMART_RETRY", "PAYMENT_LINK", "PAYMENT_REMINDER", "COMBINED_RECOVERY", "NO_ACTION"],
  });
  console.log(
    "live comparison",
    liveCompare.results.map((row) => ({
      strategy: row.strategy,
      affected: row.transactionsAffected,
      skipped: row.transactionsSkippedByPolicy,
      expected: formatINR(row.expectedRecoveryPaise),
      net: formatINR(row.netRevenueImpactPaise),
    })),
  );
  assert(liveCompare.winner.strategy !== "NO_ACTION" || liveCompare.winner.netRevenueImpactPaise === 0, "Unexpected empty winner");

  const links = await answerWhatIf(prisma, "payment_links");
  const combined = await answerWhatIf(prisma, "combined_retry_and_alternate");
  assert(links.strategy === "PAYMENT_LINK", "What-if payment links mismatch");
  assert(combined.strategy === "COMBINED_RECOVERY", "What-if combined mismatch");
  console.log("what-if links", formatINR(links.expectedRecoveryPaise), "combined", formatINR(combined.expectedRecoveryPaise));

  const oneOff = simulateTransactionAction(
    {
      transactionId: "x",
      amountPaise: 20_000,
      failureReason: "CARD_EXPIRED",
      recoveryProbability: 0.4,
      retryCount: 2,
      riskLevel: "LOW",
      customerId: "c",
      lifetimeValuePaise: 80_000,
    },
    "ALTERNATE_PAYMENT_METHOD",
  );
  assert(oneOff.projectedProbability > 0, "simulateTransactionAction returned no probability");

  console.log("=== Layer 7 — Autonomous revenue agent ===");

  const beforeTwin = await computeRevenueTwin(prisma);
  const pool = await prisma.transaction.findMany({
    where: {
      status: "FAILED",
      amountPaise: { lt: 500_000, gte: 5_000 },
      riskLevel: { in: ["LOW", "MEDIUM"] },
      failureReason: { in: ["NETWORK_FAILURE", "GATEWAY_TIMEOUT", "BANK_DECLINE"] },
    },
    take: 25,
    orderBy: { amountPaise: "asc" },
  });
  assert(pool.length > 0, "No in-policy failed transaction available for E2E");

  let scored = pool[0]!;
  for (const row of pool) {
    await persistAnalysis(prisma, row.id);
    const analyzed = await prisma.transaction.findUniqueOrThrow({ where: { id: row.id } });
    if (analyzed.recoveryProbability >= 0.4 && analyzed.riskLevel !== "HIGH") {
      scored = analyzed;
      break;
    }
    scored = analyzed;
  }
  assert(scored.recoveryScore >= 0, "Recovery score missing");
  console.log("e2e txn", {
    id: scored.id,
    amount: formatINR(scored.amountPaise),
    score: scored.recoveryScore,
    p: scored.recoveryProbability,
    risk: scored.riskLevel,
    reason: scored.failureReason,
  });

  const tick = await runRevenueAgent(prisma, {
    merchantId: scored.merchantId,
    policy: {
      ...DEFAULT_MERCHANT_POLICY,
      allowedActions: [...DEFAULT_MERCHANT_POLICY.allowedActions],
      autopilotEnabled: true,
      autopilotMode: "full",
    },
    mode: "FULL_AUTOPILOT",
    limit: 1,
    transactionIds: [scored.id],
  });

  console.log({
    ran: tick.ran,
    mode: tick.mode,
    strategy: tick.selectedStrategy,
    steps: tick.steps.map((step) => `${step.stage}: ${step.summary}`),
    recovered: formatINR(tick.recoveredPaise),
    policy: tick.policyCounts,
  });

  assert(tick.ran, "Agent did not run");
  const stageNames = tick.steps.map((step) => step.stage);
  for (const stage of ["DETECT", "PREDICT", "SIMULATE", "DECIDE", "POLICY_CHECK", "ACT", "MEASURE", "LEARN"]) {
    assert(stageNames.includes(stage as typeof stageNames[number]), `Missing stage ${stage}`);
  }
  assert(tick.steps.every((step) => step.ok), `A loop step failed: ${JSON.stringify(tick.steps)}`);
  assert(tick.eventIds.length >= 6, `Expected agent events, got ${tick.eventIds.length}`);

  const events = await prisma.agentEvent.findMany({
    where: { id: { in: tick.eventIds } },
    orderBy: { timestamp: "asc" },
  });
  const types = new Set(events.map((row) => row.type));
  for (const type of ["DETECTED", "PREDICTED", "SIMULATED", "DECIDED", "MEASURED", "LEARNED"]) {
    assert(types.has(type as (typeof events)[number]["type"]), `Missing AgentEvent ${type}`);
  }
  assert(
    tick.selectedStrategy === "NO_ACTION" ||
      tick.outcomes.length >= 1 ||
      tick.policyCounts.deny >= 1 ||
      tick.policyCounts.approval >= 1,
    "Policy/action produced no outcome",
  );

  const afterTwin = await computeRevenueTwin(prisma);
  const resultRow = await prisma.recoveryResult.findFirst({
    where: { action: { transactionId: scored.id } },
    orderBy: { timestamp: "desc" },
  });
  const actionRow = await prisma.aIAction.findFirst({
    where: { transactionId: scored.id },
    orderBy: { executedAt: "desc" },
  });
  assert(actionRow || resultRow || tick.outcomes[0], "No AIAction/RecoveryResult after agent tick");

  if (tick.recoveredPaise > 0) {
    assert(
      afterTwin.leakage.recoveredRevenuePaise >= beforeTwin.leakage.recoveredRevenuePaise,
      "Twin recovered revenue did not update after a successful recovery",
    );
  }

  const accuracy = predictionAccuracyFromTotals(
    tick.steps.find((step) => step.stage === "MEASURE") ? tick.predictedRecoveryPaise : 0,
    tick.recoveredPaise,
  );
  console.log("predictionAccuracy sample", accuracy);
  console.log("updated recovered", formatINR(afterTwin.leakage.recoveredRevenuePaise));

  const analysisOnly = await runRevenueAgent(prisma, {
    merchantId: scored.merchantId,
    policy: {
      ...DEFAULT_MERCHANT_POLICY,
      allowedActions: [...DEFAULT_MERCHANT_POLICY.allowedActions],
      autopilotEnabled: false,
      autopilotMode: "analysis",
    },
    mode: "ANALYSIS_ONLY",
    limit: 1,
    transactionIds: [scored.id],
  });
  assert(analysisOnly.outcomes.every((row) => row.status === "PENDING" || row.status === "SKIPPED") || analysisOnly.outcomes.length === 0, "ANALYSIS_ONLY must not execute financial actions");

  console.log("Verification passed.");
}

function stripProjections(sim: { strategy: string; expectedRecoveryPaise: number; netRevenueImpactPaise: number; transactionsAffected: number }) {
  return {
    strategy: sim.strategy,
    expectedRecoveryPaise: sim.expectedRecoveryPaise,
    netRevenueImpactPaise: sim.netRevenueImpactPaise,
    transactionsAffected: sim.transactionsAffected,
  };
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
