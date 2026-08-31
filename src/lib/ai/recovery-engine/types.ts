import type { FailureReason, PaymentMethod, RecoveryAction, RiskLevel } from "@/lib/types";
import type { ScoreFactor } from "./weights";

export interface RecoverySignals {
  amountPaise: number;
  failureReason: FailureReason | null;
  paymentMethod: PaymentMethod;
  successfulPayments: number;
  failedPayments: number;
  lifetimeValuePaise: number;
  retryCount: number;
  hoursSinceFailure: number;
  customerAverageTicketPaise: number;
  sameMethodFailureStreak: number;
  hasActiveSubscription: boolean;
  subscriptionPastDue: boolean;
  /** 0–1 win rate for this failure reason in past RecoveryResult rows. */
  historicalRecoveryRate: number;
  abandonedCheckout: boolean;
}

export interface FactorScore {
  factor: ScoreFactor;
  weight: number;
  score: number;
  contribution: number;
  note: string;
}

export interface RecoveryAnalysis {
  recoveryScore: number;
  heuristicRecoveryProbability: number;
  estimatedRecoverableAmountPaise: number;
  recommendedAction: RecoveryAction;
  riskLevel: RiskLevel;
  reasoning: string;
  factors: FactorScore[];
}

export interface PersistedAnalysis extends RecoveryAnalysis {
  transactionId: string;
  opportunityId: string;
}
