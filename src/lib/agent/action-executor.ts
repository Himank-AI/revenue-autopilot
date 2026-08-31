import type { PrismaClient } from "@prisma/client";

import type { RecoveryAction } from "@/lib/types";
import { executePaymentLink, executeRetry } from "@/lib/payment-provider/operations";

export interface ExecutionOutcome {
  transactionId: string;
  action: RecoveryAction;
  status: "SUCCEEDED" | "FAILED" | "EXECUTED" | "SKIPPED" | "PENDING";
  recoveredAmountPaise: number;
  attemptedAmountPaise: number;
  actionId: string | null;
  eventId: string | null;
  message: string;
}

export async function executeApprovedAction(
  db: PrismaClient,
  params: {
    merchantId: string;
    transactionId: string;
    action: RecoveryAction;
    reason: string;
    confidence: number;
  },
): Promise<ExecutionOutcome> {
  const { merchantId, transactionId, action, reason, confidence } = params;

  if (action === "NO_ACTION") {
    return {
      transactionId,
      action,
      status: "SKIPPED",
      recoveredAmountPaise: 0,
      attemptedAmountPaise: 0,
      actionId: null,
      eventId: null,
      message: "No action taken.",
    };
  }

  if (action === "SMART_RETRY") {
    const result = await executeRetry(db, transactionId);
    return {
      transactionId: result.transaction.id,
      action,
      status: result.success ? "SUCCEEDED" : "FAILED",
      recoveredAmountPaise: result.recoveryResult.recoveredAmountPaise,
      attemptedAmountPaise: result.recoveryResult.attemptedAmountPaise,
      actionId: result.action.id,
      eventId: result.event.id,
      message: result.success
        ? `Recovered ₹${(result.recoveryResult.recoveredAmountPaise / 100).toLocaleString("en-IN")} via retry.`
        : "Smart retry did not recover.",
    };
  }

  if (action === "PAYMENT_LINK" || action === "ALTERNATE_PAYMENT_METHOD") {
    const result = await executePaymentLink(db, transactionId);
    if (action === "ALTERNATE_PAYMENT_METHOD") {
      const alt = await persistNonCaptureAction(db, {
        merchantId,
        transactionId,
        action,
        reason: `${reason} Issued an alternate-method checkout link.`,
        confidence,
        status: "EXECUTED",
        result: result.link.url,
        attemptedAmountPaise: result.transaction.amountPaise,
      });
      return {
        transactionId: result.transaction.id,
        action,
        status: "EXECUTED",
        recoveredAmountPaise: 0,
        attemptedAmountPaise: result.transaction.amountPaise,
        actionId: alt.actionId,
        eventId: alt.eventId,
        message: "Alternate payment method link issued.",
      };
    }
    return {
      transactionId: result.transaction.id,
      action,
      status: "EXECUTED",
      recoveredAmountPaise: 0,
      attemptedAmountPaise: result.transaction.amountPaise,
      actionId: result.action.id,
      eventId: result.event.id,
      message: "Payment link issued.",
    };
  }

  if (action === "PAYMENT_REMINDER") {
    const txn = await db.transaction.findFirstOrThrow({
      where: { id: transactionId },
      include: { customer: true },
    });
    const persisted = await persistNonCaptureAction(db, {
      merchantId,
      transactionId,
      action,
      reason,
      confidence,
      status: "EXECUTED",
      result: "reminder_sent",
      attemptedAmountPaise: txn.amountPaise,
    });
    return {
      transactionId,
      action,
      status: "EXECUTED",
      recoveredAmountPaise: 0,
      attemptedAmountPaise: txn.amountPaise,
      actionId: persisted.actionId,
      eventId: persisted.eventId,
      message: `Reminder sent to ${txn.customer.name}.`,
    };
  }

  const txn = await db.transaction.findFirstOrThrow({ where: { id: transactionId } });
  const persisted = await persistNonCaptureAction(db, {
    merchantId,
    transactionId,
    action: "ESCALATE",
    reason,
    confidence,
    status: "PENDING",
    result: "escalated",
    attemptedAmountPaise: txn.amountPaise,
  });
  return {
    transactionId,
    action: "ESCALATE",
    status: "PENDING",
    recoveredAmountPaise: 0,
    attemptedAmountPaise: txn.amountPaise,
    actionId: persisted.actionId,
    eventId: persisted.eventId,
    message: "Escalated for merchant review.",
  };
}

export async function queueForApproval(
  db: PrismaClient,
  params: {
    merchantId: string;
    transactionId: string;
    action: RecoveryAction;
    reason: string;
    confidence: number;
  },
): Promise<ExecutionOutcome> {
  const txn = await db.transaction.findFirstOrThrow({ where: { id: params.transactionId } });
  const persisted = await persistNonCaptureAction(db, {
    ...params,
    status: "PENDING",
    result: "awaiting_approval",
    attemptedAmountPaise: txn.amountPaise,
  });
  return {
    transactionId: params.transactionId,
    action: params.action,
    status: "PENDING",
    recoveredAmountPaise: 0,
    attemptedAmountPaise: txn.amountPaise,
    actionId: persisted.actionId,
    eventId: persisted.eventId,
    message: "Queued for merchant approval.",
  };
}

async function persistNonCaptureAction(
  db: PrismaClient,
  params: {
    merchantId: string;
    transactionId: string;
    action: RecoveryAction;
    reason: string;
    confidence: number;
    status: "PENDING" | "EXECUTED" | "SUCCEEDED" | "FAILED" | "SKIPPED";
    result: string;
    attemptedAmountPaise: number;
  },
): Promise<{ actionId: string; eventId: string }> {
  const now = new Date();
  const action = await db.aIAction.create({
    data: {
      transactionId: params.transactionId,
      actionType: params.action,
      confidence: params.confidence,
      reason: params.reason,
      status: params.status,
      executedAt: params.status === "PENDING" ? null : now,
      result: params.result,
      attemptedAmountPaise: params.attemptedAmountPaise,
      recoveredAmountPaise: 0,
    },
  });
  const event = await db.agentEvent.create({
    data: {
      merchantId: params.merchantId,
      type: "ACTED",
      transactionId: params.transactionId,
      actionId: action.id,
      message:
        params.status === "PENDING"
          ? `Queued ${params.action} on ${params.transactionId} for approval.`
          : `Executed ${params.action} on ${params.transactionId}.`,
      metadata: { via: "action-executor", action: params.action },
      timestamp: now,
    },
  });
  return { actionId: action.id, eventId: event.id };
}
