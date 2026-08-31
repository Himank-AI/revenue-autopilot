import type { FailureReason, PrismaClient, RecoveryOpportunityStatus, RiskLevel } from "@prisma/client";

import { hoursBetween } from "@/lib/utils/ist";
import { resolveMerchantId } from "@/lib/revenue-twin/build";
import { recommendRecoveryAction } from "./actions";
import { generateRecoveryReasoning } from "./reasoning";
import {
  calculateRecoveryProbability,
  calculateRecoveryScore,
  estimateRecoverableRevenue,
} from "./score";
import type { PersistedAnalysis, RecoveryAnalysis, RecoverySignals } from "./types";

const OPEN_STATUSES = ["FAILED", "ABANDONED", "PENDING"] as const;

export function analyzeSignals(signals: RecoverySignals): RecoveryAnalysis {
  if (!signals.failureReason && !signals.abandonedCheckout) {
    return {
      recoveryScore: 0,
      heuristicRecoveryProbability: 0,
      estimatedRecoverableAmountPaise: 0,
      recommendedAction: "NO_ACTION",
      riskLevel: "LOW",
      reasoning: "Payment captured — no recovery needed.",
      factors: [],
    };
  }

  const { score, factors } = calculateRecoveryScore(signals);
  const probability = calculateRecoveryProbability(score);
  const estimatedRecoverableAmountPaise = estimateRecoverableRevenue(signals.amountPaise, probability);
  const recommendedAction = recommendRecoveryAction(probability, signals);
  const riskLevel: RiskLevel = score >= 70 ? "LOW" : score >= 40 ? "MEDIUM" : "HIGH";
  const reasoning = generateRecoveryReasoning({
    probability,
    action: recommendedAction,
    signals,
    factors,
  });

  return {
    recoveryScore: score,
    heuristicRecoveryProbability: probability,
    estimatedRecoverableAmountPaise,
    recommendedAction,
    riskLevel,
    reasoning,
    factors,
  };
}

export async function analyzeTransaction(db: PrismaClient, transactionId: string): Promise<RecoveryAnalysis> {
  const txn = await db.transaction.findFirstOrThrow({
    where: { OR: [{ id: transactionId }, { paymentId: transactionId }] },
    include: { customer: { include: { subscriptions: true } }, attempts: true },
  });
  const rates = await historicalRates(db, txn.merchantId);
  const signals = toSignals(txn, rates);
  return analyzeSignals(signals);
}

export async function analyzeTransactions(
  db: PrismaClient,
  transactionIds: string[],
): Promise<Map<string, RecoveryAnalysis>> {
  const out = new Map<string, RecoveryAnalysis>();
  for (const id of transactionIds) {
    out.set(id, await analyzeTransaction(db, id));
  }
  return out;
}

export async function analyzeAllRecoverableTransactions(
  db: PrismaClient,
  merchantId?: string,
): Promise<{ analyzed: number; upserted: number; expectedRecoveryPaise: number }> {
  const id = await resolveMerchantId(db, merchantId);
  const rates = await historicalRates(db, id);
  const rows = await db.transaction.findMany({
    where: { merchantId: id, status: { in: [...OPEN_STATUSES] } },
    include: { customer: { include: { subscriptions: true } }, attempts: true, opportunity: true },
  });

  let expectedRecoveryPaise = 0;
  const CHUNK = 25;

  for (let i = 0; i < rows.length; i += CHUNK) {
    const slice = rows.slice(i, i + CHUNK);
    const prepared = slice.map((txn) => {
      const analysis = analyzeSignals(toSignals(txn, rates));
      expectedRecoveryPaise += analysis.estimatedRecoverableAmountPaise;
      const status: RecoveryOpportunityStatus =
        analysis.recommendedAction === "NO_ACTION"
          ? "CLOSED"
          : txn.opportunity?.status === "RECOVERED"
            ? "RECOVERED"
            : "OPEN";
      return { txn, analysis, status };
    });

    await Promise.all(
      prepared.map(async ({ txn, analysis, status }) => {
        await db.transaction.update({
          where: { id: txn.id },
          data: {
            recoveryScore: analysis.recoveryScore,
            recoveryProbability: analysis.heuristicRecoveryProbability,
            estimatedRecoverableAmountPaise: analysis.estimatedRecoverableAmountPaise,
            recommendedAction: analysis.recommendedAction,
            riskLevel: analysis.riskLevel,
          },
        });

        await db.recoveryOpportunity.upsert({
          where: { transactionId: txn.id },
          create: {
            merchantId: id,
            transactionId: txn.id,
            recoveryScore: analysis.recoveryScore,
            recoveryProbability: analysis.heuristicRecoveryProbability,
            estimatedRecoveryPaise: analysis.estimatedRecoverableAmountPaise,
            priority: analysis.estimatedRecoverableAmountPaise,
            recommendedAction: analysis.recommendedAction,
            reasoning: analysis.reasoning,
            status,
          },
          update: {
            recoveryScore: analysis.recoveryScore,
            recoveryProbability: analysis.heuristicRecoveryProbability,
            estimatedRecoveryPaise: analysis.estimatedRecoverableAmountPaise,
            priority: analysis.estimatedRecoverableAmountPaise,
            recommendedAction: analysis.recommendedAction,
            reasoning: analysis.reasoning,
            status: txn.opportunity?.status === "RECOVERED" ? "RECOVERED" : status,
          },
        });
      }),
    );
  }

  return { analyzed: rows.length, upserted: rows.length, expectedRecoveryPaise };
}

export async function persistAnalysis(
  db: PrismaClient,
  transactionId: string,
): Promise<PersistedAnalysis> {
  const analysis = await analyzeTransaction(db, transactionId);
  const txn = await db.transaction.findFirstOrThrow({
    where: { OR: [{ id: transactionId }, { paymentId: transactionId }] },
  });
  await db.transaction.update({
    where: { id: txn.id },
    data: {
      recoveryScore: analysis.recoveryScore,
      recoveryProbability: analysis.heuristicRecoveryProbability,
      estimatedRecoverableAmountPaise: analysis.estimatedRecoverableAmountPaise,
      recommendedAction: analysis.recommendedAction,
      riskLevel: analysis.riskLevel,
    },
  });
  const opportunity = await db.recoveryOpportunity.upsert({
    where: { transactionId: txn.id },
    create: {
      merchantId: txn.merchantId,
      transactionId: txn.id,
      recoveryScore: analysis.recoveryScore,
      recoveryProbability: analysis.heuristicRecoveryProbability,
      estimatedRecoveryPaise: analysis.estimatedRecoverableAmountPaise,
      priority: analysis.estimatedRecoverableAmountPaise,
      recommendedAction: analysis.recommendedAction,
      reasoning: analysis.reasoning,
      status: analysis.recommendedAction === "NO_ACTION" ? "CLOSED" : "OPEN",
    },
    update: {
      recoveryScore: analysis.recoveryScore,
      recoveryProbability: analysis.heuristicRecoveryProbability,
      estimatedRecoveryPaise: analysis.estimatedRecoverableAmountPaise,
      priority: analysis.estimatedRecoverableAmountPaise,
      recommendedAction: analysis.recommendedAction,
      reasoning: analysis.reasoning,
    },
  });
  return { ...analysis, transactionId: txn.id, opportunityId: opportunity.id };
}

function toSignals(
  txn: {
    amountPaise: number;
    failureReason: FailureReason | null;
    paymentMethod: RecoverySignals["paymentMethod"];
    createdAt: Date;
    status: string;
    customer: {
      successfulPayments: number;
      failedPayments: number;
      lifetimeValuePaise: number;
      preferredPaymentMethod: RecoverySignals["paymentMethod"];
      subscriptions: { status: string }[];
    };
    attempts: { paymentMethod: RecoverySignals["paymentMethod"]; status: string }[];
  },
  rates: Map<string, number>,
): RecoverySignals {
  const paid = txn.customer.successfulPayments;
  const failed = txn.customer.failedPayments;
  const avgTicket =
    paid + failed === 0 ? txn.amountPaise : Math.round(txn.customer.lifetimeValuePaise / Math.max(1, paid));
  const sameMethodFailureStreak = txn.attempts.filter(
    (a) => a.paymentMethod === txn.customer.preferredPaymentMethod && a.status !== "SUCCESS",
  ).length;
  const historicalRecoveryRate = txn.failureReason ? (rates.get(txn.failureReason) ?? 0.35) : 0.35;

  return {
    amountPaise: txn.amountPaise,
    failureReason: txn.failureReason,
    paymentMethod: txn.paymentMethod,
    successfulPayments: paid,
    failedPayments: failed,
    lifetimeValuePaise: txn.customer.lifetimeValuePaise,
    retryCount: Math.max(0, txn.attempts.length - 1),
    hoursSinceFailure: hoursBetween(txn.createdAt, new Date()),
    customerAverageTicketPaise: avgTicket,
    sameMethodFailureStreak,
    hasActiveSubscription: txn.customer.subscriptions.some((s) => s.status === "ACTIVE" || s.status === "PAST_DUE"),
    subscriptionPastDue: txn.customer.subscriptions.some((s) => s.status === "PAST_DUE"),
    historicalRecoveryRate,
    abandonedCheckout: txn.status === "ABANDONED" || txn.failureReason === "CHECKOUT_ABANDONED",
  };
}

async function historicalRates(db: PrismaClient, merchantId: string): Promise<Map<string, number>> {
  const rows = await db.recoveryResult.findMany({
    where: { action: { transaction: { merchantId } } },
    include: { action: { include: { transaction: { select: { failureReason: true } } } } },
  });
  const stats = new Map<string, { ok: number; n: number }>();
  for (const row of rows) {
    const reason = row.action.transaction.failureReason;
    if (!reason) continue;
    const cur = stats.get(reason) ?? { ok: 0, n: 0 };
    cur.n += 1;
    if (row.success) cur.ok += 1;
    stats.set(reason, cur);
  }
  const rates = new Map<string, number>();
  for (const [reason, cur] of stats) {
    rates.set(reason, cur.n ? cur.ok / cur.n : 0.35);
  }
  return rates;
}
