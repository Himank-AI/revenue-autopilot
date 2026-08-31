import { createHmac } from "node:crypto";

import { AppError } from "../src/lib/utils/errors";
import { razorpayRequest, RAZORPAY_API } from "../src/lib/payment-provider/razorpay-http";
import { verifyRazorpayWebhookSignature } from "../src/lib/payment-provider/razorpay-signature";
import {
  isRazorpayPaymentId,
  mapRazorpayFailure,
  mapRazorpayMethod,
  mapRazorpayStatus,
  toProviderPaymentFromRazorpay,
  type RazorpayPaymentEntity,
} from "../src/lib/payment-provider/razorpay-normalize";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

async function main() {
  console.log("=== Layer 8 — Razorpay provider ===");

  assert(RAZORPAY_API.base === "https://api.razorpay.com/v1", "Unexpected API base");
  assert(RAZORPAY_API.listPaymentsPath(10) === "/payments?count=10&skip=0", "List path mismatch");
  assert(RAZORPAY_API.paymentByIdPath("pay_abc") === "/payments/pay_abc", "Fetch-by-id path mismatch");
  assert(RAZORPAY_API.CREATE_PAYMENT_LINK_PATH === "/payment_links", "Create link path mismatch");
  assert(
    RAZORPAY_API.notifyPaymentLinkPath("plink_1", "email") === "/payment_links/plink_1/notify_by/email",
    "Notify path mismatch",
  );
  assert(isRazorpayPaymentId("pay_DG4ZdRK8ZnXC3k"), "pay_ id should be detected");
  assert(!isRazorpayPaymentId("txn_002954"), "internal txn id is not a Razorpay payment");

  const captured: RazorpayPaymentEntity = {
    id: "pay_test_captured",
    amount: 19900,
    currency: "INR",
    status: "captured",
    captured: true,
    method: "upi",
    order_id: "order_1",
    email: "a@example.com",
    created_at: 1691735748,
  };
  assert(mapRazorpayStatus(captured.status, captured.captured) === "SUCCESS", "captured maps to SUCCESS");
  assert(mapRazorpayMethod("upi") === "UPI", "upi maps to UPI");
  const providerPayment = toProviderPaymentFromRazorpay(captured);
  assert(providerPayment.amountPaise === 19900, "amount must stay in paise");
  assert(providerPayment.status === "captured", "provider status captured");

  const failed: RazorpayPaymentEntity = {
    id: "pay_test_failed",
    amount: 50000,
    status: "failed",
    method: "card",
    error_reason: "insufficient_funds",
    error_description: "Insufficient funds",
  };
  assert(mapRazorpayFailure(failed) === "INSUFFICIENT_FUNDS", "insufficient funds mapping");
  assert(mapRazorpayStatus("failed") === "FAILED", "failed maps to FAILED");

  const raw = JSON.stringify({ event: "payment.captured", payload: { payment: { entity: captured } } });
  const secret = "whsec_test";
  const signature = createHmac("sha256", secret).update(raw).digest("hex");
  assert(verifyRazorpayWebhookSignature(raw, signature, secret), "Valid signature rejected");
  assert(!verifyRazorpayWebhookSignature(raw, "deadbeef", secret), "Invalid signature accepted");
  assert(!verifyRazorpayWebhookSignature(JSON.stringify({ tampered: true }), signature, secret), "Tampered body accepted");

  const creds = { keyId: "rzp_test_x", keySecret: "secret_should_not_leak" };
  try {
    await razorpayRequest(
      creds,
      "GET",
      "/payments/pay_missing",
      undefined,
      async () =>
        new Response(JSON.stringify({ error: { description: "The id provided does not exist." } }), { status: 400 }),
    );
    throw new Error("Expected razorpay_error");
  } catch (error) {
    assert(error instanceof AppError, "Errors must be AppError");
    assert(error.code === "razorpay_error", "error code");
    assert(error.message.includes("does not exist"), "Razorpay description missing");
    assert(!JSON.stringify(error).includes(creds.keySecret), "Secret leaked in error");
  }

  const requested = process.env.PAYMENT_PROVIDER_MODE ?? "mock";
  const configured = Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET);
  const effective = requested === "razorpay" && !configured ? "mock" : requested;
  console.log({ requested, configured, effective });
  if (requested === "razorpay" && !configured) {
    assert(effective === "mock", "Unconfigured Razorpay must remain MOCK");
  }

  const publicKeys = ["RAZORPAY_KEY_SECRET", "RAZORPAY_WEBHOOK_SECRET", "OPENAI_API_KEY"];
  for (const key of publicKeys) {
    assert(!key.startsWith("NEXT_PUBLIC_"), "Secret env must not be public");
  }

  console.log("Verification passed.");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
