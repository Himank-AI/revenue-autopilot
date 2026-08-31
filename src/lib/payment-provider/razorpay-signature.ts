import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Official Razorpay webhook validation:
 * HMAC-SHA256(rawBody, webhookSecret) hex-encoded, compared to X-Razorpay-Signature.
 * Must use the raw body — never a re-serialized JSON object.
 * Signing key is the webhook secret, not RAZORPAY_KEY_SECRET.
 */
export function verifyRazorpayWebhookSignature(
  rawBody: string,
  signature: string | null,
  secret: string,
): boolean {
  if (!signature || !secret) return false;
  const expected = createHmac("sha256", secret).update(rawBody).digest("hex");
  const left = Buffer.from(expected, "utf8");
  const right = Buffer.from(signature, "utf8");
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}
