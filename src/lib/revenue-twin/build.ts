import type { PrismaClient } from "@prisma/client";

import type { CustomerSegment, FailureReason, PaymentMethod, RecoveryAction } from "@/lib/types";
import { PAYMENT_METHODS } from "@/lib/types";
import { calculateRecoveryRate } from "@/lib/utils/money";
import { hoursBetween, istDateKey, istHour, istWeekday } from "@/lib/utils/ist";
import type {
  CustomerProfile,
  DetectedPattern,
  FailureDistributionRow,
  LeakageSource,
  OpportunitySummary,
  PaymentMethodPerformance,
  RevenueLeakage,
  RevenueTwin,
  SegmentSnapshot,
} from "./types";

const TEMPORARY_FAILURES = new Set<FailureReason>([
  "NETWORK_FAILURE",
  "GATEWAY_TIMEOUT",
  "BANK_DECLINE",
  "UPI_FAILURE",
]);

export async function resolveMerchantId(db: PrismaClient, merchantId?: string): Promise<string> {
  if (merchantId) return merchantId;
  const row = await db.merchant.findFirst({ orderBy: { createdAt: "asc" } });
  if (!row) {
    throw new Error("No merchant in the database. Seed the twin first.");
  }
  return row.id;
}

export async function computeRevenueTwin(db: PrismaClient, merchantId?: string): Promise<RevenueTwin> {
  const id = await resolveMerchantId(db, merchantId);
  const merchant = await db.merchant.findUniqueOrThrow({ where: { id } });

  const [transactions, customers, results, abandonedEvents, paymentStarted, opportunities] =
    await Promise.all([
      db.transaction.findMany({
        where: { merchantId: id },
        select: {
          id: true,
          customerId: true,
          amountPaise: true,
          status: true,
          paymentMethod: true,
          failureReason: true,
          createdAt: true,
          updatedAt: true,
          recoveryScore: true,
          recoveryProbability: true,
          estimatedRecoverableAmountPaise: true,
          recommendedAction: true,
        },
      }),
      db.customer.findMany({
        where: { merchantId: id },
        include: { subscriptions: { select: { status: true, failureCount: true, amountPaise: true } } },
      }),
      db.recoveryResult.findMany({
        where: { action: { transaction: { merchantId: id } } },
        include: { action: { select: { actionType: true, transactionId: true } } },
      }),
      db.checkoutEvent.findMany({
        where: { merchantId: id, eventType: "CHECKOUT_ABANDONED" },
        select: { sessionId: true, customerId: true, productValuePaise: true },
      }),
      db.checkoutEvent.findMany({
        where: { merchantId: id, eventType: "PAYMENT_STARTED" },
        select: { sessionId: true },
      }),
      db.recoveryOpportunity.findMany({
        where: { merchantId: id, status: { in: ["OPEN", "IN_PROGRESS"] } },
        include: { transaction: { select: { customerId: true, amountPaise: true, failureReason: true } } },
        orderBy: { estimatedRecoveryPaise: "desc" },
        take: 25,
      }),
    ]);

  const leakage = computeLeakage(transactions, results, opportunities);
  const paymentMethods = computeMethodPerformance(transactions, results);
  const failureDistributions = computeFailureDistribution(transactions);
  const startedSessions = new Set(paymentStarted.map((e) => e.sessionId));
  const afterPaymentSelection = abandonedEvents.filter((e) => startedSessions.has(e.sessionId));
  const segments = segmentCustomers(customers, transactions);
  const recovery = computeRecoveryPerformance(results);
  const time = computeTimeIntelligence(transactions);
  const patterns = detectPatterns({
    transactions,
    customers,
    abandonedAfterSelect: afterPaymentSelection.length,
    abandonedAmount: abandonedEvents.reduce((s, e) => s + e.productValuePaise, 0),
    paymentMethods,
    time,
  });

  const byStatus: RevenueTwin["transactionStatistics"]["byStatus"] = {};
  let amountSum = 0;
  const tickets: number[] = [];
  for (const txn of transactions) {
    const bucket = byStatus[txn.status] ?? { count: 0, amountPaise: 0 };
    bucket.count += 1;
    bucket.amountPaise += txn.amountPaise;
    byStatus[txn.status] = bucket;
    amountSum += txn.amountPaise;
    tickets.push(txn.amountPaise);
  }
  tickets.sort((a, b) => a - b);

  const subscriberCount = customers.filter((c) => c.subscriptions.length > 0).length;
  const pastDue = customers.filter((c) => c.subscriptions.some((s) => s.status === "PAST_DUE")).length;
  const repeatSubFails = customers.filter((c) => c.subscriptions.some((s) => s.failureCount >= 2)).length;

  return {
    merchant: {
      merchantId: merchant.id,
      name: merchant.name,
      businessType: merchant.businessType,
      currency: merchant.currency,
      customerCount: customers.length,
      subscriberCount,
    },
    builtAt: new Date().toISOString(),
    leakage,
    transactionStatistics: {
      count: transactions.length,
      byStatus,
      averageTicketPaise: transactions.length ? Math.round(amountSum / transactions.length) : 0,
      medianTicketPaise: tickets.length ? tickets[Math.floor(tickets.length / 2)]! : 0,
    },
    paymentMethods,
    failureDistributions,
    checkoutAbandonment: {
      sessions: abandonedEvents.length,
      afterPaymentSelection: afterPaymentSelection.length,
      amountPaise: sumBy(transactions, (t) => t.status === "ABANDONED", (t) => t.amountPaise),
    },
    subscriptionFailures: {
      pastDue,
      failureValuePaise: sumBy(
        transactions,
        (t) => t.failureReason === "SUBSCRIPTION_FAILURE",
        (t) => t.amountPaise,
      ),
      repeatFailureCustomers: repeatSubFails,
    },
    segments,
    recovery,
    patterns,
    time,
    topOpportunities: opportunities.map(
      (o): OpportunitySummary => ({
        transactionId: o.transactionId,
        customerId: o.transaction.customerId,
        amountPaise: o.transaction.amountPaise,
        estimatedRecoveryPaise: o.estimatedRecoveryPaise,
        recoveryScore: o.recoveryScore,
        recoveryProbability: o.recoveryProbability,
        recommendedAction: o.recommendedAction,
        failureReason: o.transaction.failureReason,
      }),
    ),
  };
}

export function computeLeakage(
  transactions: { status: string; amountPaise: number; failureReason: FailureReason | null; estimatedRecoverableAmountPaise: number }[],
  results: { success: boolean; recoveredAmountPaise: number }[],
  opportunities: { estimatedRecoveryPaise: number }[],
): RevenueLeakage {
  const totalAttemptedPaise = sumBy(transactions, () => true, (t) => t.amountPaise);
  const successfulRevenuePaise = sumBy(transactions, (t) => t.status === "SUCCESS", (t) => t.amountPaise);
  const failedRevenuePaise = sumBy(transactions, (t) => t.status === "FAILED", (t) => t.amountPaise);
  const abandonedCheckoutPaise = sumBy(transactions, (t) => t.status === "ABANDONED", (t) => t.amountPaise);
  const subscriptionFailurePaise = sumBy(
    transactions,
    (t) => t.failureReason === "SUBSCRIPTION_FAILURE",
    (t) => t.amountPaise,
  );
  const recoveredRevenuePaise = results.reduce((s, r) => s + (r.success ? r.recoveredAmountPaise : 0), 0);
  const stillAtRiskPaise = sumBy(
    transactions,
    (t) => t.status === "FAILED" || t.status === "ABANDONED" || t.status === "PENDING",
    (t) => t.amountPaise,
  );
  const recoverableRevenuePaise =
    opportunities.length > 0
      ? opportunities.reduce((s, o) => s + o.estimatedRecoveryPaise, 0)
      : sumBy(
          transactions,
          (t) => t.status === "FAILED" || t.status === "ABANDONED" || t.status === "PENDING",
          (t) => t.estimatedRecoverableAmountPaise,
        );

  return {
    totalAttemptedPaise,
    successfulRevenuePaise,
    failedRevenuePaise,
    abandonedCheckoutPaise,
    subscriptionFailurePaise,
    recoverableRevenuePaise,
    recoveredRevenuePaise,
    stillAtRiskPaise,
    captureRate: calculateRecoveryRate(successfulRevenuePaise, totalAttemptedPaise),
    recoveryRate: calculateRecoveryRate(recoveredRevenuePaise, failedRevenuePaise + abandonedCheckoutPaise + recoveredRevenuePaise),
  };
}

export function computeMethodPerformance(
  transactions: {
    paymentMethod: PaymentMethod;
    status: string;
    amountPaise: number;
    failureReason: FailureReason | null;
    id: string;
  }[],
  results: { success: boolean; recoveredAmountPaise: number; attemptedAmountPaise: number; action: { transactionId: string } }[],
): PaymentMethodPerformance[] {
  const recoveredByTxn = new Map<string, number>();
  for (const row of results) {
    if (!row.success) continue;
    recoveredByTxn.set(row.action.transactionId, (recoveredByTxn.get(row.action.transactionId) ?? 0) + row.recoveredAmountPaise);
  }

  return PAYMENT_METHODS.map((method) => {
    const rows = transactions.filter((t) => t.paymentMethod === method);
    const successes = rows.filter((t) => t.status === "SUCCESS").length;
    const failures = rows.filter((t) => t.status === "FAILED" || t.status === "ABANDONED").length;
    const attempts = rows.length;
    const recoveredPaise = rows.reduce((s, t) => s + (recoveredByTxn.get(t.id) ?? 0), 0);
    const failedAmount = rows
      .filter((t) => t.status === "FAILED" || t.status === "ABANDONED")
      .reduce((s, t) => s + t.amountPaise, 0);
    const failureDistribution: Partial<Record<FailureReason, number>> = {};
    for (const row of rows) {
      if (!row.failureReason) continue;
      failureDistribution[row.failureReason] = (failureDistribution[row.failureReason] ?? 0) + 1;
    }
    const ticketSum = rows.reduce((s, t) => s + t.amountPaise, 0);
    return {
      method,
      attempts,
      successes,
      failures,
      successRate: attempts ? successes / attempts : 0,
      failureRate: attempts ? failures / attempts : 0,
      averageTicketPaise: attempts ? Math.round(ticketSum / attempts) : 0,
      recoveredPaise,
      recoveryRate: calculateRecoveryRate(recoveredPaise, failedAmount + recoveredPaise),
      recoveredRevenuePaise: recoveredPaise,
      failureDistribution,
    };
  });
}

export function computeFailureDistribution(
  transactions: { failureReason: FailureReason | null; amountPaise: number; status: string }[],
): FailureDistributionRow[] {
  const failed = transactions.filter((t) => t.status === "FAILED" || t.status === "ABANDONED");
  const total = failed.reduce((s, t) => s + t.amountPaise, 0);
  const map = new Map<FailureReason, { count: number; amountPaise: number }>();
  for (const txn of failed) {
    if (!txn.failureReason) continue;
    const cur = map.get(txn.failureReason) ?? { count: 0, amountPaise: 0 };
    cur.count += 1;
    cur.amountPaise += txn.amountPaise;
    map.set(txn.failureReason, cur);
  }
  return [...map.entries()]
    .map(([reason, row]) => ({
      reason,
      count: row.count,
      amountPaise: row.amountPaise,
      shareOfFailedAmount: total ? row.amountPaise / total : 0,
    }))
    .sort((a, b) => b.amountPaise - a.amountPaise);
}

export function segmentCustomers(
  customers: {
    id: string;
    lifetimeValuePaise: number;
    successfulPayments: number;
    failedPayments: number;
    subscriptions: { status: string; failureCount: number }[];
  }[],
  transactions: { customerId: string; status: string; recoveryProbability: number; amountPaise: number }[],
): SegmentSnapshot[] {
  const atRiskByCustomer = new Map<string, number>();
  const abandoners = new Set<string>();
  const highProb = new Set<string>();
  for (const txn of transactions) {
    if (txn.status === "FAILED" || txn.status === "ABANDONED" || txn.status === "PENDING") {
      atRiskByCustomer.set(txn.customerId, (atRiskByCustomer.get(txn.customerId) ?? 0) + txn.amountPaise);
    }
    if (txn.status === "ABANDONED") abandoners.add(txn.customerId);
    if (
      (txn.status === "FAILED" || txn.status === "ABANDONED") &&
      txn.recoveryProbability >= 0.6
    ) {
      highProb.add(txn.customerId);
    }
  }

  const positiveLtv = customers.map((c) => c.lifetimeValuePaise).filter((v) => v > 0).sort((a, b) => a - b);
  const highValueFloor = positiveLtv.length
    ? Math.max(500_000, positiveLtv[Math.floor(positiveLtv.length * 0.75)] ?? 0)
    : 500_000;

  const buckets: Record<CustomerSegment, { ids: Set<string>; ltv: number; atRisk: number }> = {
    HIGH_VALUE: emptyBucket(),
    HIGH_RECOVERY_PROBABILITY: emptyBucket(),
    REPEATED_FAILURE: emptyBucket(),
    SUBSCRIPTION: emptyBucket(),
    CHECKOUT_ABANDONER: emptyBucket(),
    LOW_RECOVERY: emptyBucket(),
  };

  for (const customer of customers) {
    const total = customer.successfulPayments + customer.failedPayments;
    const successRatio = total ? customer.successfulPayments / total : 0;
    const atRisk = atRiskByCustomer.get(customer.id) ?? 0;
    const add = (segment: CustomerSegment) => {
      buckets[segment].ids.add(customer.id);
      buckets[segment].ltv += customer.lifetimeValuePaise;
      buckets[segment].atRisk += atRisk;
    };

    if (customer.lifetimeValuePaise >= highValueFloor) add("HIGH_VALUE");
    if (highProb.has(customer.id) && successRatio >= 0.55) add("HIGH_RECOVERY_PROBABILITY");
    if (customer.failedPayments >= 3 || (total >= 4 && successRatio <= 0.4)) add("REPEATED_FAILURE");
    if (customer.subscriptions.length > 0) add("SUBSCRIPTION");
    if (abandoners.has(customer.id)) add("CHECKOUT_ABANDONER");
    if (total >= 3 && successRatio < 0.35) add("LOW_RECOVERY");
  }

  return (Object.keys(buckets) as CustomerSegment[]).map((segment) => ({
    segment,
    customerCount: buckets[segment].ids.size,
    lifetimeValuePaise: buckets[segment].ltv,
    atRiskPaise: buckets[segment].atRisk,
  }));
}

export async function computeCustomerProfile(
  db: PrismaClient,
  customerId: string,
): Promise<CustomerProfile> {
  const customer = await db.customer.findUniqueOrThrow({
    where: { id: customerId },
    include: { subscriptions: true },
  });
  const transactions = await db.transaction.findMany({
    where: { merchantId: customer.merchantId },
    select: {
      customerId: true,
      status: true,
      recoveryProbability: true,
      amountPaise: true,
    },
  });
  const customers = await db.customer.findMany({
    where: { merchantId: customer.merchantId },
    include: { subscriptions: { select: { status: true, failureCount: true } } },
  });
  const sets = membershipSets(customers, transactions);
  const segments = (Object.keys(sets) as CustomerSegment[]).filter((segment) => sets[segment].has(customer.id));

  const own = transactions.filter((t) => t.customerId === customer.id);
  const total = customer.successfulPayments + customer.failedPayments;
  return {
    id: customer.id,
    name: customer.name,
    email: customer.email,
    phone: customer.phone,
    lifetimeValuePaise: customer.lifetimeValuePaise,
    transactionCount: customer.transactionCount,
    successfulPayments: customer.successfulPayments,
    failedPayments: customer.failedPayments,
    successRatio: total ? customer.successfulPayments / total : 0,
    preferredPaymentMethod: customer.preferredPaymentMethod,
    riskLevel: customer.riskLevel,
    segments,
    openAtRiskPaise: own
      .filter((t) => t.status === "FAILED" || t.status === "ABANDONED" || t.status === "PENDING")
      .reduce((s, t) => s + t.amountPaise, 0),
    subscriptionStatus: customer.subscriptions[0]?.status ?? null,
  };
}

function membershipSets(
  customers: {
    id: string;
    lifetimeValuePaise: number;
    successfulPayments: number;
    failedPayments: number;
    subscriptions: { status: string; failureCount: number }[];
  }[],
  transactions: { customerId: string; status: string; recoveryProbability: number; amountPaise: number }[],
): Record<CustomerSegment, Set<string>> {
  const abandoners = new Set<string>();
  const highProb = new Set<string>();
  for (const txn of transactions) {
    if (txn.status === "ABANDONED") abandoners.add(txn.customerId);
    if ((txn.status === "FAILED" || txn.status === "ABANDONED") && txn.recoveryProbability >= 0.6) {
      highProb.add(txn.customerId);
    }
  }
  const positiveLtv = customers.map((c) => c.lifetimeValuePaise).filter((v) => v > 0).sort((a, b) => a - b);
  const highValueFloor = positiveLtv.length
    ? Math.max(500_000, positiveLtv[Math.floor(positiveLtv.length * 0.75)] ?? 0)
    : 500_000;
  const sets: Record<CustomerSegment, Set<string>> = {
    HIGH_VALUE: new Set(),
    HIGH_RECOVERY_PROBABILITY: new Set(),
    REPEATED_FAILURE: new Set(),
    SUBSCRIPTION: new Set(),
    CHECKOUT_ABANDONER: new Set(),
    LOW_RECOVERY: new Set(),
  };
  for (const customer of customers) {
    const total = customer.successfulPayments + customer.failedPayments;
    const successRatio = total ? customer.successfulPayments / total : 0;
    if (customer.lifetimeValuePaise >= highValueFloor) sets.HIGH_VALUE.add(customer.id);
    if (highProb.has(customer.id) && successRatio >= 0.55) sets.HIGH_RECOVERY_PROBABILITY.add(customer.id);
    if (customer.failedPayments >= 3 || (total >= 4 && successRatio <= 0.4)) sets.REPEATED_FAILURE.add(customer.id);
    if (customer.subscriptions.length > 0) sets.SUBSCRIPTION.add(customer.id);
    if (abandoners.has(customer.id)) sets.CHECKOUT_ABANDONER.add(customer.id);
    if (total >= 3 && successRatio < 0.35) sets.LOW_RECOVERY.add(customer.id);
  }
  return sets;
}

function computeRecoveryPerformance(
  results: { success: boolean; recoveredAmountPaise: number; attemptedAmountPaise: number; action: { actionType: RecoveryAction } }[],
): RevenueTwin["recovery"] {
  const byAction: RevenueTwin["recovery"]["byAction"] = {};
  let recoveredPaise = 0;
  let attemptedPaise = 0;
  let succeeded = 0;
  for (const row of results) {
    attemptedPaise += row.attemptedAmountPaise;
    if (row.success) {
      succeeded += 1;
      recoveredPaise += row.recoveredAmountPaise;
    }
    const cur = byAction[row.action.actionType] ?? { count: 0, recoveredPaise: 0 };
    cur.count += 1;
    if (row.success) cur.recoveredPaise += row.recoveredAmountPaise;
    byAction[row.action.actionType] = cur;
  }
  return {
    actionsAttempted: results.length,
    actionsSucceeded: succeeded,
    recoveredPaise,
    attemptedPaise,
    winRate: results.length ? succeeded / results.length : 0,
    byAction,
  };
}

function computeTimeIntelligence(
  transactions: { status: string; amountPaise: number; failureReason: FailureReason | null; createdAt: Date; updatedAt: Date }[],
): RevenueTwin["time"] {
  const failed = transactions.filter((t) => t.status === "FAILED" || t.status === "ABANDONED");
  const now = new Date();
  const day = 86_400_000;
  const byHourMap = new Map<number, { failures: number; amountPaise: number }>();
  const byWeekdayMap = new Map<string, { failures: number; amountPaise: number }>();
  const byDate = new Map<string, { failures: number; amountPaise: number }>();

  for (const txn of failed) {
    const hour = istHour(txn.createdAt);
    const weekday = istWeekday(txn.createdAt);
    const date = istDateKey(txn.createdAt);
    const h = byHourMap.get(hour) ?? { failures: 0, amountPaise: 0 };
    h.failures += 1;
    h.amountPaise += txn.amountPaise;
    byHourMap.set(hour, h);
    const w = byWeekdayMap.get(weekday) ?? { failures: 0, amountPaise: 0 };
    w.failures += 1;
    w.amountPaise += txn.amountPaise;
    byWeekdayMap.set(weekday, w);
    const d = byDate.get(date) ?? { failures: 0, amountPaise: 0 };
    d.failures += 1;
    d.amountPaise += txn.amountPaise;
    byDate.set(date, d);
  }

  const recent7d = failed.filter((t) => now.getTime() - t.createdAt.getTime() <= 7 * day);
  const previous7d = failed.filter((t) => {
    const age = now.getTime() - t.createdAt.getTime();
    return age > 7 * day && age <= 14 * day;
  });

  const counts = [...byDate.values()].map((v) => v.failures);
  const mean = counts.length ? counts.reduce((a, b) => a + b, 0) / counts.length : 0;

  const recoveredHours: number[] = [];
  for (const txn of transactions) {
    if (txn.status === "SUCCESS" && txn.updatedAt.getTime() - txn.createdAt.getTime() > 60_000) {
      recoveredHours.push(hoursBetween(txn.createdAt, txn.updatedAt));
    }
  }
  recoveredHours.sort((a, b) => a - b);

  const weekdayOrder = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

  return {
    byHour: Array.from({ length: 24 }, (_, hour) => ({
      hour,
      failures: byHourMap.get(hour)?.failures ?? 0,
      amountPaise: byHourMap.get(hour)?.amountPaise ?? 0,
    })),
    byWeekday: weekdayOrder.map((weekday) => ({
      weekday,
      failures: byWeekdayMap.get(weekday)?.failures ?? 0,
      amountPaise: byWeekdayMap.get(weekday)?.amountPaise ?? 0,
    })),
    recent7d: {
      label: "last_7d",
      failures: recent7d.length,
      amountPaise: recent7d.reduce((s, t) => s + t.amountPaise, 0),
    },
    previous7d: {
      label: "prior_7d",
      failures: previous7d.length,
      amountPaise: previous7d.reduce((s, t) => s + t.amountPaise, 0),
    },
    failureClusters: [...byDate.entries()]
      .map(([date, row]) => ({
        date,
        failures: row.failures,
        amountPaise: row.amountPaise,
        spike: mean > 0 && row.failures >= Math.max(8, mean * 2),
      }))
      .filter((row) => row.spike)
      .sort((a, b) => b.failures - a.failures),
    medianHoursToRecover: recoveredHours.length ? recoveredHours[Math.floor(recoveredHours.length / 2)]! : null,
  };
}

function detectPatterns(input: {
  transactions: {
    customerId: string;
    status: string;
    paymentMethod: PaymentMethod;
    failureReason: FailureReason | null;
    amountPaise: number;
    createdAt: Date;
  }[];
  customers: {
    id: string;
    name: string;
    lifetimeValuePaise: number;
    preferredPaymentMethod: PaymentMethod;
    failedPayments: number;
    successfulPayments: number;
    subscriptions: { failureCount: number; status: string }[];
  }[];
  abandonedAfterSelect: number;
  abandonedAmount: number;
  paymentMethods: PaymentMethodPerformance[];
  time: RevenueTwin["time"];
}): DetectedPattern[] {
  const patterns: DetectedPattern[] = [];
  const customersById = new Map(input.customers.map((c) => [c.id, c]));

  const cluster = input.time.failureClusters[0];
  if (cluster) {
    const bankish = input.transactions.filter(
      (t) =>
        istDateKey(t.createdAt) === cluster.date &&
        t.failureReason &&
        TEMPORARY_FAILURES.has(t.failureReason),
    );
    patterns.push({
      id: "bank-failure-cluster",
      title: "Bank / rail failures clustered in time",
      detail: `${cluster.failures} failures on ${cluster.date} (IST), including ${bankish.length} temporary bank/network declines.`,
      severity: "HIGH",
      amountPaise: cluster.amountPaise,
      evidence: { date: cluster.date, failures: cluster.failures, temporary: bankish.length },
    });
  }

  const weakest = [...input.paymentMethods].sort((a, b) => a.successRate - b.successRate)[0];
  const strongest = [...input.paymentMethods].sort((a, b) => b.successRate - a.successRate)[0];
  if (weakest && strongest && weakest.attempts > 20 && weakest.successRate + 0.08 < strongest.successRate) {
    patterns.push({
      id: "weak-payment-method",
      title: `${weakest.method} converts worse than ${strongest.method}`,
      detail: `${weakest.method} success rate ${(weakest.successRate * 100).toFixed(1)}% vs ${strongest.method} ${(strongest.successRate * 100).toFixed(1)}%.`,
      severity: "MEDIUM",
      amountPaise: input.transactions
        .filter((t) => t.paymentMethod === weakest.method && (t.status === "FAILED" || t.status === "ABANDONED"))
        .reduce((s, t) => s + t.amountPaise, 0),
      evidence: { weakest: weakest.method, weakestRate: weakest.successRate, strongest: strongest.method },
    });
  }

  let hvFailPaise = 0;
  let hvFailCustomers = 0;
  for (const customer of input.customers) {
    if (customer.lifetimeValuePaise < 500_000) continue;
    if (customer.failedPayments < 2) continue;
    hvFailCustomers += 1;
    hvFailPaise += input.transactions
      .filter((t) => t.customerId === customer.id && (t.status === "FAILED" || t.status === "ABANDONED"))
      .reduce((s, t) => s + t.amountPaise, 0);
  }
  if (hvFailCustomers > 0) {
    patterns.push({
      id: "high-value-repeat-fail",
      title: "High-value customers hitting repeated failures",
      detail: `${hvFailCustomers} high-LTV customers have 2+ failed payments still sitting in the twin.`,
      severity: "HIGH",
      amountPaise: hvFailPaise,
      evidence: { customers: hvFailCustomers },
    });
  }

  if (input.abandonedAfterSelect > 0) {
    patterns.push({
      id: "abandon-after-method",
      title: "Checkout abandoned after payment method selection",
      detail: `${input.abandonedAfterSelect} sessions reached PAYMENT_STARTED then dropped. The rupee left at the rail, not the catalogue.`,
      severity: "MEDIUM",
      amountPaise: input.abandonedAmount,
      evidence: { sessions: input.abandonedAfterSelect },
    });
  }

  const subRepeat = input.customers.filter((c) => c.subscriptions.some((s) => s.failureCount >= 2 || s.status === "PAST_DUE"));
  const subFailPaise = input.transactions
    .filter((t) => t.failureReason === "SUBSCRIPTION_FAILURE")
    .reduce((s, t) => s + t.amountPaise, 0);
  if (subRepeat.length > 0) {
    patterns.push({
      id: "subscription-repeat-fail",
      title: "Subscription billing failing repeatedly",
      detail: `${subRepeat.length} subscribers are PAST_DUE or have 2+ billing failures.`,
      severity: "HIGH",
      amountPaise: subFailPaise,
      evidence: { customers: subRepeat.length },
    });
  }

  let sameMethodRepeats = 0;
  let sameMethodPaise = 0;
  const failedByCustomer = new Map<string, { method: PaymentMethod; count: number; amount: number }>();
  for (const txn of input.transactions) {
    if (txn.status !== "FAILED" && txn.status !== "ABANDONED") continue;
    const customer = customersById.get(txn.customerId);
    if (!customer || txn.paymentMethod !== customer.preferredPaymentMethod) continue;
    const cur = failedByCustomer.get(txn.customerId) ?? { method: txn.paymentMethod, count: 0, amount: 0 };
    cur.count += 1;
    cur.amount += txn.amountPaise;
    failedByCustomer.set(txn.customerId, cur);
  }
  for (const row of failedByCustomer.values()) {
    if (row.count < 3) continue;
    sameMethodRepeats += 1;
    sameMethodPaise += row.amount;
  }
  if (sameMethodRepeats > 0) {
    patterns.push({
      id: "same-method-retry-loop",
      title: "Customers retrying a method that already fails for them",
      detail: `${sameMethodRepeats} customers have 3+ failures on their preferred rail. Alternate method is the twin's recommendation.`,
      severity: "MEDIUM",
      amountPaise: sameMethodPaise,
      evidence: { customers: sameMethodRepeats },
    });
  }

  return patterns;
}

export function topLeakageSources(
  twin: RevenueTwin,
  limit = 5,
): LeakageSource[] {
  const rows: LeakageSource[] = twin.failureDistributions.map((row) => ({
    reason: row.reason,
    amountPaise: row.amountPaise,
    count: row.count,
  }));
  return rows.sort((a, b) => b.amountPaise - a.amountPaise).slice(0, limit);
}

function emptyBucket() {
  return { ids: new Set<string>(), ltv: 0, atRisk: 0 };
}

function sumBy<T>(rows: T[], predicate: (row: T) => boolean, amount: (row: T) => number): number {
  let total = 0;
  for (const row of rows) {
    if (predicate(row)) total += amount(row);
  }
  return total;
}
