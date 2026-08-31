import { scoreRecovery } from "../../src/lib/domain/recovery-score";
import { createRng, type Rng } from "../../src/lib/domain/rng";
import type {
  AIActionStatus,
  AgentEventType,
  CheckoutEventType,
  FailureReason,
  PaymentMethod,
  RecoveryAction,
  RecoveryOpportunityStatus,
  RiskLevel,
  SubscriptionStatus,
  TransactionStatus,
} from "../../src/lib/types";
import {
  CATALOG_PAISE,
  CLUSTER_PLAN,
  EMAIL_DOMAINS,
  FIRST_NAMES,
  HIGH_VALUE_PAISE,
  LAST_NAMES,
  MERCHANT_ID,
  SUBSCRIPTION_PAISE,
  methodForCluster,
  typicalFailure,
  type CustomerCluster,
} from "./catalog";

export const DEMO_SEED = 20260831;
export const NOW = new Date("2026-08-31T12:00:00.000+05:30");
const BANK_BLIP_START = new Date("2026-08-24T00:00:00.000+05:30");
const BANK_BLIP_END = new Date("2026-08-26T23:59:59.000+05:30");

const METHODS: PaymentMethod[] = ["UPI", "CARD", "NETBANKING", "WALLET"];

export interface WorldRows {
  merchant: {
    id: string;
    name: string;
    businessType: string;
    currency: string;
    autopilotStatus: "APPROVAL";
    createdAt: Date;
    updatedAt: Date;
  };
  customers: CustomerRow[];
  transactions: TransactionRow[];
  attempts: AttemptRow[];
  checkoutEvents: CheckoutRow[];
  subscriptions: SubscriptionRow[];
  opportunities: OpportunityRow[];
  actions: ActionRow[];
  results: ResultRow[];
  events: EventRow[];
  rule: RuleRow;
}

interface CustomerRow {
  id: string;
  merchantId: string;
  name: string;
  email: string;
  phone: string;
  lifetimeValuePaise: number;
  transactionCount: number;
  successfulPayments: number;
  failedPayments: number;
  preferredPaymentMethod: PaymentMethod;
  riskLevel: RiskLevel;
  createdAt: Date;
  updatedAt: Date;
  cluster: CustomerCluster;
}

interface TransactionRow {
  id: string;
  merchantId: string;
  customerId: string;
  orderId: string;
  paymentId: string;
  amountPaise: number;
  currency: "INR";
  status: TransactionStatus;
  paymentMethod: PaymentMethod;
  failureReason: FailureReason | null;
  createdAt: Date;
  updatedAt: Date;
  recoveryScore: number;
  recoveryProbability: number;
  estimatedRecoverableAmountPaise: number;
  recommendedAction: RecoveryAction | null;
  riskLevel: RiskLevel;
}

interface AttemptRow {
  id: string;
  transactionId: string;
  attemptNumber: number;
  status: TransactionStatus;
  paymentMethod: PaymentMethod;
  failureReason: FailureReason | null;
  timestamp: Date;
}

interface CheckoutRow {
  id: string;
  merchantId: string;
  customerId: string;
  sessionId: string;
  eventType: CheckoutEventType;
  productValuePaise: number;
  paymentMethod: PaymentMethod | null;
  timestamp: Date;
}

interface SubscriptionRow {
  id: string;
  merchantId: string;
  customerId: string;
  amountPaise: number;
  status: SubscriptionStatus;
  nextBillingDate: Date;
  failureCount: number;
  lastPaymentStatus: TransactionStatus;
  createdAt: Date;
  updatedAt: Date;
}

interface OpportunityRow {
  id: string;
  merchantId: string;
  transactionId: string;
  recoveryScore: number;
  recoveryProbability: number;
  estimatedRecoveryPaise: number;
  priority: number;
  recommendedAction: RecoveryAction;
  reasoning: string;
  status: RecoveryOpportunityStatus;
  createdAt: Date;
  updatedAt: Date;
}

interface ActionRow {
  id: string;
  transactionId: string;
  actionType: RecoveryAction;
  confidence: number;
  reason: string;
  status: AIActionStatus;
  executedAt: Date | null;
  result: string | null;
  attemptedAmountPaise: number;
  recoveredAmountPaise: number;
}

interface ResultRow {
  id: string;
  actionId: string;
  success: boolean;
  attemptedAmountPaise: number;
  recoveredAmountPaise: number;
  failureReason: FailureReason | null;
  timestamp: Date;
}

interface EventRow {
  id: string;
  merchantId: string;
  type: AgentEventType;
  transactionId: string | null;
  actionId: string | null;
  message: string;
  metadata: Record<string, unknown>;
  timestamp: Date;
}

interface RuleRow {
  id: string;
  merchantId: string;
  minimumRecoveryProbability: number;
  maximumRetryAttempts: number;
  maximumTransactionAmount: number;
  requireApprovalAboveAmount: number;
  maximumCustomerReminders: number;
  allowedActions: RecoveryAction[];
}

export function generateWorld(seed = DEMO_SEED): WorldRows {
  const rng = createRng(seed);
  const merchantCreated = daysAgo(rng, 400, 500);

  const merchant = {
    id: MERCHANT_ID,
    name: "Meadowbox Wellness Pvt. Ltd.",
    businessType: "D2C_WELLNESS",
    currency: "INR",
    autopilotStatus: "APPROVAL" as const,
    createdAt: merchantCreated,
    updatedAt: NOW,
  };

  const customers = buildCustomers(rng, merchantCreated);
  const { transactions, attempts, checkoutEvents, actions, results, events, opportunities } =
    buildCommerce(rng, customers);

  const subscriptions = buildSubscriptions(rng, customers, transactions);
  finalizeCustomerAggregates(customers, transactions);

  const rule: RuleRow = {
    id: "rule_meadowbox_default",
    merchantId: MERCHANT_ID,
    minimumRecoveryProbability: 0.35,
    maximumRetryAttempts: 3,
    maximumTransactionAmount: 2_500_000,
    requireApprovalAboveAmount: 500_000,
    maximumCustomerReminders: 2,
    allowedActions: [
      "SMART_RETRY",
      "PAYMENT_LINK",
      "PAYMENT_REMINDER",
      "ALTERNATE_PAYMENT_METHOD",
      "ESCALATE",
      "NO_ACTION",
    ],
  };

  return {
    merchant,
    customers,
    transactions,
    attempts,
    checkoutEvents,
    subscriptions,
    opportunities,
    actions,
    results,
    events,
    rule,
  };
}

function buildCustomers(rng: Rng, merchantCreated: Date): CustomerRow[] {
  const rows: CustomerRow[] = [];
  let n = 1;
  for (const { cluster, count } of CLUSTER_PLAN) {
    for (let i = 0; i < count; i += 1) {
      const id = `cust_${String(n).padStart(4, "0")}`;
      const first = FIRST_NAMES[(n - 1) % FIRST_NAMES.length]!;
      const last = LAST_NAMES[Math.floor((n - 1) / FIRST_NAMES.length) % LAST_NAMES.length]!;
      const name = `${first} ${last}`;
      const preferred = methodForCluster(cluster, rng.pick(METHODS));
      rows.push({
        id,
        merchantId: MERCHANT_ID,
        name,
        email: `${first.toLowerCase()}.${last.toLowerCase()}.${String(n).padStart(4, "0")}@${rng.pick(EMAIL_DOMAINS)}`,
        phone: `+91 9${String(800000000 + n).slice(0, 9)}`,
        lifetimeValuePaise: 0,
        transactionCount: 0,
        successfulPayments: 0,
        failedPayments: 0,
        preferredPaymentMethod: preferred,
        riskLevel: cluster === "repeat_fail" || cluster === "abandoner" ? "HIGH" : cluster === "high_value" ? "LOW" : "MEDIUM",
        createdAt: jitter(merchantCreated, rng, 5, 380),
        updatedAt: NOW,
        cluster,
      });
      n += 1;
    }
  }
  return rows;
}

function buildCommerce(rng: Rng, customers: CustomerRow[]) {
  const transactions: TransactionRow[] = [];
  const attempts: AttemptRow[] = [];
  const checkoutEvents: CheckoutRow[] = [];
  const actions: ActionRow[] = [];
  const results: ResultRow[] = [];
  const events: EventRow[] = [];
  const opportunities: OpportunityRow[] = [];

  let txnSeq = 1;
  let attemptSeq = 1;
  let eventSeq = 1;
  let actionSeq = 1;
  let resultSeq = 1;
  let oppSeq = 1;
  let checkoutSeq = 1;

  const pushTxn = (row: Omit<TransactionRow, "id" | "orderId" | "paymentId"> & { recoveredHistorically?: boolean }) => {
    const id = `txn_${String(txnSeq).padStart(6, "0")}`;
    txnSeq += 1;
    const txn: TransactionRow = {
      ...row,
      id,
      orderId: `order_${id.slice(4)}`,
      paymentId: `pay_${id.slice(4)}`,
    };
    transactions.push(txn);
    return txn;
  };

  for (const customer of customers) {
    const count = txCountFor(customer.cluster, rng);
    for (let i = 0; i < count; i += 1) {
      const createdAt = timestampFor(customer.cluster, rng);
      const method =
        rng.chance(0.72) ? customer.preferredPaymentMethod : rng.pick(METHODS);
      const amountPaise =
        customer.cluster === "high_value" ? rng.pick(HIGH_VALUE_PAISE) : rng.pick(CATALOG_PAISE);

      const kind = outcomeKind(customer.cluster, rng);
      const sessionId = `sess_${customer.id}_${i + 1}`;

      if (kind === "success" || kind === "refunded") {
        const txn = pushTxn({
          merchantId: MERCHANT_ID,
          customerId: customer.id,
          amountPaise,
          currency: "INR",
          status: kind === "refunded" ? "REFUNDED" : "SUCCESS",
          paymentMethod: method,
          failureReason: null,
          createdAt,
          updatedAt: createdAt,
          recoveryScore: 0,
          recoveryProbability: 0,
          estimatedRecoverableAmountPaise: 0,
          recommendedAction: null,
          riskLevel: "LOW",
        });
        attempts.push({
          id: `att_${String(attemptSeq++).padStart(6, "0")}`,
          transactionId: txn.id,
          attemptNumber: 1,
          status: "SUCCESS",
          paymentMethod: method,
          failureReason: null,
          timestamp: createdAt,
        });
        pushCheckout(checkoutEvents, checkoutSeq, customer.id, sessionId, amountPaise, method, createdAt, "success");
        checkoutSeq += 3;
      } else if (kind === "recovered") {
        const failureReason = typicalFailure(customer.cluster, method);
        const failAt = createdAt;
        const recoverAt = new Date(failAt.getTime() + rng.int(2, 36) * 3600_000);
        const score = scoreRecovery({
          failureReason,
          paymentMethod: method,
          successfulPayments: 4,
          failedPayments: 1,
          lifetimeValuePaise: amountPaise * 6,
          amountPaise,
          attemptCount: 2,
        });
        const txn = pushTxn({
          merchantId: MERCHANT_ID,
          customerId: customer.id,
          amountPaise,
          currency: "INR",
          status: "SUCCESS",
          paymentMethod: method,
          failureReason,
          createdAt: failAt,
          updatedAt: recoverAt,
          recoveryScore: score.recoveryScore,
          recoveryProbability: score.recoveryProbability,
          estimatedRecoverableAmountPaise: score.estimatedRecoverableAmountPaise,
          recommendedAction: score.recommendedAction,
          riskLevel: score.riskLevel,
        });
        attempts.push(
          {
            id: `att_${String(attemptSeq++).padStart(6, "0")}`,
            transactionId: txn.id,
            attemptNumber: 1,
            status: "FAILED",
            paymentMethod: method,
            failureReason,
            timestamp: failAt,
          },
          {
            id: `att_${String(attemptSeq++).padStart(6, "0")}`,
            transactionId: txn.id,
            attemptNumber: 2,
            status: "SUCCESS",
            paymentMethod: method,
            failureReason: null,
            timestamp: recoverAt,
          },
        );
        const actionId = `act_${String(actionSeq++).padStart(6, "0")}`;
        actions.push({
          id: actionId,
          transactionId: txn.id,
          actionType: "SMART_RETRY",
          confidence: score.recoveryProbability,
          reason: score.reasoning,
          status: "SUCCEEDED",
          executedAt: recoverAt,
          result: "Retry captured on attempt 2.",
          attemptedAmountPaise: amountPaise,
          recoveredAmountPaise: amountPaise,
        });
        results.push({
          id: `res_${String(resultSeq++).padStart(6, "0")}`,
          actionId,
          success: true,
          attemptedAmountPaise: amountPaise,
          recoveredAmountPaise: amountPaise,
          failureReason: null,
          timestamp: recoverAt,
        });
        events.push({
          id: `evt_${String(eventSeq++).padStart(6, "0")}`,
          merchantId: MERCHANT_ID,
          type: "RECOVERY_SUCCEEDED",
          transactionId: txn.id,
          actionId,
          message: `Recovered ${amountPaise} paise from ${txn.id} via SMART_RETRY.`,
          metadata: { cluster: customer.cluster, failureReason },
          timestamp: recoverAt,
        });
        opportunities.push({
          id: `opp_${String(oppSeq++).padStart(6, "0")}`,
          merchantId: MERCHANT_ID,
          transactionId: txn.id,
          recoveryScore: score.recoveryScore,
          recoveryProbability: score.recoveryProbability,
          estimatedRecoveryPaise: score.estimatedRecoverableAmountPaise,
          priority: score.priority,
          recommendedAction: score.recommendedAction ?? "SMART_RETRY",
          reasoning: score.reasoning,
          status: "RECOVERED",
          createdAt: failAt,
          updatedAt: recoverAt,
        });
        pushCheckout(checkoutEvents, checkoutSeq, customer.id, sessionId, amountPaise, method, failAt, "failed_then_paid");
        checkoutSeq += 4;
      } else {
        const failureReason =
          kind === "abandoned"
            ? "CHECKOUT_ABANDONED"
            : typicalFailure(customer.cluster, method);
        const status: TransactionStatus = kind === "abandoned" ? "ABANDONED" : kind === "pending" ? "PENDING" : "FAILED";
        const score = scoreRecovery({
          failureReason,
          paymentMethod: method,
          successfulPayments: customer.cluster === "repeat_fail" ? 1 : 6,
          failedPayments: customer.cluster === "repeat_fail" ? 5 : 1,
          lifetimeValuePaise: customer.cluster === "high_value" ? 80_00_000 : amountPaise * 3,
          amountPaise,
          attemptCount: 1,
        });
        const txn = pushTxn({
          merchantId: MERCHANT_ID,
          customerId: customer.id,
          amountPaise,
          currency: "INR",
          status,
          paymentMethod: method,
          failureReason,
          createdAt,
          updatedAt: createdAt,
          recoveryScore: score.recoveryScore,
          recoveryProbability: score.recoveryProbability,
          estimatedRecoverableAmountPaise: score.estimatedRecoverableAmountPaise,
          recommendedAction: score.recommendedAction,
          riskLevel: score.riskLevel,
        });
        attempts.push({
          id: `att_${String(attemptSeq++).padStart(6, "0")}`,
          transactionId: txn.id,
          attemptNumber: 1,
          status,
          paymentMethod: method,
          failureReason,
          timestamp: createdAt,
        });
        if (score.recommendedAction) {
          opportunities.push({
            id: `opp_${String(oppSeq++).padStart(6, "0")}`,
            merchantId: MERCHANT_ID,
            transactionId: txn.id,
            recoveryScore: score.recoveryScore,
            recoveryProbability: score.recoveryProbability,
            estimatedRecoveryPaise: score.estimatedRecoverableAmountPaise,
            priority: score.priority,
            recommendedAction: score.recommendedAction,
            reasoning: score.reasoning,
            status: "OPEN",
            createdAt,
            updatedAt: createdAt,
          });
          events.push({
            id: `evt_${String(eventSeq++).padStart(6, "0")}`,
            merchantId: MERCHANT_ID,
            type: "DETECTED",
            transactionId: txn.id,
            actionId: null,
            message: `Leak detected on ${txn.id}: ${failureReason} · score ${score.recoveryScore}.`,
            metadata: { cluster: customer.cluster, recommendedAction: score.recommendedAction },
            timestamp: createdAt,
          });
        }
        pushCheckout(
          checkoutEvents,
          checkoutSeq,
          customer.id,
          sessionId,
          amountPaise,
          method,
          createdAt,
          kind === "abandoned" ? "abandoned" : "failed",
        );
        checkoutSeq += kind === "abandoned" ? 3 : 3;
      }
    }
  }

  trimOrPadTransactions(rng, customers, transactions, attempts, 10_000, () => txnSeq++);

  const keep = new Set(transactions.map((t) => t.id));
  const keptActions = actions.filter((a) => keep.has(a.transactionId));
  const keptActionIds = new Set(keptActions.map((a) => a.id));

  return {
    transactions,
    attempts: attempts.filter((a) => keep.has(a.transactionId)),
    checkoutEvents,
    actions: keptActions,
    results: results.filter((r) => keptActionIds.has(r.actionId)),
    events: events.filter((e) => !e.transactionId || keep.has(e.transactionId)),
    opportunities: opportunities.filter((o) => keep.has(o.transactionId)),
  };
}

function trimOrPadTransactions(
  rng: Rng,
  customers: CustomerRow[],
  transactions: TransactionRow[],
  attempts: AttemptRow[],
  target: number,
  nextSeq: () => number,
) {
  if (transactions.length > target) {
    const extra = transactions.length - target;
    const removed = transactions.splice(target, extra);
    const removedIds = new Set(removed.map((t) => t.id));
    for (let i = attempts.length - 1; i >= 0; i -= 1) {
      if (removedIds.has(attempts[i]!.transactionId)) {
        attempts.splice(i, 1);
      }
    }
    return;
  }

  const reliable = customers.filter((c) => c.cluster === "reliable");
  while (transactions.length < target && reliable.length > 0) {
    const customer = rng.pick(reliable);
    const createdAt = daysAgo(rng, 2, 80);
    const method = customer.preferredPaymentMethod;
    const amountPaise = rng.pick(CATALOG_PAISE);
    const seq = nextSeq();
    const id = `txn_${String(seq).padStart(6, "0")}`;
    transactions.push({
      id,
      merchantId: MERCHANT_ID,
      customerId: customer.id,
      orderId: `order_${id.slice(4)}`,
      paymentId: `pay_${id.slice(4)}`,
      amountPaise,
      currency: "INR",
      status: "SUCCESS",
      paymentMethod: method,
      failureReason: null,
      createdAt,
      updatedAt: createdAt,
      recoveryScore: 0,
      recoveryProbability: 0,
      estimatedRecoverableAmountPaise: 0,
      recommendedAction: null,
      riskLevel: "LOW",
    });
    attempts.push({
      id: `att_pad_${id}`,
      transactionId: id,
      attemptNumber: 1,
      status: "SUCCESS",
      paymentMethod: method,
      failureReason: null,
      timestamp: createdAt,
    });
  }
}

function buildSubscriptions(rng: Rng, customers: CustomerRow[], transactions: TransactionRow[]): SubscriptionRow[] {
  const byCustomer = new Map<string, TransactionRow[]>();
  for (const txn of transactions) {
    const list = byCustomer.get(txn.customerId) ?? [];
    list.push(txn);
    byCustomer.set(txn.customerId, list);
  }

  const rows: SubscriptionRow[] = [];
  let n = 1;
  for (const customer of customers) {
    if (customer.cluster !== "subscriber") continue;
    const txns = byCustomer.get(customer.id) ?? [];
    const failed = txns.filter((t) => t.status === "FAILED" || t.failureReason === "SUBSCRIPTION_FAILURE").length;
    const last = txns.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0];
    const lastStatus: TransactionStatus = last?.status ?? "SUCCESS";
    const status: SubscriptionStatus =
      failed >= 2 ? "PAST_DUE" : rng.chance(0.08) ? "PAUSED" : "ACTIVE";
    rows.push({
      id: `sub_${String(n).padStart(4, "0")}`,
      merchantId: MERCHANT_ID,
      customerId: customer.id,
      amountPaise: rng.pick(SUBSCRIPTION_PAISE),
      status,
      nextBillingDate: new Date(NOW.getTime() + rng.int(1, 28) * 86400_000),
      failureCount: failed,
      lastPaymentStatus: lastStatus === "ABANDONED" ? "FAILED" : lastStatus,
      createdAt: customer.createdAt,
      updatedAt: NOW,
    });
    n += 1;
  }
  return rows;
}

function finalizeCustomerAggregates(customers: CustomerRow[], transactions: TransactionRow[]) {
  const stats = new Map<string, { ltv: number; count: number; ok: number; fail: number }>();
  for (const txn of transactions) {
    const cur = stats.get(txn.customerId) ?? { ltv: 0, count: 0, ok: 0, fail: 0 };
    cur.count += 1;
    if (txn.status === "SUCCESS") {
      cur.ok += 1;
      cur.ltv += txn.amountPaise;
    } else if (txn.status === "FAILED" || txn.status === "ABANDONED") {
      cur.fail += 1;
    }
    stats.set(txn.customerId, cur);
  }
  for (const customer of customers) {
    const cur = stats.get(customer.id) ?? { ltv: 0, count: 0, ok: 0, fail: 0 };
    customer.lifetimeValuePaise = cur.ltv;
    customer.transactionCount = cur.count;
    customer.successfulPayments = cur.ok;
    customer.failedPayments = cur.fail;
    const failRate = cur.count === 0 ? 0 : cur.fail / cur.count;
    customer.riskLevel = failRate >= 0.6 ? "HIGH" : failRate >= 0.3 ? "MEDIUM" : "LOW";
    if (customer.cluster === "high_value") {
      customer.riskLevel = "LOW";
    }
  }
}

function txCountFor(cluster: CustomerCluster, rng: Rng): number {
  switch (cluster) {
    case "reliable":
      return rng.int(4, 7);
    case "repeat_fail":
      return rng.int(4, 6);
    case "high_value":
      return rng.int(6, 10);
    case "subscriber":
      return rng.int(3, 5);
    case "upi_native":
    case "card_user":
      return rng.int(3, 5);
    case "bank_blip":
      return rng.int(3, 5);
    case "abandoner":
      return rng.int(3, 5);
  }
}

function outcomeKind(
  cluster: CustomerCluster,
  rng: Rng,
): "success" | "failed" | "abandoned" | "recovered" | "refunded" | "pending" {
  switch (cluster) {
    case "reliable":
      if (rng.chance(0.08)) return "recovered";
      if (rng.chance(0.04)) return "failed";
      if (rng.chance(0.02)) return "refunded";
      return "success";
    case "repeat_fail":
      if (rng.chance(0.12)) return "success";
      if (rng.chance(0.08)) return "recovered";
      return "failed";
    case "high_value":
      if (rng.chance(0.12)) return "failed";
      if (rng.chance(0.1)) return "recovered";
      return "success";
    case "subscriber":
      if (rng.chance(0.18)) return "failed";
      if (rng.chance(0.08)) return "recovered";
      return "success";
    case "upi_native":
      if (rng.chance(0.16)) return "failed";
      if (rng.chance(0.07)) return "recovered";
      return "success";
    case "card_user":
      if (rng.chance(0.2)) return "failed";
      if (rng.chance(0.05)) return "recovered";
      return "success";
    case "bank_blip":
      if (rng.chance(0.55)) return "failed";
      if (rng.chance(0.1)) return "recovered";
      return "success";
    case "abandoner":
      if (rng.chance(0.2)) return "success";
      if (rng.chance(0.08)) return "pending";
      return "abandoned";
  }
}

function timestampFor(cluster: CustomerCluster, rng: Rng): Date {
  if (cluster === "bank_blip" && rng.chance(0.7)) {
    const span = BANK_BLIP_END.getTime() - BANK_BLIP_START.getTime();
    return new Date(BANK_BLIP_START.getTime() + Math.floor(rng.float() * span));
  }
  return daysAgo(rng, 0, 90);
}

function daysAgo(rng: Rng, minDays: number, maxDays: number): Date {
  const days = rng.int(minDays, maxDays);
  const hours = rng.int(0, 23);
  const minutes = rng.int(0, 59);
  return new Date(NOW.getTime() - days * 86400_000 - hours * 3600_000 - minutes * 60_000);
}

function jitter(base: Date, rng: Rng, minDays: number, maxDays: number): Date {
  return new Date(base.getTime() + rng.int(minDays, maxDays) * 86400_000);
}

function pushCheckout(
  rows: CheckoutRow[],
  seq: number,
  customerId: string,
  sessionId: string,
  amountPaise: number,
  method: PaymentMethod,
  at: Date,
  flow: "success" | "failed" | "abandoned" | "failed_then_paid",
) {
  const start = new Date(at.getTime() - 6 * 60_000);
  const payStart = new Date(at.getTime() - 2 * 60_000);
  const base = {
    merchantId: MERCHANT_ID,
    customerId,
    sessionId,
    productValuePaise: amountPaise,
    paymentMethod: method,
  };
  rows.push({
    id: `chk_${String(seq).padStart(6, "0")}`,
    ...base,
    eventType: "CHECKOUT_STARTED",
    timestamp: start,
  });
  rows.push({
    id: `chk_${String(seq + 1).padStart(6, "0")}`,
    ...base,
    eventType: "PAYMENT_STARTED",
    timestamp: payStart,
  });
  if (flow === "success" || flow === "failed_then_paid") {
    rows.push({
      id: `chk_${String(seq + 2).padStart(6, "0")}`,
      ...base,
      eventType: flow === "failed_then_paid" ? "PAYMENT_FAILED" : "PAYMENT_SUCCESS",
      timestamp: at,
    });
    if (flow === "failed_then_paid") {
      rows.push({
        id: `chk_${String(seq + 3).padStart(6, "0")}`,
        ...base,
        eventType: "PAYMENT_SUCCESS",
        timestamp: new Date(at.getTime() + 3600_000),
      });
    }
  } else if (flow === "abandoned") {
    rows.push({
      id: `chk_${String(seq + 2).padStart(6, "0")}`,
      ...base,
      eventType: "CHECKOUT_ABANDONED",
      timestamp: at,
    });
  } else {
    rows.push({
      id: `chk_${String(seq + 2).padStart(6, "0")}`,
      ...base,
      eventType: "PAYMENT_FAILED",
      timestamp: at,
    });
  }
}
