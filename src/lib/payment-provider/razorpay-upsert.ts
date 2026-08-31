import type { PrismaClient } from "@prisma/client";

import { resolveMerchantId } from "@/lib/revenue-twin/build";
import {
  customerNameFromPayment,
  mapRazorpayFailure,
  mapRazorpayMethod,
  mapRazorpayStatus,
  notesRecord,
  type RazorpayPaymentEntity,
} from "./razorpay-normalize";

export async function upsertRazorpayPayment(
  db: PrismaClient,
  entity: RazorpayPaymentEntity,
  merchantId?: string,
): Promise<{ transactionId: string; customerId: string; created: boolean }> {
  const merchant = await resolveMerchantId(db, merchantId);
  const notes = notesRecord(entity.notes);
  const email = entity.email || `${entity.id}@razorpay.local`;
  const phone = entity.contact || "";
  const name = customerNameFromPayment(entity);
  const status = mapRazorpayStatus(entity.status, entity.captured);
  const method = mapRazorpayMethod(entity.method);
  const failureReason = mapRazorpayFailure(entity);
  const createdAt = entity.created_at ? new Date(entity.created_at * 1000) : new Date();

  const existing = await db.transaction.findFirst({
    where: { merchantId: merchant, paymentId: entity.id },
  });

  let customerId = existing?.customerId;
  if (!customerId) {
    const byEmail = await db.customer.findFirst({
      where: { merchantId: merchant, email },
    });
    if (byEmail) {
      customerId = byEmail.id;
    } else {
      const customer = await db.customer.create({
        data: {
          id: entity.customer_id || `rzp_cust_${entity.id}`,
          merchantId: merchant,
          name,
          email,
          phone,
          preferredPaymentMethod: method,
          lifetimeValuePaise: status === "SUCCESS" ? entity.amount : 0,
          transactionCount: 1,
          successfulPayments: status === "SUCCESS" ? 1 : 0,
          failedPayments: status === "FAILED" ? 1 : 0,
        },
      });
      customerId = customer.id;
    }
  }

  const orderId = entity.order_id || notes.order_id || `rzp_order_${entity.id}`;

  if (existing) {
    await db.transaction.update({
      where: { id: existing.id },
      data: {
        status,
        paymentMethod: method,
        failureReason,
        amountPaise: entity.amount,
        currency: entity.currency || "INR",
        orderId,
        updatedAt: new Date(),
      },
    });
    const attemptCount = await db.paymentAttempt.count({ where: { transactionId: existing.id } });
    await db.paymentAttempt.create({
      data: {
        transactionId: existing.id,
        attemptNumber: attemptCount + 1,
        status,
        paymentMethod: method,
        failureReason,
        timestamp: new Date(),
      },
    });
    return { transactionId: existing.id, customerId, created: false };
  }

  const txn = await db.transaction.create({
    data: {
      id: `rzp_${entity.id}`,
      merchantId: merchant,
      customerId,
      orderId,
      paymentId: entity.id,
      amountPaise: entity.amount,
      currency: entity.currency || "INR",
      status,
      paymentMethod: method,
      failureReason,
      createdAt,
      updatedAt: new Date(),
    },
  });

  await db.paymentAttempt.create({
    data: {
      transactionId: txn.id,
      attemptNumber: 1,
      status,
      paymentMethod: method,
      failureReason,
      timestamp: createdAt,
    },
  });

  return { transactionId: txn.id, customerId, created: true };
}
