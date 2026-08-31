import type { PrismaClient } from "@prisma/client";

import type { RecoveryAction } from "@/lib/types";
import { computeCustomerProfile, computeRevenueTwin, resolveMerchantId } from "./build";
import type { LeakageSource, OpportunitySummary, RevenueTwin, TwinQueryOptions } from "./types";

export async function getRevenueAtRisk(db: PrismaClient, options: TwinQueryOptions = {}): Promise<number> {
  const twin = await computeRevenueTwin(db, options.merchantId);
  return twin.leakage.stillAtRiskPaise;
}

export async function getRecoverableRevenue(db: PrismaClient, options: TwinQueryOptions = {}): Promise<number> {
  const twin = await computeRevenueTwin(db, options.merchantId);
  return twin.leakage.recoverableRevenuePaise;
}

export async function getTopLeakageSources(
  db: PrismaClient,
  options: TwinQueryOptions = {},
): Promise<LeakageSource[]> {
  const twin = await computeRevenueTwin(db, options.merchantId);
  return twin.failureDistributions.slice(0, options.limit ?? 5).map((row) => ({
    reason: row.reason,
    amountPaise: row.amountPaise,
    count: row.count,
  }));
}

export async function getHighestValueRecoveryOpportunities(
  db: PrismaClient,
  options: TwinQueryOptions = {},
): Promise<OpportunitySummary[]> {
  const merchantId = await resolveMerchantId(db, options.merchantId);
  const limit = options.limit ?? 20;
  const rows = await db.recoveryOpportunity.findMany({
    where: { merchantId, status: { in: ["OPEN", "IN_PROGRESS"] } },
    include: { transaction: { select: { customerId: true, amountPaise: true, failureReason: true } } },
    orderBy: { estimatedRecoveryPaise: "desc" },
    take: limit,
  });
  return rows.map((o) => ({
    transactionId: o.transactionId,
    customerId: o.transaction.customerId,
    amountPaise: o.transaction.amountPaise,
    estimatedRecoveryPaise: o.estimatedRecoveryPaise,
    recoveryScore: o.recoveryScore,
    recoveryProbability: o.recoveryProbability,
    recommendedAction: o.recommendedAction,
    failureReason: o.transaction.failureReason,
  }));
}

export async function getBestRecoveryActions(
  db: PrismaClient,
  options: TwinQueryOptions = {},
): Promise<{ action: RecoveryAction; opportunities: number; expectedRecoveryPaise: number }[]> {
  const merchantId = await resolveMerchantId(db, options.merchantId);
  const rows = await db.recoveryOpportunity.findMany({
    where: { merchantId, status: { in: ["OPEN", "IN_PROGRESS"] } },
    select: { recommendedAction: true, estimatedRecoveryPaise: true },
  });
  const map = new Map<RecoveryAction, { opportunities: number; expectedRecoveryPaise: number }>();
  for (const row of rows) {
    const cur = map.get(row.recommendedAction) ?? { opportunities: 0, expectedRecoveryPaise: 0 };
    cur.opportunities += 1;
    cur.expectedRecoveryPaise += row.estimatedRecoveryPaise;
    map.set(row.recommendedAction, cur);
  }
  return [...map.entries()]
    .map(([action, stats]) => ({ action, ...stats }))
    .sort((a, b) => b.expectedRecoveryPaise - a.expectedRecoveryPaise);
}

export async function getCustomerRiskProfile(db: PrismaClient, customerId: string) {
  return computeCustomerProfile(db, customerId);
}

export async function summarizeTwin(twin: RevenueTwin) {
  return {
    merchant: twin.merchant.name,
    attemptedPaise: twin.leakage.totalAttemptedPaise,
    atRiskPaise: twin.leakage.stillAtRiskPaise,
    recoverablePaise: twin.leakage.recoverableRevenuePaise,
    recoveredPaise: twin.leakage.recoveredRevenuePaise,
    patterns: twin.patterns.map((p) => p.id),
  };
}
