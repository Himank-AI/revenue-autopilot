import type { FailureReason, RecoveryAction } from "@/lib/types";
import { TEMPORARY_FAILURES } from "./weights";
import type { RecoverySignals } from "./types";

const TEMPORARY = new Set<string>(TEMPORARY_FAILURES);

export function recommendRecoveryAction(
  probability: number,
  signals: RecoverySignals,
): RecoveryAction {
  if (probability < 0.18) {
    return "NO_ACTION";
  }

  const unusualHighValue =
    signals.amountPaise >= 500_000 &&
    signals.customerAverageTicketPaise > 0 &&
    signals.amountPaise >= signals.customerAverageTicketPaise * 3;

  if (unusualHighValue && !TEMPORARY.has(signals.failureReason ?? "")) {
    return "ESCALATE";
  }

  if (signals.sameMethodFailureStreak >= 3) {
    return "ALTERNATE_PAYMENT_METHOD";
  }

  if (signals.failureReason === "CARD_EXPIRED") {
    return "ALTERNATE_PAYMENT_METHOD";
  }

  if (signals.abandonedCheckout || signals.failureReason === "CHECKOUT_ABANDONED") {
    return probability >= 0.45 ? "PAYMENT_LINK" : "PAYMENT_REMINDER";
  }

  if (signals.failureReason === "INSUFFICIENT_FUNDS") {
    return "PAYMENT_REMINDER";
  }

  if (probability >= 0.6 && TEMPORARY.has(signals.failureReason ?? "")) {
    return "SMART_RETRY";
  }

  if (probability >= 0.35) {
    return "PAYMENT_LINK";
  }

  return "NO_ACTION";
}

export function isTemporaryFailure(reason: FailureReason | null): boolean {
  return reason ? TEMPORARY.has(reason) : false;
}
