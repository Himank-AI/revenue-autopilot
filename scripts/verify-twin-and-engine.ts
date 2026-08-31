import { PrismaClient } from "@prisma/client";

import { analyzeAllRecoverableTransactions, analyzeSignals } from "../src/lib/ai/recovery-engine/analyze";
import type { RecoverySignals } from "../src/lib/ai/recovery-engine/types";
import { computeRevenueTwin } from "../src/lib/revenue-twin/build";
import { formatINR, formatPercent } from "../src/lib/utils/money";

const prisma = new PrismaClient();

async function main() {
  console.log("=== Layer 4 — Digital Revenue Twin ===");
  const twin = await computeRevenueTwin(prisma);
  const L = twin.leakage;

  console.log({
    merchant: twin.merchant.name,
    customers: twin.merchant.customerCount,
    transactions: twin.transactionStatistics.count,
    attempted: formatINR(L.totalAttemptedPaise),
    successful: formatINR(L.successfulRevenuePaise),
    failed: formatINR(L.failedRevenuePaise),
    abandoned: formatINR(L.abandonedCheckoutPaise),
    subscriptionFail: formatINR(L.subscriptionFailurePaise),
    recovered: formatINR(L.recoveredRevenuePaise),
    atRisk: formatINR(L.stillAtRiskPaise),
    recoverable: formatINR(L.recoverableRevenuePaise),
    captureRate: formatPercent(L.captureRate),
  });

  const accounted =
    L.successfulRevenuePaise +
    L.failedRevenuePaise +
    L.abandonedCheckoutPaise +
    (twin.transactionStatistics.byStatus["PENDING"]?.amountPaise ?? 0) +
    (twin.transactionStatistics.byStatus["REFUNDED"]?.amountPaise ?? 0);
  if (accounted !== L.totalAttemptedPaise) {
    throw new Error(`Leakage identity failed: accounted ${accounted} vs attempted ${L.totalAttemptedPaise}`);
  }
  if (L.recoverableRevenuePaise > L.stillAtRiskPaise) {
    throw new Error("Recoverable revenue cannot exceed revenue still at risk");
  }
  if (L.totalAttemptedPaise <= 0) throw new Error("Twin returned hardcoded/empty attempted revenue");

  const hv = twin.segments.find((s) => s.segment === "HIGH_VALUE");
  const rf = twin.segments.find((s) => s.segment === "REPEATED_FAILURE");
  if (!hv || hv.customerCount < 1) throw new Error("HIGH_VALUE segment empty");
  if (!rf || rf.customerCount < 1) throw new Error("REPEATED_FAILURE segment empty");
  for (const seg of twin.segments) {
    console.log(`  segment ${seg.segment}: ${seg.customerCount} customers, LTV ${formatINR(seg.lifetimeValuePaise)}`);
  }

  for (const method of twin.paymentMethods) {
    if (method.attempts === 0) continue;
    if (method.successRate < 0 || method.successRate > 1) throw new Error(`${method.method} successRate out of range`);
    console.log(
      `  ${method.method}: success ${formatPercent(method.successRate)} fail ${formatPercent(method.failureRate)} avg ${formatINR(method.averageTicketPaise)} recovered ${formatINR(method.recoveredRevenuePaise)}`,
    );
  }

  if (twin.patterns.length < 1) throw new Error("Expected at least one detected leakage pattern");
  console.log(
    "patterns:",
    twin.patterns.map((p) => p.id),
  );

  console.log("=== Layer 5 — Recovery engine ===");
  const batch = await analyzeAllRecoverableTransactions(prisma);
  console.log(batch);
  if (batch.analyzed < 100) throw new Error("Engine analyzed too few recoverable transactions");
  if (batch.expectedRecoveryPaise <= 0) throw new Error("Expected recovery was not calculated");

  const top = await prisma.recoveryOpportunity.findMany({
    where: { status: { in: ["OPEN", "IN_PROGRESS"] } },
    orderBy: { estimatedRecoveryPaise: "desc" },
    take: 5,
    include: { transaction: { select: { failureReason: true, amountPaise: true, customerId: true } } },
  });
  if (top.length < 2) throw new Error("Expected persisted opportunities");
  if (top[0]!.estimatedRecoveryPaise < top[1]!.estimatedRecoveryPaise) {
    throw new Error("Opportunities are not sorted by expected recovery");
  }

  const good = analyzeSignals(fixture({ successfulPayments: 8, failedPayments: 1, failureReason: "BANK_DECLINE", retryCount: 0 }));
  const bad = analyzeSignals(
    fixture({
      successfulPayments: 1,
      failedPayments: 7,
      failureReason: "CARD_EXPIRED",
      retryCount: 4,
      sameMethodFailureStreak: 4,
    }),
  );
  console.log("high-quality", {
    score: good.recoveryScore,
    p: good.heuristicRecoveryProbability,
    action: good.recommendedAction,
    expected: good.estimatedRecoverableAmountPaise,
  });
  console.log("repeated-fail", {
    score: bad.recoveryScore,
    p: bad.heuristicRecoveryProbability,
    action: bad.recommendedAction,
  });
  if (good.recoveryScore <= bad.recoveryScore) {
    throw new Error("High-quality history should outscore repeated card-expired failures");
  }
  if (good.recommendedAction === "NO_ACTION") {
    throw new Error("Strong bank-decline case should not be NO_ACTION");
  }
  if (bad.recommendedAction !== "ALTERNATE_PAYMENT_METHOD" && bad.recommendedAction !== "NO_ACTION") {
    throw new Error(`Repeated same-method failures should switch rails or stand down, got ${bad.recommendedAction}`);
  }
  if (!good.reasoning.includes("successfully completed")) {
    throw new Error("Reasoning is not explainable");
  }

  console.log("top opportunities:");
  for (const row of top) {
    console.log(
      `  ${row.transactionId} ${formatINR(row.estimatedRecoveryPaise)} p=${row.recoveryProbability.toFixed(2)} ${row.recommendedAction} ${row.transaction.failureReason}`,
    );
  }

  console.log("Verification passed.");
}

function fixture(partial: Partial<RecoverySignals>): RecoverySignals {
  return {
    amountPaise: 49_900,
    failureReason: "BANK_DECLINE",
    paymentMethod: "UPI",
    successfulPayments: 8,
    failedPayments: 1,
    lifetimeValuePaise: 4_00_000,
    retryCount: 0,
    hoursSinceFailure: 3,
    customerAverageTicketPaise: 49_900,
    sameMethodFailureStreak: 1,
    hasActiveSubscription: false,
    subscriptionPastDue: false,
    historicalRecoveryRate: 0.62,
    abandonedCheckout: false,
    ...partial,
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
