import "server-only";

import { getPaymentProviderMode, resolveProviderMode } from "@/lib/env";
import { MockPaymentProvider } from "./mock";
import { RazorpayPaymentProvider } from "./razorpay";
import type { PaymentProvider } from "./types";

export type {
  PaymentProvider,
  ProviderPayment,
  ProviderResult,
  TransactionRecord,
  CustomerRecord,
  RetryPaymentResult,
  PaymentLinkResult,
  IssuedPaymentLink,
} from "./types";
export { MockPaymentProvider } from "./mock";
export { RazorpayPaymentProvider } from "./razorpay";
export { verifyRazorpayWebhookSignature } from "./razorpay-signature";
export {
  mapRazorpayStatus,
  mapRazorpayMethod,
  mapRazorpayFailure,
  toProviderPaymentFromRazorpay,
  isRazorpayPaymentId,
} from "./razorpay-normalize";

let cached: PaymentProvider | null = null;

export function getPaymentProvider(): PaymentProvider {
  if (cached) return cached;
  cached = getPaymentProviderMode() === "razorpay" ? new RazorpayPaymentProvider() : new MockPaymentProvider();
  return cached;
}

export function resetPaymentProviderCache(): void {
  cached = null;
}

export function describeProvider() {
  const resolved = resolveProviderMode();
  const provider = getPaymentProvider();
  return {
    requested: resolved.requested,
    effective: resolved.effective,
    runtimeMode: provider.mode,
    razorpayConfigured: resolved.razorpayConfigured,
    webhookConfigured: resolved.webhookConfigured,
    fallbackReason: resolved.fallbackReason,
  };
}
