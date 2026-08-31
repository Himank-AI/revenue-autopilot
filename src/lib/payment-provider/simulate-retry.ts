import type { FailureReason } from "@/lib/types";
import { hashToUnit } from "@/lib/domain/rng";

const RETRY_BASE: Record<FailureReason, number> = {
  NETWORK_FAILURE: 0.78,
  GATEWAY_TIMEOUT: 0.72,
  BANK_DECLINE: 0.58,
  UPI_FAILURE: 0.5,
  INSUFFICIENT_FUNDS: 0.4,
  SUBSCRIPTION_FAILURE: 0.4,
  CHECKOUT_ABANDONED: 0.22,
  AUTHENTICATION_FAILURE: 0.28,
  CARD_EXPIRED: 0.1,
};

export function retrySuccessProbability(params: {
  failureReason: FailureReason | null;
  attemptNumber: number;
  successfulPayments: number;
  failedPayments: number;
}): number {
  const total = params.successfulPayments + params.failedPayments;
  const successRate = total === 0 ? 0.5 : params.successfulPayments / total;
  const base = params.failureReason ? RETRY_BASE[params.failureReason] : 0.3;
  const decay = Math.pow(0.72, Math.max(0, params.attemptNumber - 1));
  const historyBoost = 0.12 * successRate;
  return clamp(base * decay + historyBoost, 0.04, 0.92);
}

export function simulateRetryOutcome(seed: string, probability: number): boolean {
  return hashToUnit(seed) < probability;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
