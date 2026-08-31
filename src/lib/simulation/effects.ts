import type { FailureReason, RecoveryAction, SimulationStrategy } from "@/lib/types";

/**
 * Strategy fit vs failure type. Deterministic — not sampled.
 * 1.0 = this action is the natural match; below 1.0 = weaker counterfactual.
 */
const FIT: Record<Exclude<SimulationStrategy, "NO_ACTION" | "ESCALATE">, Partial<Record<FailureReason, number>>> = {
  SMART_RETRY: {
    NETWORK_FAILURE: 1.05,
    GATEWAY_TIMEOUT: 1.02,
    BANK_DECLINE: 0.95,
    UPI_FAILURE: 0.9,
    INSUFFICIENT_FUNDS: 0.55,
    SUBSCRIPTION_FAILURE: 0.72,
    CHECKOUT_ABANDONED: 0.35,
    AUTHENTICATION_FAILURE: 0.42,
    CARD_EXPIRED: 0.18,
  },
  PAYMENT_LINK: {
    NETWORK_FAILURE: 0.72,
    GATEWAY_TIMEOUT: 0.7,
    BANK_DECLINE: 0.68,
    UPI_FAILURE: 0.8,
    INSUFFICIENT_FUNDS: 0.7,
    SUBSCRIPTION_FAILURE: 0.65,
    CHECKOUT_ABANDONED: 1.08,
    AUTHENTICATION_FAILURE: 0.92,
    CARD_EXPIRED: 0.55,
  },
  PAYMENT_REMINDER: {
    NETWORK_FAILURE: 0.4,
    GATEWAY_TIMEOUT: 0.38,
    BANK_DECLINE: 0.48,
    UPI_FAILURE: 0.5,
    INSUFFICIENT_FUNDS: 0.88,
    SUBSCRIPTION_FAILURE: 0.7,
    CHECKOUT_ABANDONED: 0.82,
    AUTHENTICATION_FAILURE: 0.6,
    CARD_EXPIRED: 0.45,
  },
  ALTERNATE_PAYMENT_METHOD: {
    NETWORK_FAILURE: 0.55,
    GATEWAY_TIMEOUT: 0.52,
    BANK_DECLINE: 0.6,
    UPI_FAILURE: 0.75,
    INSUFFICIENT_FUNDS: 0.62,
    SUBSCRIPTION_FAILURE: 0.58,
    CHECKOUT_ABANDONED: 0.5,
    AUTHENTICATION_FAILURE: 0.7,
    CARD_EXPIRED: 1.12,
  },
  COMBINED_RECOVERY: {
    NETWORK_FAILURE: 1.12,
    GATEWAY_TIMEOUT: 1.08,
    BANK_DECLINE: 1.0,
    UPI_FAILURE: 1.05,
    INSUFFICIENT_FUNDS: 0.8,
    SUBSCRIPTION_FAILURE: 0.85,
    CHECKOUT_ABANDONED: 1.0,
    AUTHENTICATION_FAILURE: 0.88,
    CARD_EXPIRED: 0.95,
  },
};

export type CustomerFriction = "low" | "medium" | "high";

export function strategyFit(strategy: SimulationStrategy, reason: FailureReason | null): number {
  if (strategy === "NO_ACTION" || strategy === "ESCALATE") return 0;
  if (!reason) return 0.4;
  return FIT[strategy][reason] ?? 0.5;
}

export function actionCostPaise(strategy: SimulationStrategy, amountPaise: number): number {
  switch (strategy) {
    case "NO_ACTION":
      return 0;
    case "ESCALATE":
      return 0;
    case "SMART_RETRY":
      return Math.max(50, Math.round(amountPaise * 0.002));
    case "PAYMENT_REMINDER":
      return 80;
    case "PAYMENT_LINK":
      return 150;
    case "ALTERNATE_PAYMENT_METHOD":
      return 120;
    case "COMBINED_RECOVERY":
      return 230;
  }
}

export function frictionFor(strategy: SimulationStrategy, reason: FailureReason | null): CustomerFriction {
  if (strategy === "NO_ACTION") return "low";
  if (strategy === "SMART_RETRY" && (reason === "CARD_EXPIRED" || reason === "AUTHENTICATION_FAILURE")) {
    return "high";
  }
  if (strategy === "COMBINED_RECOVERY" || strategy === "PAYMENT_REMINDER") return "medium";
  if (strategy === "ESCALATE") return "low";
  return "low";
}

export function riskImpactScore(friction: CustomerFriction, strategy: SimulationStrategy): number {
  if (strategy === "NO_ACTION") return 0;
  if (friction === "high") return 0.35;
  if (friction === "medium") return 0.15;
  return 0.05;
}

export function toExecutableAction(strategy: SimulationStrategy): RecoveryAction {
  if (strategy === "COMBINED_RECOVERY") return "SMART_RETRY";
  return strategy;
}
