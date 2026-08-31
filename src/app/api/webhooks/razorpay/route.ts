import { NextRequest, NextResponse } from "next/server";

import { getPrisma } from "@/lib/db";
import { getServerEnv, isRazorpayWebhookConfigured } from "@/lib/env";
import { verifyRazorpayWebhookSignature } from "@/lib/payment-provider/razorpay-signature";
import type { RazorpayPaymentEntity } from "@/lib/payment-provider/razorpay-normalize";
import { upsertRazorpayPayment } from "@/lib/payment-provider/razorpay-upsert";

export const dynamic = "force-dynamic";

interface RazorpayWebhookEvent {
  entity?: string;
  event?: string;
  payload?: {
    payment?: { entity?: RazorpayPaymentEntity };
  };
}

/**
 * Official webhook validation: HMAC-SHA256 of the raw body with the webhook secret,
 * compared to X-Razorpay-Signature. See https://razorpay.com/docs/webhooks/validate-test/
 */
export async function POST(request: NextRequest) {
  const rawBody = await request.text();
  if (!isRazorpayWebhookConfigured()) {
    return NextResponse.json(
      { ok: false, error: "Webhook secret is not configured. Event ignored." },
      { status: 503 },
    );
  }

  const signature = request.headers.get("x-razorpay-signature");
  const secret = getServerEnv().RAZORPAY_WEBHOOK_SECRET;
  if (!verifyRazorpayWebhookSignature(rawBody, signature, secret)) {
    return NextResponse.json({ ok: false, error: "Invalid webhook signature" }, { status: 401 });
  }

  let event: RazorpayWebhookEvent;
  try {
    event = JSON.parse(rawBody) as RazorpayWebhookEvent;
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid JSON" }, { status: 400 });
  }

  const payment = event.payload?.payment?.entity;
  const handled = ["payment.captured", "payment.failed", "payment.authorized"];
  if (!payment || !event.event || !handled.includes(event.event)) {
    return NextResponse.json({ ok: true, ignored: event.event ?? "unknown" });
  }

  const db = getPrisma();
  const upserted = await upsertRazorpayPayment(db, payment);
  await db.agentEvent.create({
    data: {
      merchantId: (await db.transaction.findUniqueOrThrow({ where: { id: upserted.transactionId } })).merchantId,
      type: event.event === "payment.captured" ? "RECOVERY_SUCCEEDED" : event.event === "payment.failed" ? "RECOVERY_FAILED" : "DETECTED",
      transactionId: upserted.transactionId,
      message: `Razorpay webhook ${event.event} for ${payment.id}.`,
      metadata: { event: event.event, paymentId: payment.id, created: upserted.created },
    },
  });

  return NextResponse.json({ ok: true, event: event.event, transactionId: upserted.transactionId });
}
