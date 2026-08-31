import type { PrismaClient, TransactionStatus } from "@prisma/client";

import { AppError } from "@/lib/utils/errors";
import { retrySuccessProbability, simulateRetryOutcome } from "./simulate-retry";
import {
  serializeAction,
  serializeAttempt,
  serializeEvent,
  serializeResult,
  serializeTransaction,
} from "./serialize";
import type { MockPaymentLink, PaymentLinkResult, RetryPaymentResult } from "./types";

type Db = PrismaClient;

export async function executeRetry(db: Db, transactionId: string): Promise<RetryPaymentResult> {
  const result = await db.$transaction(async (tx) => {
    const txn = await tx.transaction.findFirst({
      where: { OR: [{ id: transactionId }, { paymentId: transactionId }] },
      include: { customer: true, opportunity: true },
    });
    if (!txn) {
      throw new AppError("not_found", "Transaction not found", 404);
    }
    if (txn.status === "SUCCESS" || txn.status === "REFUNDED") {
      throw new AppError("invalid_state", `Cannot retry a ${txn.status} transaction`, 409);
    }

    const attemptCount = await tx.paymentAttempt.count({ where: { transactionId: txn.id } });
    const attemptNumber = attemptCount + 1;
    const probability = retrySuccessProbability({
      failureReason: txn.failureReason,
      attemptNumber,
      successfulPayments: txn.customer.successfulPayments,
      failedPayments: txn.customer.failedPayments,
    });
    const success = simulateRetryOutcome(`${txn.id}:${attemptNumber}:retry`, probability);
    const now = new Date();
    const newStatus: TransactionStatus = success ? "SUCCESS" : "FAILED";

    const attempt = await tx.paymentAttempt.create({
      data: {
        transactionId: txn.id,
        attemptNumber,
        status: newStatus,
        paymentMethod: txn.paymentMethod,
        failureReason: success ? null : txn.failureReason,
        timestamp: now,
      },
    });

    const action = await tx.aIAction.create({
      data: {
        transactionId: txn.id,
        actionType: "SMART_RETRY",
        confidence: probability,
        reason: success
          ? `Retry ${attemptNumber} captured (${Math.round(probability * 100)}% model).`
          : `Retry ${attemptNumber} failed — ${txn.failureReason ?? "unknown"} still present.`,
        status: success ? "SUCCEEDED" : "FAILED",
        executedAt: now,
        result: success ? "captured" : "failed",
        attemptedAmountPaise: txn.amountPaise,
        recoveredAmountPaise: success ? txn.amountPaise : 0,
      },
    });

    const recoveryResult = await tx.recoveryResult.create({
      data: {
        actionId: action.id,
        success,
        attemptedAmountPaise: txn.amountPaise,
        recoveredAmountPaise: success ? txn.amountPaise : 0,
        failureReason: success ? null : txn.failureReason,
        timestamp: now,
      },
    });

    const event = await tx.agentEvent.create({
      data: {
        merchantId: txn.merchantId,
        type: success ? "RECOVERY_SUCCEEDED" : "RETRY_ATTEMPTED",
        transactionId: txn.id,
        actionId: action.id,
        message: success
          ? `Recovered ${txn.amountPaise} paise on ${txn.id} (attempt ${attemptNumber}).`
          : `Retry ${attemptNumber} on ${txn.id} did not recover.`,
        metadata: { probability, attemptNumber, mock: true },
        timestamp: now,
      },
    });

    const updated = await tx.transaction.update({
      where: { id: txn.id },
      data: { status: newStatus, updatedAt: now },
      include: { customer: true, attempts: { orderBy: { attemptNumber: "asc" } }, opportunity: true },
    });

    if (txn.opportunity) {
      await tx.recoveryOpportunity.update({
        where: { id: txn.opportunity.id },
        data: {
          status: success ? "RECOVERED" : attemptNumber >= 3 ? "EXHAUSTED" : "IN_PROGRESS",
        },
      });
    }

    if (success) {
      await tx.customer.update({
        where: { id: txn.customerId },
        data: {
          successfulPayments: { increment: 1 },
          failedPayments: { decrement: txn.customer.failedPayments > 0 ? 1 : 0 },
          lifetimeValuePaise: { increment: txn.amountPaise },
        },
      });
    }

    return { updated, attempt, action, recoveryResult, event, probability, success };
  });

  return {
    ok: true,
    provider: "mock",
    success: result.success,
    probability: result.probability,
    transaction: serializeTransaction(result.updated),
    attempt: serializeAttempt(result.attempt),
    action: serializeAction(result.action),
    recoveryResult: serializeResult(result.recoveryResult),
    event: serializeEvent(result.event),
  };
}

export async function executePaymentLink(db: Db, transactionId: string): Promise<PaymentLinkResult> {
  const packed = await db.$transaction(async (tx) => {
    const txn = await tx.transaction.findFirst({
      where: { OR: [{ id: transactionId }, { paymentId: transactionId }] },
      include: { customer: true, opportunity: true },
    });
    if (!txn) {
      throw new AppError("not_found", "Transaction not found", 404);
    }
    if (txn.status === "SUCCESS" || txn.status === "REFUNDED") {
      throw new AppError("invalid_state", "Payment link is not needed for a completed payment", 409);
    }

    const attemptCount = await tx.paymentAttempt.count({ where: { transactionId: txn.id } });
    const now = new Date();
    const expiresAt = new Date(now.getTime() + 72 * 3600_000);
    const linkId = `pl_mock_${txn.id}_${attemptCount + 1}`;
    const link: MockPaymentLink = {
      id: linkId,
      url: `https://pay.mock.revenue-autopilot.local/links/${linkId}`,
      amount: txn.amountPaise,
      currency: "INR",
      status: "created",
      expiresAt: expiresAt.toISOString(),
      transactionId: txn.id,
      mock: true,
    };

    const attempt = await tx.paymentAttempt.create({
      data: {
        transactionId: txn.id,
        attemptNumber: attemptCount + 1,
        status: "PENDING",
        paymentMethod: txn.paymentMethod,
        failureReason: txn.failureReason,
        timestamp: now,
      },
    });

    const action = await tx.aIAction.create({
      data: {
        transactionId: txn.id,
        actionType: "PAYMENT_LINK",
        confidence: 0.62,
        reason: "Issued a mock checkout link. This is not a Razorpay-hosted URL.",
        status: "EXECUTED",
        executedAt: now,
        result: JSON.stringify(link),
        attemptedAmountPaise: txn.amountPaise,
        recoveredAmountPaise: 0,
      },
    });

    const event = await tx.agentEvent.create({
      data: {
        merchantId: txn.merchantId,
        type: "PAYMENT_LINK_CREATED",
        transactionId: txn.id,
        actionId: action.id,
        message: `Mock payment link created for ${txn.id} (${txn.amountPaise} paise).`,
        metadata: { linkId, mock: true, url: link.url },
        timestamp: now,
      },
    });

    if (txn.opportunity) {
      await tx.recoveryOpportunity.update({
        where: { id: txn.opportunity.id },
        data: { status: "IN_PROGRESS" },
      });
    }

    const updated = await tx.transaction.findFirstOrThrow({
      where: { id: txn.id },
      include: { customer: true, attempts: { orderBy: { attemptNumber: "asc" } }, opportunity: true },
    });

    return { link, attempt, action, event, updated };
  });

  return {
    ok: true,
    provider: "mock",
    link: packed.link,
    attempt: serializeAttempt(packed.attempt),
    action: serializeAction(packed.action),
    event: serializeEvent(packed.event),
    transaction: serializeTransaction(packed.updated),
  };
}
