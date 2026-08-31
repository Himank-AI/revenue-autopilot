import type {
  AIAction,
  AgentEvent,
  Customer,
  PaymentAttempt,
  RecoveryOpportunity,
  RecoveryResult,
  Subscription,
  Transaction,
} from "@prisma/client";

import type {
  AIActionRecord,
  AgentEventRecord,
  CustomerRecord,
  OpportunityRecord,
  PaymentAttemptRecord,
  ProviderPayment,
  RecoveryResultRecord,
  SubscriptionRecord,
  TransactionRecord,
} from "./types";

export function serializeCustomer(row: Customer): CustomerRecord {
  const nba = nextBestForCustomer(row);
  return {
    id: row.id,
    merchantId: row.merchantId,
    name: row.name,
    email: row.email,
    phone: row.phone,
    lifetimeValuePaise: row.lifetimeValuePaise,
    transactionCount: row.transactionCount,
    successfulPayments: row.successfulPayments,
    failedPayments: row.failedPayments,
    preferredPaymentMethod: row.preferredPaymentMethod,
    riskLevel: row.riskLevel,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    nextBestAction: nba.nextBestAction,
    nextBestReason: nba.nextBestReason,
  };
}

function nextBestForCustomer(row: Customer) {
  if (row.failedPayments >= 3 && row.preferredPaymentMethod === "UPI") {
    return {
      nextBestAction: "PAYMENT_LINK" as const,
      nextBestReason: `Previous ${row.failedPayments} failures on a UPI-preferred customer — send a UPI payment link.`,
    };
  }
  return {
    nextBestAction: "SMART_RETRY" as const,
    nextBestReason:
      row.failedPayments > 0
        ? `${row.successfulPayments} prior successes vs ${row.failedPayments} failures — delayed smart retry.`
        : "No open failure history.",
  };
}

export function serializeTransaction(
  row: Transaction & {
    customer?: Customer;
    attempts?: PaymentAttempt[];
    opportunity?: RecoveryOpportunity | null;
  },
): TransactionRecord {
  return {
    id: row.id,
    merchantId: row.merchantId,
    customerId: row.customerId,
    orderId: row.orderId,
    paymentId: row.paymentId,
    amountPaise: row.amountPaise,
    currency: row.currency,
    status: row.status,
    paymentMethod: row.paymentMethod,
    failureReason: row.failureReason,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    recoveryScore: row.recoveryScore,
    recoveryProbability: row.recoveryProbability,
    estimatedRecoverableAmountPaise: row.estimatedRecoverableAmountPaise,
    recommendedAction: row.recommendedAction,
    riskLevel: row.riskLevel,
    customer: row.customer ? serializeCustomer(row.customer) : undefined,
    attempts: row.attempts?.map(serializeAttempt),
    opportunity: row.opportunity ? serializeOpportunity(row.opportunity) : row.opportunity,
  };
}

export function serializeAttempt(row: PaymentAttempt): PaymentAttemptRecord {
  return {
    id: row.id,
    transactionId: row.transactionId,
    attemptNumber: row.attemptNumber,
    status: row.status,
    paymentMethod: row.paymentMethod,
    failureReason: row.failureReason,
    timestamp: row.timestamp.toISOString(),
  };
}

export function serializeOpportunity(row: RecoveryOpportunity): OpportunityRecord {
  return {
    id: row.id,
    transactionId: row.transactionId,
    recoveryScore: row.recoveryScore,
    recoveryProbability: row.recoveryProbability,
    estimatedRecoveryPaise: row.estimatedRecoveryPaise,
    priority: row.priority,
    recommendedAction: row.recommendedAction,
    reasoning: row.reasoning,
    status: row.status,
  };
}

export function serializeSubscription(row: Subscription): SubscriptionRecord {
  return {
    id: row.id,
    merchantId: row.merchantId,
    customerId: row.customerId,
    amountPaise: row.amountPaise,
    status: row.status,
    nextBillingDate: row.nextBillingDate.toISOString(),
    failureCount: row.failureCount,
    lastPaymentStatus: row.lastPaymentStatus,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function serializeAction(row: AIAction): AIActionRecord {
  return {
    id: row.id,
    transactionId: row.transactionId,
    actionType: row.actionType,
    confidence: row.confidence,
    reason: row.reason,
    status: row.status,
    executedAt: row.executedAt ? row.executedAt.toISOString() : null,
    result: row.result,
    attemptedAmountPaise: row.attemptedAmountPaise,
    recoveredAmountPaise: row.recoveredAmountPaise,
  };
}

export function serializeResult(row: RecoveryResult): RecoveryResultRecord {
  return {
    id: row.id,
    actionId: row.actionId,
    success: row.success,
    attemptedAmountPaise: row.attemptedAmountPaise,
    recoveredAmountPaise: row.recoveredAmountPaise,
    failureReason: row.failureReason,
    timestamp: row.timestamp.toISOString(),
  };
}

export function serializeEvent(row: AgentEvent): AgentEventRecord {
  return {
    id: row.id,
    type: row.type,
    transactionId: row.transactionId,
    actionId: row.actionId,
    message: row.message,
    metadata: row.metadata,
    timestamp: row.timestamp.toISOString(),
  };
}

export function toProviderPayment(row: Transaction): ProviderPayment {
  const status =
    row.status === "SUCCESS"
      ? "captured"
      : row.status === "REFUNDED"
        ? "refunded"
        : row.status === "PENDING"
          ? "created"
          : "failed";

  return {
    id: row.id,
    orderId: row.orderId,
    customerId: row.customerId,
    amountPaise: row.amountPaise,
    currency: row.currency,
    status,
    failureReason: row.failureReason,
    method: row.paymentMethod,
    createdAt: row.createdAt.toISOString(),
  };
}

export function clampPage(limit?: number, offset?: number) {
  return {
    limit: Math.min(200, Math.max(1, limit ?? 50)),
    offset: Math.max(0, offset ?? 0),
  };
}
