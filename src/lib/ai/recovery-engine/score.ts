import type { FailureReason, PaymentMethod } from "@/lib/types";
import { calculateRecoveryAmount } from "@/lib/utils/money";
import { SCORE_WEIGHTS, type ScoreFactor } from "./weights";
import type { FactorScore, RecoverySignals } from "./types";

const FAILURE_SCORE: Record<FailureReason, number> = {
  NETWORK_FAILURE: 88,
  GATEWAY_TIMEOUT: 84,
  BANK_DECLINE: 70,
  UPI_FAILURE: 64,
  INSUFFICIENT_FUNDS: 56,
  SUBSCRIPTION_FAILURE: 52,
  CHECKOUT_ABANDONED: 48,
  AUTHENTICATION_FAILURE: 38,
  CARD_EXPIRED: 18,
};

const METHOD_SCORE: Record<PaymentMethod, number> = {
  UPI: 82,
  CARD: 68,
  WALLET: 64,
  NETBANKING: 60,
};

export function calculateRecoveryScore(signals: RecoverySignals): { score: number; factors: FactorScore[] } {
  const factors: FactorScore[] = [
    factor("customerHistory", customerHistoryScore(signals)),
    factor("failureType", failureTypeScore(signals)),
    factor("retryHistory", retryHistoryScore(signals)),
    factor("paymentMethod", METHOD_SCORE[signals.paymentMethod]),
    factor("transactionValue", transactionValueScore(signals)),
    factor("timeSinceFailure", timeScore(signals.hoursSinceFailure)),
    factor("historicalRecoveryPattern", Math.round(signals.historicalRecoveryRate * 100)),
  ];
  const score = clamp(Math.round(factors.reduce((sum, f) => sum + f.contribution, 0)), 4, 97);
  return { score, factors };
}

export function calculateRecoveryProbability(score: number): number {
  // Heuristic — not a calibrated classifier.
  return clamp(score / 100, 0.04, 0.92);
}

export function estimateRecoverableRevenue(amountPaise: number, probability: number): number {
  return calculateRecoveryAmount(amountPaise, probability);
}

function factor(name: ScoreFactor, score: number): FactorScore {
  const bounded = clamp(score, 0, 100);
  const weight = SCORE_WEIGHTS[name];
  return {
    factor: name,
    weight,
    score: bounded,
    contribution: bounded * weight,
    note: factorNote(name, bounded),
  };
}

function customerHistoryScore(signals: RecoverySignals): number {
  const total = signals.successfulPayments + signals.failedPayments;
  if (total === 0) return 50;
  const ratio = signals.successfulPayments / total;
  const sampleBoost = Math.min(12, total); // more history → trust the ratio
  return clamp(ratio * 88 + sampleBoost, 8, 98);
}

function failureTypeScore(signals: RecoverySignals): number {
  if (!signals.failureReason) return 0;
  return FAILURE_SCORE[signals.failureReason];
}

function retryHistoryScore(signals: RecoverySignals): number {
  return clamp(100 - signals.retryCount * 28, 8, 100);
}

function transactionValueScore(signals: RecoverySignals): number {
  const rupees = signals.amountPaise / 100;
  if (rupees < 50) return 40;
  if (rupees <= 5_000) return 82;
  if (signals.customerAverageTicketPaise > 0 && signals.amountPaise > signals.customerAverageTicketPaise * 4) {
    return 46;
  }
  if (rupees <= 15_000) return 64;
  return 50;
}

function timeScore(hours: number): number {
  if (hours <= 6) return 92;
  if (hours <= 48) return 80;
  if (hours <= 24 * 7) return 62;
  if (hours <= 24 * 30) return 40;
  return 18;
}

function factorNote(name: ScoreFactor, score: number): string {
  switch (name) {
    case "customerHistory":
      return score >= 70 ? "Strong prior payment history" : score >= 40 ? "Mixed payment history" : "Weak payment history";
    case "failureType":
      return score >= 70 ? "Typically transient failure" : score >= 45 ? "Moderately recoverable failure" : "Hard failure type";
    case "retryHistory":
      return score >= 70 ? "Few prior retries" : "Already retried; diminishing odds";
    case "paymentMethod":
      return "Rail-specific recoverability";
    case "transactionValue":
      return score >= 70 ? "Ticket size in the recoverable band" : "Unusual or awkward ticket size";
    case "timeSinceFailure":
      return score >= 70 ? "Fresh failure window" : "Aging failure";
    case "historicalRecoveryPattern":
      return score >= 60 ? "Similar failures have recovered before" : "Similar failures rarely recover";
  }
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
