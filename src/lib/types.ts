export type ActionType =
  | "SMART_RETRY"
  | "PAYMENT_LINK"
  | "PAYMENT_REMINDER"
  | "ALTERNATE_PAYMENT_METHOD"
  | "ESCALATE"
  | "NO_ACTION";

export type RecoveryAction = ActionType;

export type TransactionStatus =
  | "PENDING"
  | "SUCCESS"
  | "FAILED"
  | "ABANDONED"
  | "REFUNDED";

/** @deprecated Layer 1 alias — prefer TransactionStatus */
export type PaymentStatus = TransactionStatus | "captured" | "failed" | "pending_recovery" | "recovered" | "escalated";

export type PaymentMethod = "UPI" | "CARD" | "NETBANKING" | "WALLET";

export type FailureReason =
  | "INSUFFICIENT_FUNDS"
  | "BANK_DECLINE"
  | "NETWORK_FAILURE"
  | "GATEWAY_TIMEOUT"
  | "CARD_EXPIRED"
  | "AUTHENTICATION_FAILURE"
  | "UPI_FAILURE"
  | "CHECKOUT_ABANDONED"
  | "SUBSCRIPTION_FAILURE";

export type RiskLevel = "LOW" | "MEDIUM" | "HIGH";

export type RecoveryOpportunityStatus = "OPEN" | "IN_PROGRESS" | "RECOVERED" | "CLOSED" | "EXHAUSTED";

export type AIActionStatus = "PENDING" | "EXECUTED" | "SUCCEEDED" | "FAILED" | "SKIPPED";

export type AgentEventType =
  | "DETECTED"
  | "PREDICTED"
  | "SIMULATED"
  | "DECIDED"
  | "ACTED"
  | "MEASURED"
  | "LEARNED"
  | "RETRY_ATTEMPTED"
  | "PAYMENT_LINK_CREATED"
  | "RECOVERY_SUCCEEDED"
  | "RECOVERY_FAILED";

export type SubscriptionStatus = "ACTIVE" | "PAST_DUE" | "PAUSED" | "CANCELLED" | "EXPIRED";

export type CheckoutEventType =
  | "CHECKOUT_STARTED"
  | "PAYMENT_STARTED"
  | "PAYMENT_FAILED"
  | "CHECKOUT_ABANDONED"
  | "PAYMENT_SUCCESS";

export type AutopilotStatus = "OFF" | "ANALYSIS" | "APPROVAL" | "FULL";

export type CustomerSegment =
  | "HIGH_VALUE"
  | "HIGH_RECOVERY_PROBABILITY"
  | "REPEATED_FAILURE"
  | "SUBSCRIPTION"
  | "CHECKOUT_ABANDONER"
  | "LOW_RECOVERY";

export const CUSTOMER_SEGMENTS: readonly CustomerSegment[] = [
  "HIGH_VALUE",
  "HIGH_RECOVERY_PROBABILITY",
  "REPEATED_FAILURE",
  "SUBSCRIPTION",
  "CHECKOUT_ABANDONER",
  "LOW_RECOVERY",
] as const;

export type AutopilotMode = "full" | "approval" | "analysis";

export type AutopilotRunMode = "FULL_AUTOPILOT" | "APPROVAL_REQUIRED" | "ANALYSIS_ONLY";

export type PolicyVerdict = "ALLOW" | "REQUIRE_APPROVAL" | "DENY";

export type SimulationStrategy =
  | RecoveryAction
  | "COMBINED_RECOVERY";

export type AgentLoopStage =
  | "DETECT"
  | "PREDICT"
  | "SIMULATE"
  | "DECIDE"
  | "POLICY_CHECK"
  | "ACT"
  | "MEASURE"
  | "LEARN";

export const AGENT_LOOP_STAGES: readonly AgentLoopStage[] = [
  "DETECT",
  "PREDICT",
  "SIMULATE",
  "DECIDE",
  "POLICY_CHECK",
  "ACT",
  "MEASURE",
  "LEARN",
] as const;

export const RECOVERY_ACTIONS: readonly RecoveryAction[] = [
  "SMART_RETRY",
  "PAYMENT_LINK",
  "PAYMENT_REMINDER",
  "ALTERNATE_PAYMENT_METHOD",
  "ESCALATE",
  "NO_ACTION",
] as const;

export const TRANSACTION_STATUSES: readonly TransactionStatus[] = [
  "PENDING",
  "SUCCESS",
  "FAILED",
  "ABANDONED",
  "REFUNDED",
] as const;

export const PAYMENT_METHODS: readonly PaymentMethod[] = ["UPI", "CARD", "NETBANKING", "WALLET"] as const;

export const FAILURE_REASONS: readonly FailureReason[] = [
  "INSUFFICIENT_FUNDS",
  "BANK_DECLINE",
  "NETWORK_FAILURE",
  "GATEWAY_TIMEOUT",
  "CARD_EXPIRED",
  "AUTHENTICATION_FAILURE",
  "UPI_FAILURE",
  "CHECKOUT_ABANDONED",
  "SUBSCRIPTION_FAILURE",
] as const;

export interface Money {
  paise: number;
  currency: string;
}

export interface MerchantPolicy {
  minAmountPaise: number;
  maxRetryAttempts: number;
  minRecoveryProbability: number;
  highValueApprovalPaise: number;
  requireApprovalHighValue: boolean;
  maxRemindersPerCustomer: number;
  allowedActions: RecoveryAction[];
  autopilotEnabled: boolean;
  autopilotMode: AutopilotMode;
  maxTransactionAmountPaise: number;
}

export const DEFAULT_MERCHANT_POLICY: MerchantPolicy = {
  minAmountPaise: 0,
  maxRetryAttempts: 3,
  minRecoveryProbability: 0.35,
  highValueApprovalPaise: 500_000,
  requireApprovalHighValue: true,
  maxRemindersPerCustomer: 2,
  allowedActions: [...RECOVERY_ACTIONS],
  autopilotEnabled: false,
  autopilotMode: "approval",
  maxTransactionAmountPaise: 2_500_000,
};
