import type { FailureReason, PaymentMethod, RecoveryAction, RiskLevel } from "@/lib/types";
import { calculateRecoveryAmount } from "@/lib/utils/money";

const FAILURE_BASE_SCORE: Record<FailureReason, number> = {
  NETWORK_FAILURE: 82,
  GATEWAY_TIMEOUT: 78,
  BANK_DECLINE: 64,
  UPI_FAILURE: 58,
  INSUFFICIENT_FUNDS: 52,
  SUBSCRIPTION_FAILURE: 48,
  CHECKOUT_ABANDONED: 44,
  AUTHENTICATION_FAILURE: 36,
  CARD_EXPIRED: 22,
};

const FAILURE_ACTION: Record<FailureReason, RecoveryAction> = {
  NETWORK_FAILURE: "SMART_RETRY",
  GATEWAY_TIMEOUT: "SMART_RETRY",
  BANK_DECLINE: "SMART_RETRY",
  UPI_FAILURE: "SMART_RETRY",
  INSUFFICIENT_FUNDS: "PAYMENT_REMINDER",
  SUBSCRIPTION_FAILURE: "SMART_RETRY",
  CHECKOUT_ABANDONED: "PAYMENT_LINK",
  AUTHENTICATION_FAILURE: "PAYMENT_LINK",
  CARD_EXPIRED: "ALTERNATE_PAYMENT_METHOD",
};

export interface RecoverySignals {
  failureReason: FailureReason | null;
  paymentMethod: PaymentMethod;
  successfulPayments: number;
  failedPayments: number;
  lifetimeValuePaise: number;
  amountPaise: number;
  attemptCount: number;
}

export interface RecoveryScorecard {
  recoveryScore: number;
  recoveryProbability: number;
  estimatedRecoverableAmountPaise: number;
  recommendedAction: RecoveryAction | null;
  riskLevel: RiskLevel;
  reasoning: string;
  priority: number;
}

export function scoreRecovery(signals: RecoverySignals): RecoveryScorecard {
  const total = signals.successfulPayments + signals.failedPayments;
  const successRate = total === 0 ? 0.5 : signals.successfulPayments / total;

  if (!signals.failureReason) {
    return {
      recoveryScore: 0,
      recoveryProbability: 0,
      estimatedRecoverableAmountPaise: 0,
      recommendedAction: null,
      riskLevel: "LOW",
      reasoning: "Payment captured — no recovery needed.",
      priority: 0,
    };
  }

  const base = FAILURE_BASE_SCORE[signals.failureReason];
  const historyBoost = Math.round(successRate * 18);
  const valueBoost = signals.lifetimeValuePaise >= 50_000_00 ? 8 : signals.amountPaise >= 5_000_00 ? 5 : 0;
  const attemptPenalty = Math.min(30, Math.max(0, signals.attemptCount - 1) * 10);
  const recoveryScore = clamp(base + historyBoost + valueBoost - attemptPenalty, 4, 97);
  const recoveryProbability = recoveryScore / 100;
  const recommendedAction = FAILURE_ACTION[signals.failureReason];
  const estimatedRecoverableAmountPaise = calculateRecoveryAmount(signals.amountPaise, recoveryProbability);

  const riskLevel: RiskLevel =
    recoveryScore >= 70 ? "LOW" : recoveryScore >= 40 ? "MEDIUM" : "HIGH";

  const reasoning = buildReasoning(signals, successRate, recommendedAction, recoveryScore);

  return {
    recoveryScore,
    recoveryProbability,
    estimatedRecoverableAmountPaise,
    recommendedAction,
    riskLevel,
    reasoning,
    priority: recoveryScore,
  };
}

function buildReasoning(
  signals: RecoverySignals,
  successRate: number,
  action: RecoveryAction,
  score: number,
): string {
  const reason = (signals.failureReason ?? "UNKNOWN").replaceAll("_", " ").toLowerCase();
  const hist = `${Math.round(successRate * 100)}% historical success`;
  return `Score ${score}: ${reason} on ${signals.paymentMethod}. Customer ${hist}. Recommended ${action}.`;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
