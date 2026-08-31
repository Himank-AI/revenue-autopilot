import "server-only";

import { getServerEnv, isRazorpayConfigured } from "@/lib/env";
import { getPrisma } from "@/lib/db";
import { AppError } from "@/lib/utils/errors";
import { MockPaymentProvider } from "./mock";
import { executeRetry } from "./operations";
import {
  CREATE_PAYMENT_LINK_PATH,
  listPaymentsPath,
  notifyPaymentLinkPath,
  paymentByIdPath,
  razorpayRequest,
} from "./razorpay-http";
import {
  isRazorpayPaymentId,
  isRazorpayPaymentLinkId,
  mapRazorpayStatus,
  toProviderPaymentFromRazorpay,
  type RazorpayCollection,
  type RazorpayPaymentEntity,
  type RazorpayPaymentLinkEntity,
} from "./razorpay-normalize";
import { upsertRazorpayPayment } from "./razorpay-upsert";
import {
  serializeAction,
  serializeAttempt,
  serializeEvent,
  serializeTransaction,
} from "./serialize";
import type {
  CustomerQuery,
  IssuedPaymentLink,
  PaymentLinkResult,
  PaymentProvider,
  ProviderPayment,
  ProviderResult,
  RetryPaymentResult,
  SendReminderInput,
  SubscriptionQuery,
  TransactionQuery,
  TransactionRecord,
} from "./types";
import type { TransactionStatus } from "@/lib/types";

/**
 * Live Razorpay adapter using documented REST endpoints only:
 * GET /v1/payments, GET /v1/payments/:id, POST /v1/payment_links,
 * POST /v1/payment_links/:id/notify_by/:medium.
 * There is no Razorpay "retry payment" API — retries on non-pay_ ids use the mock rail.
 */
export class RazorpayPaymentProvider implements PaymentProvider {
  readonly mode = "razorpay" as const;
  private readonly fallback = new MockPaymentProvider();

  private credentials() {
    const env = getServerEnv();
    return { keyId: env.RAZORPAY_KEY_ID, keySecret: env.RAZORPAY_KEY_SECRET };
  }

  private live(): boolean {
    return isRazorpayConfigured();
  }

  async listPayments(limit = 100): Promise<ProviderPayment[]> {
    if (!this.live()) return this.fallback.listPayments(limit);
    try {
      const data = await razorpayRequest<RazorpayCollection<RazorpayPaymentEntity>>(
        this.credentials(),
        "GET",
        listPaymentsPath(limit),
      );
      return (data.items ?? []).map(toProviderPaymentFromRazorpay);
    } catch {
      return this.fallback.listPayments(limit);
    }
  }

  async getPayment(paymentId: string): Promise<ProviderPayment | null> {
    if (!this.live() || !isRazorpayPaymentId(paymentId)) {
      return this.fallback.getPayment(paymentId);
    }
    try {
      const entity = await razorpayRequest<RazorpayPaymentEntity>(
        this.credentials(),
        "GET",
        paymentByIdPath(paymentId),
      );
      await upsertRazorpayPayment(getPrisma(), entity).catch(() => undefined);
      return toProviderPaymentFromRazorpay(entity);
    } catch (error) {
      if (error instanceof AppError && error.status === 400) return null;
      return this.fallback.getPayment(paymentId);
    }
  }

  async sendReminder(input: SendReminderInput): Promise<ProviderResult> {
    const linkId = input.message.match(/plink_[A-Za-z0-9]+/)?.[0];
    if (!this.live() || !linkId || !isRazorpayPaymentLinkId(linkId)) {
      return this.fallback.sendReminder(input);
    }
    const medium = input.channel === "email" ? "email" : "sms";
    try {
      const result = await razorpayRequest<{ success?: boolean }>(
        this.credentials(),
        "POST",
        notifyPaymentLinkPath(linkId, medium),
      );
      return {
        ok: Boolean(result.success ?? true),
        provider: "razorpay",
        operation: "send_reminder",
        payload: { medium, linkId },
      };
    } catch (error) {
      return {
        ok: false,
        provider: "razorpay",
        operation: "send_reminder",
        error: error instanceof Error ? error.message : "Reminder failed",
      };
    }
  }

  async getTransactions(query?: TransactionQuery) {
    return this.fallback.getTransactions(query);
  }

  async getTransaction(id: string): Promise<TransactionRecord | null> {
    return this.fallback.getTransaction(id);
  }

  async getCustomers(query?: CustomerQuery) {
    return this.fallback.getCustomers(query);
  }

  async getCustomer(id: string) {
    return this.fallback.getCustomer(id);
  }

  async getSubscriptions(query?: SubscriptionQuery) {
    return this.fallback.getSubscriptions(query);
  }

  async getPaymentAttempts(transactionId: string) {
    return this.fallback.getPaymentAttempts(transactionId);
  }

  async createPaymentLink(transactionId: string): Promise<PaymentLinkResult> {
    if (!this.live()) return this.fallback.createPaymentLink(transactionId);
    const db = getPrisma();
    const txn = await db.transaction.findFirst({
      where: { OR: [{ id: transactionId }, { paymentId: transactionId }] },
      include: { customer: true, opportunity: true },
    });
    if (!txn) return this.fallback.createPaymentLink(transactionId);

    try {
      const expireBy = Math.floor(Date.now() / 1000) + 72 * 3600;
      const created = await razorpayRequest<RazorpayPaymentLinkEntity>(this.credentials(), "POST", CREATE_PAYMENT_LINK_PATH, {
        amount: txn.amountPaise,
        currency: txn.currency || "INR",
        accept_partial: false,
        expire_by: expireBy,
        reference_id: txn.id.slice(0, 40),
        description: `Recovery for ${txn.orderId}`,
        customer: {
          name: txn.customer.name,
          contact: txn.customer.phone || undefined,
          email: txn.customer.email || undefined,
        },
        notify: { sms: Boolean(txn.customer.phone), email: Boolean(txn.customer.email) },
        reminder_enable: true,
        notes: { transactionId: txn.id, merchantId: txn.merchantId },
      });

      const link: IssuedPaymentLink = {
        id: created.id,
        url: created.short_url || `https://rzp.io/i/${created.id}`,
        amount: created.amount,
        currency: created.currency || "INR",
        status: created.status || "created",
        expiresAt: created.expire_by ? new Date(created.expire_by * 1000).toISOString() : null,
        transactionId: txn.id,
        mock: false,
      };

      const packed = await persistIssuedLink(db, txn, link);
      return packed;
    } catch {
      return this.fallback.createPaymentLink(transactionId);
    }
  }

  async retryPayment(transactionId: string): Promise<RetryPaymentResult> {
    if (!this.live()) return this.fallback.retryPayment(transactionId);
    const db = getPrisma();
    const txn = await db.transaction.findFirst({
      where: { OR: [{ id: transactionId }, { paymentId: transactionId }] },
    });
    if (txn && isRazorpayPaymentId(txn.paymentId)) {
      try {
        const entity = await razorpayRequest<RazorpayPaymentEntity>(
          this.credentials(),
          "GET",
          paymentByIdPath(txn.paymentId),
        );
        await upsertRazorpayPayment(db, entity, txn.merchantId);
        if (mapRazorpayStatus(entity.status, entity.captured) === "SUCCESS") {
          throw new AppError("invalid_state", "Payment is already captured on Razorpay", 409);
        }
      } catch {
        /* documented GET /v1/payments/:id failed — use internal recovery rail */
      }
    }
    return executeRetry(db, transactionId);
  }

  async getPaymentStatus(transactionId: string): Promise<TransactionStatus> {
    if (!this.live()) return this.fallback.getPaymentStatus(transactionId);
    const db = getPrisma();
    const txn = await db.transaction.findFirst({
      where: { OR: [{ id: transactionId }, { paymentId: transactionId }] },
    });
    if (!txn) return this.fallback.getPaymentStatus(transactionId);
    if (!isRazorpayPaymentId(txn.paymentId)) return txn.status;
    try {
      const entity = await razorpayRequest<RazorpayPaymentEntity>(
        this.credentials(),
        "GET",
        paymentByIdPath(txn.paymentId),
      );
      const status = mapRazorpayStatus(entity.status, entity.captured);
      await upsertRazorpayPayment(db, entity, txn.merchantId);
      return status;
    } catch {
      return txn.status;
    }
  }
}

async function persistIssuedLink(
  db: ReturnType<typeof getPrisma>,
  txn: {
    id: string;
    merchantId: string;
    amountPaise: number;
    paymentMethod: TransactionRecord["paymentMethod"];
    failureReason: TransactionRecord["failureReason"];
    opportunity: { id: string } | null;
  },
  link: IssuedPaymentLink,
): Promise<PaymentLinkResult> {
  const now = new Date();
  const attemptCount = await db.paymentAttempt.count({ where: { transactionId: txn.id } });
  const attempt = await db.paymentAttempt.create({
    data: {
      transactionId: txn.id,
      attemptNumber: attemptCount + 1,
      status: "PENDING",
      paymentMethod: txn.paymentMethod,
      failureReason: txn.failureReason,
      timestamp: now,
    },
  });
  const action = await db.aIAction.create({
    data: {
      transactionId: txn.id,
      actionType: "PAYMENT_LINK",
      confidence: 0.7,
      reason: "Issued a Razorpay Payment Link (POST /v1/payment_links).",
      status: "EXECUTED",
      executedAt: now,
      result: JSON.stringify(link),
      attemptedAmountPaise: txn.amountPaise,
      recoveredAmountPaise: 0,
    },
  });
  const event = await db.agentEvent.create({
    data: {
      merchantId: txn.merchantId,
      type: "PAYMENT_LINK_CREATED",
      transactionId: txn.id,
      actionId: action.id,
      message: `Razorpay payment link created for ${txn.id}.`,
      metadata: { linkId: link.id, mock: false, url: link.url },
      timestamp: now,
    },
  });
  if (txn.opportunity) {
    await db.recoveryOpportunity.update({
      where: { id: txn.opportunity.id },
      data: { status: "IN_PROGRESS" },
    });
  }
  const updated = await db.transaction.findFirstOrThrow({
    where: { id: txn.id },
    include: { customer: true, attempts: { orderBy: { attemptNumber: "asc" } }, opportunity: true },
  });
  return {
    ok: true,
    provider: "razorpay",
    link,
    attempt: serializeAttempt(attempt),
    action: serializeAction(action),
    event: serializeEvent(event),
    transaction: serializeTransaction(updated),
  };
}
