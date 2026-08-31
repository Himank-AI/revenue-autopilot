import "server-only";

import type { Prisma, TransactionStatus } from "@prisma/client";

import { getPrisma } from "@/lib/db";
import { executePaymentLink, executeRetry } from "./operations";
import {
  clampPage,
  serializeAttempt,
  serializeCustomer,
  serializeSubscription,
  serializeTransaction,
  toProviderPayment,
} from "./serialize";
import type {
  CustomerQuery,
  Paged,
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

export class MockPaymentProvider implements PaymentProvider {
  readonly mode = "mock" as const;
  private readonly calls: ProviderResult[] = [];

  private db() {
    return getPrisma();
  }

  private record(result: ProviderResult): ProviderResult {
    this.calls.push(result);
    return result;
  }

  getCallLog(): readonly ProviderResult[] {
    return this.calls;
  }

  async listPayments(limit = 100): Promise<ProviderPayment[]> {
    const rows = await this.db().transaction.findMany({
      orderBy: { createdAt: "desc" },
      take: Math.min(limit, 200),
    });
    return rows.map(toProviderPayment);
  }

  async getPayment(paymentId: string): Promise<ProviderPayment | null> {
    const row = await this.db().transaction.findFirst({
      where: { OR: [{ id: paymentId }, { paymentId }] },
    });
    return row ? toProviderPayment(row) : null;
  }

  async sendReminder(input: SendReminderInput): Promise<ProviderResult> {
    return this.record({
      ok: true,
      provider: "mock",
      operation: "send_reminder",
      payload: {
        customerId: input.customer.id,
        channel: input.channel ?? "whatsapp",
        message: input.message,
      },
    });
  }

  async getTransactions(query: TransactionQuery = {}): Promise<Paged<TransactionRecord>> {
    const { limit, offset } = clampPage(query.limit, query.offset);
    const where: Prisma.TransactionWhereInput = {};
    if (query.merchantId) where.merchantId = query.merchantId;
    if (query.status) where.status = query.status;
    if (query.customerId) where.customerId = query.customerId;
    if (query.q) {
      const q = query.q;
      where.OR = [
        { id: { contains: q, mode: "insensitive" } },
        { orderId: { contains: q, mode: "insensitive" } },
        { paymentId: { contains: q, mode: "insensitive" } },
        { customer: { name: { contains: q, mode: "insensitive" } } },
        { customer: { email: { contains: q, mode: "insensitive" } } },
      ];
    }

    const [total, rows] = await Promise.all([
      this.db().transaction.count({ where }),
      this.db().transaction.findMany({
        where,
        orderBy: { createdAt: "desc" },
        take: limit,
        skip: offset,
        include: { customer: true },
      }),
    ]);

    return { items: rows.map(serializeTransaction), total, limit, offset };
  }

  async getTransaction(id: string): Promise<TransactionRecord | null> {
    const row = await this.db().transaction.findFirst({
      where: { OR: [{ id }, { paymentId: id }] },
      include: { customer: true, attempts: { orderBy: { attemptNumber: "asc" } }, opportunity: true },
    });
    return row ? serializeTransaction(row) : null;
  }

  async getCustomers(query: CustomerQuery = {}) {
    const { limit, offset } = clampPage(query.limit, query.offset);
    const where: Prisma.CustomerWhereInput = {};
    if (query.merchantId) where.merchantId = query.merchantId;
    if (query.q) {
      const q = query.q;
      where.OR = [
        { name: { contains: q, mode: "insensitive" } },
        { email: { contains: q, mode: "insensitive" } },
        { phone: { contains: q, mode: "insensitive" } },
        { id: { contains: q, mode: "insensitive" } },
      ];
    }
    const [total, rows] = await Promise.all([
      this.db().customer.count({ where }),
      this.db().customer.findMany({
        where,
        orderBy: { lifetimeValuePaise: "desc" },
        take: limit,
        skip: offset,
      }),
    ]);
    return { items: rows.map(serializeCustomer), total, limit, offset };
  }

  async getCustomer(id: string) {
    const row = await this.db().customer.findUnique({ where: { id } });
    return row ? serializeCustomer(row) : null;
  }

  async getSubscriptions(query: SubscriptionQuery = {}) {
    const { limit, offset } = clampPage(query.limit, query.offset);
    const where: Prisma.SubscriptionWhereInput = {};
    if (query.merchantId) where.merchantId = query.merchantId;
    if (query.status) where.status = query.status;
    const [total, rows] = await Promise.all([
      this.db().subscription.count({ where }),
      this.db().subscription.findMany({
        where,
        orderBy: { nextBillingDate: "asc" },
        take: limit,
        skip: offset,
      }),
    ]);
    return { items: rows.map(serializeSubscription), total, limit, offset };
  }

  async getPaymentAttempts(transactionId: string) {
    const rows = await this.db().paymentAttempt.findMany({
      where: { transactionId },
      orderBy: { attemptNumber: "asc" },
    });
    return rows.map(serializeAttempt);
  }

  async getPaymentStatus(transactionId: string): Promise<TransactionStatus> {
    const row = await this.db().transaction.findFirst({
      where: { OR: [{ id: transactionId }, { paymentId: transactionId }] },
      select: { status: true },
    });
    return row?.status ?? "FAILED";
  }

  async retryPayment(transactionId: string): Promise<RetryPaymentResult> {
    const result = await executeRetry(this.db(), transactionId);
    this.record({
      ok: true,
      provider: "mock",
      operation: "retry_payment",
      paymentId: result.transaction.id,
      status: result.success ? "SUCCESS" : "FAILED",
    });
    return result;
  }

  async createPaymentLink(transactionId: string): Promise<PaymentLinkResult> {
    const packed = await executePaymentLink(this.db(), transactionId);
    this.record({
      ok: true,
      provider: "mock",
      operation: "create_payment_link",
      paymentId: packed.transaction.id,
      paymentLink: packed.link.url,
      payload: { mock: true, linkId: packed.link.id },
    });
    return packed;
  }

  /** Layer 1 helper kept for reminder-style flows that only have a customer. */
  async createPaymentLinkFromCustomer(input: {
    amountPaise: number;
    customer: { id: string };
    note: string;
  }): Promise<ProviderResult> {
    const slug = `pl_mock_orphan_${Math.abs(hashString(input.customer.id + String(input.amountPaise)))}`;
    return this.record({
      ok: true,
      provider: "mock",
      operation: "create_payment_link",
      paymentLink: `https://pay.mock.revenue-autopilot.local/links/${slug}`,
      payload: {
        mock: true,
        amountPaise: input.amountPaise,
        customerId: input.customer.id,
        note: input.note,
      },
    });
  }
}

function hashString(value: string): number {
  let hash = 0;
  for (let i = 0; i < value.length; i += 1) {
    hash = (hash * 31 + value.charCodeAt(i)) | 0;
  }
  return hash;
}
