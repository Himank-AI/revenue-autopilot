import type { Prisma, PrismaClient, RecoveryOpportunityStatus, RiskLevel } from "@prisma/client";

import { persistAnalysis, analyzeTransaction } from "@/lib/ai/recovery-engine/analyze";
import { loadMerchantPolicy, evaluateActionPolicy } from "@/lib/agent/policy-engine";
import { computeRevenueTwin, resolveMerchantId } from "@/lib/revenue-twin/build";
import type { RevenueTwin } from "@/lib/revenue-twin/types";
import {
  compareStrategies,
  simulateStrategy,
} from "@/lib/simulation/engine";
import type { SimulationStrategy } from "@/lib/types";
import { DEFAULT_MERCHANT_POLICY, FAILURE_REASONS, type AutopilotRunMode, type RecoveryAction } from "@/lib/types";
import { serializeAction, serializeEvent, serializeTransaction } from "@/lib/payment-provider/serialize";
import { formatPercent } from "@/lib/utils/money";

export type DashboardWindow = "24h" | "7d" | "30d" | "90d";

export function windowStart(window: DashboardWindow, now = new Date()): Date {
  const ms =
    window === "24h"
      ? 24 * 3600_000
      : window === "7d"
        ? 7 * 24 * 3600_000
        : window === "30d"
          ? 30 * 24 * 3600_000
          : 90 * 24 * 3600_000;
  return new Date(now.getTime() - ms);
}

function bucketKey(date: Date, window: DashboardWindow): string {
  if (window === "24h") {
    const h = date.toISOString().slice(0, 13);
    return `${h}:00`;
  }
  return date.toISOString().slice(0, 10);
}

export async function loadDashboard(db: PrismaClient, window: DashboardWindow = "7d") {
  const twin = await computeRevenueTwin(db);
  const from = windowStart(window);
  const [failed, recovered, expectedRows, actions] = await Promise.all([
    db.transaction.findMany({
      where: { createdAt: { gte: from }, status: { in: ["FAILED", "ABANDONED", "PENDING"] } },
      select: { createdAt: true, amountPaise: true, estimatedRecoverableAmountPaise: true },
    }),
    db.recoveryResult.findMany({
      where: { timestamp: { gte: from }, success: true },
      select: { timestamp: true, recoveredAmountPaise: true },
    }),
    db.recoveryOpportunity.findMany({
      where: { createdAt: { gte: from } },
      select: { createdAt: true, estimatedRecoveryPaise: true },
    }),
    db.aIAction.count(),
  ]);

  const keys = new Map<string, { atRisk: number; expected: number; recovered: number }>();
  const bump = (key: string, field: "atRisk" | "expected" | "recovered", value: number) => {
    const cur = keys.get(key) ?? { atRisk: 0, expected: 0, recovered: 0 };
    cur[field] += value;
    keys.set(key, cur);
  };
  for (const row of failed) bump(bucketKey(row.createdAt, window), "atRisk", row.amountPaise);
  for (const row of expectedRows) bump(bucketKey(row.createdAt, window), "expected", row.estimatedRecoveryPaise);
  for (const row of recovered) bump(bucketKey(row.timestamp, window), "recovered", row.recoveredAmountPaise);

  const series = [...keys.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([t, v]) => ({ t, ...v }));

  return {
    twin,
    window,
    series,
    hero: {
      revenueAtRiskPaise: twin.leakage.stillAtRiskPaise,
      recoverablePaise: twin.leakage.recoverableRevenuePaise,
      recoveredPaise: twin.leakage.recoveredRevenuePaise,
      recoveryRate: twin.leakage.recoveryRate,
      aiActions: actions,
    },
    insight: buildInsight(twin),
    flow: {
      checkoutPaise: twin.checkoutAbandonment.amountPaise,
      paymentFailedPaise: twin.leakage.failedRevenuePaise,
      subscriptionPaise: twin.leakage.subscriptionFailurePaise,
      recoveryPaise: twin.leakage.recoverableRevenuePaise,
      recoveredPaise: twin.leakage.recoveredRevenuePaise,
      successfulPaise: twin.leakage.successfulRevenuePaise,
    },
    beforeAfter: {
      withoutAiAtRiskPaise: twin.leakage.stillAtRiskPaise,
      withoutAiRecoveredPaise: 0,
      withAiRecoveredPaise: twin.leakage.recoveredRevenuePaise,
      withAiRecoveryRate: twin.leakage.recoveryRate,
    },
  };
}

export function buildInsight(twin: RevenueTwin) {
  const pattern = twin.patterns[0];
  const recent = twin.time.recent7d;
  const previous = twin.time.previous7d;
  const delta =
    previous.failures === 0 ? 0 : (recent.failures - previous.failures) / Math.max(1, previous.failures);
  const highValue = twin.topOpportunities.filter((row) => row.amountPaise >= 50_000).length;
  const headline = pattern
    ? pattern.title
    : delta > 0.05
      ? `Failures ${formatPercent(delta)} vs last week`
      : "Recovery queue is stable";
  const detail = pattern
    ? `${pattern.detail} ${highValue} high-value open opportunities are queued.`
    : `${highValue} high-value transactions look recoverable.`;
  return { headline, detail, patternId: pattern?.id ?? null, delta };
}

export async function loadRecoveryQueue(
  db: PrismaClient,
  query: {
    q?: string;
    status?: string;
    risk?: string;
    sort?: "expected" | "score" | "amount" | "probability";
    limit?: number;
    offset?: number;
  },
) {
  const merchantId = await resolveMerchantId(db);
  const limit = Math.min(100, Math.max(1, query.limit ?? 40));
  const offset = Math.max(0, query.offset ?? 0);
  const where: Prisma.RecoveryOpportunityWhereInput = {
    merchantId,
    ...(query.status
      ? { status: query.status as RecoveryOpportunityStatus }
      : { status: { in: ["OPEN", "IN_PROGRESS"] } }),
    ...(query.q
      ? {
          OR: [
            { transactionId: { contains: query.q, mode: "insensitive" } },
            { reasoning: { contains: query.q, mode: "insensitive" } },
            { transaction: { customer: { name: { contains: query.q, mode: "insensitive" } } } },
            ...(failureMatches(query.q).length
              ? [{ transaction: { failureReason: { in: failureMatches(query.q) } } }]
              : []),
          ],
        }
      : {}),
    ...(query.risk ? { transaction: { riskLevel: query.risk as RiskLevel } } : {}),
  };
  const orderBy =
    query.sort === "score"
      ? { recoveryScore: "desc" as const }
      : query.sort === "amount"
        ? { transaction: { amountPaise: "desc" as const } }
        : query.sort === "probability"
          ? { recoveryProbability: "desc" as const }
          : { estimatedRecoveryPaise: "desc" as const };

  const [total, rows] = await Promise.all([
    db.recoveryOpportunity.count({ where }),
    db.recoveryOpportunity.findMany({
      where,
      orderBy,
      take: limit,
      skip: offset,
      include: {
        transaction: { include: { customer: true } },
      },
    }),
  ]);

  return {
    total,
    limit,
    offset,
    items: rows.map((row) => ({
      id: row.id,
      transactionId: row.transactionId,
      customer: row.transaction.customer.name,
      customerId: row.transaction.customerId,
      amountPaise: row.transaction.amountPaise,
      failure: row.transaction.failureReason,
      recoveryScore: row.recoveryScore,
      probability: row.recoveryProbability,
      expectedRecoveryPaise: row.estimatedRecoveryPaise,
      recommendedAction: row.recommendedAction,
      risk: row.transaction.riskLevel,
      status: row.status,
    })),
  };
}

export async function loadTransactionDetail(db: PrismaClient, id: string) {
  const txn = await db.transaction.findFirst({
    where: { OR: [{ id }, { paymentId: id }] },
    include: {
      customer: true,
      attempts: { orderBy: { attemptNumber: "asc" } },
      opportunity: true,
      actions: { orderBy: { executedAt: "desc" }, include: { recoveryResult: true } },
      events: { orderBy: { timestamp: "desc" }, take: 20 },
    },
  });
  if (!txn) return null;
  const analysis = await analyzeTransaction(db, txn.id);
  const policy = await loadMerchantPolicy(db, txn.merchantId);
  const reminders = await db.aIAction.count({
    where: { actionType: "PAYMENT_REMINDER", transaction: { customerId: txn.customerId } },
  });
  const action = (txn.recommendedAction ?? "NO_ACTION") as RecoveryAction;
  const decision = evaluateActionPolicy({
    policy,
    action,
    amountPaise: txn.amountPaise,
    retryCount: Math.max(0, txn.attempts.length - 1),
    recoveryProbability: txn.recoveryProbability,
    remindersSent: reminders,
    riskLevel: txn.riskLevel,
  });
  const cardFails = txn.attempts.filter((a) => a.paymentMethod === "CARD" && a.status !== "SUCCESS").length;
  const upiOk =
    txn.attempts.some((a) => a.paymentMethod === "UPI" && a.status === "SUCCESS") ||
    txn.customer.preferredPaymentMethod === "UPI";
  const nextBestAction = cardFails >= 2 && upiOk ? "PAYMENT_LINK" : analysis.recommendedAction;
  const nextBestReason =
    cardFails >= 2 && upiOk
      ? `Customer's previous ${cardFails} card attempts failed, while UPI previously succeeded or is preferred — send a UPI payment link.`
      : analysis.reasoning;
  return {
    transaction: serializeTransaction(txn),
    analysis: { ...analysis, nextBestAction, nextBestReason },
    policy: decision,
    actions: txn.actions.map((row) => ({
      ...serializeAction(row),
      recoveryResult: row.recoveryResult,
    })),
    events: txn.events.map(serializeEvent),
  };
}

export async function loadAgentDesk(db: PrismaClient) {
  const merchantId = await resolveMerchantId(db);
  const [analyzed, opportunities, actions, recovered, lastEvents, merchant, rule] = await Promise.all([
    db.transaction.count({ where: { merchantId, recoveryScore: { gt: 0 } } }),
    db.recoveryOpportunity.count({ where: { merchantId, status: { in: ["OPEN", "IN_PROGRESS"] } } }),
    db.aIAction.count(),
    db.recoveryResult.aggregate({ _sum: { recoveredAmountPaise: true } }),
    db.agentEvent.findMany({ where: { merchantId }, orderBy: { timestamp: "desc" }, take: 12 }),
    db.merchant.findUniqueOrThrow({ where: { id: merchantId } }),
    db.recoveryRule.findFirst({ where: { merchantId } }),
  ]);
  const policy = await loadMerchantPolicy(db, merchantId);
  return {
    merchant: { id: merchantId, name: merchant.name, autopilotStatus: merchant.autopilotStatus },
    policy,
    rule,
    stats: {
      analyzed,
      opportunities,
      actions,
      recoveredPaise: recovered._sum.recoveredAmountPaise ?? 0,
    },
    current: lastEvents[0]
      ? { task: lastEvents[0].type, reasoning: lastEvents[0].message, at: lastEvents[0].timestamp.toISOString() }
      : { task: "STANDING_BY", reasoning: "No agent tick yet.", at: null },
    activity: lastEvents.map(serializeEvent),
  };
}

export async function loadActivity(db: PrismaClient, limit = 50) {
  const merchantId = await resolveMerchantId(db);
  const rows = await db.agentEvent.findMany({
    where: { merchantId },
    orderBy: { timestamp: "desc" },
    take: Math.min(200, Math.max(1, limit)),
  });
  return { items: rows.map(serializeEvent) };
}

export async function loadSettings(db: PrismaClient) {
  const merchantId = await resolveMerchantId(db);
  const [merchant, rule] = await Promise.all([
    db.merchant.findUniqueOrThrow({ where: { id: merchantId } }),
    db.recoveryRule.findFirst({ where: { merchantId } }),
  ]);
  const policy = await loadMerchantPolicy(db, merchantId);
  return { merchant, rule, policy, defaults: DEFAULT_MERCHANT_POLICY };
}

export async function saveSettings(
  db: PrismaClient,
  patch: {
    autopilotStatus?: "OFF" | "ANALYSIS" | "APPROVAL" | "FULL";
    minimumRecoveryProbability?: number;
    maximumRetryAttempts?: number;
    requireApprovalAboveAmount?: number;
    maximumCustomerReminders?: number;
    maximumTransactionAmount?: number;
    allowedActions?: RecoveryAction[];
  },
) {
  const merchantId = await resolveMerchantId(db);
  if (patch.autopilotStatus) {
    await db.merchant.update({ where: { id: merchantId }, data: { autopilotStatus: patch.autopilotStatus } });
  }
  const existing = await db.recoveryRule.findFirst({ where: { merchantId } });
  const data = {
    minimumRecoveryProbability: patch.minimumRecoveryProbability,
    maximumRetryAttempts: patch.maximumRetryAttempts,
    requireApprovalAboveAmount: patch.requireApprovalAboveAmount,
    maximumCustomerReminders: patch.maximumCustomerReminders,
    maximumTransactionAmount: patch.maximumTransactionAmount,
    allowedActions: patch.allowedActions,
  };
  if (existing) {
    await db.recoveryRule.update({
      where: { id: existing.id },
      data: Object.fromEntries(Object.entries(data).filter(([, v]) => v !== undefined)),
    });
  }
  return loadSettings(db);
}

export async function runSimulator(
  db: PrismaClient,
  input: {
    strategy?: SimulationStrategy;
    compare?: boolean;
    minProbability?: number;
    highValueOnly?: boolean;
  },
) {
  if (input.compare) {
    return compareStrategies(db, {
      minProbability: input.minProbability,
      highValueOnly: input.highValueOnly,
      strategies: [
        "SMART_RETRY",
        "PAYMENT_LINK",
        "PAYMENT_REMINDER",
        "ALTERNATE_PAYMENT_METHOD",
        "COMBINED_RECOVERY",
        "NO_ACTION",
      ],
    });
  }
  return simulateStrategy(db, {
    strategy: input.strategy ?? "SMART_RETRY",
    minProbability: input.minProbability,
    highValueOnly: input.highValueOnly,
  });
}

export async function ensureScored(db: PrismaClient, transactionId: string) {
  return persistAnalysis(db, transactionId);
}

function failureMatches(q: string) {
  const needle = q.trim().toUpperCase().replaceAll(" ", "_");
  if (!needle) return [] as typeof FAILURE_REASONS[number][];
  return FAILURE_REASONS.filter((reason) => reason.includes(needle) || needle.includes(reason));
}

export type { AutopilotRunMode };
