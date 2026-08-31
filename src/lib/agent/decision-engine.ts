import type { SimulationStrategy } from "@/lib/types";
import { toExecutableAction } from "@/lib/simulation/effects";
import type { StrategyComparison, StrategySimulation } from "@/lib/simulation/types";

export interface StrategyDecision {
  strategy: SimulationStrategy;
  executableAction: ReturnType<typeof toExecutableAction>;
  netRevenueImpactPaise: number;
  expectedRecoveryPaise: number;
  expectedRecoveryRate: number;
  confidence: number;
  reason: string;
  compared: number;
  winner: StrategySimulation;
}

export function decideStrategy(comparison: StrategyComparison): StrategyDecision {
  const profitable = [...comparison.results].sort((a, b) => b.netRevenueImpactPaise - a.netRevenueImpactPaise);
  const winner =
    profitable.find((row) => row.strategy !== "NO_ACTION" && row.netRevenueImpactPaise > 0) ??
    comparison.results.find((row) => row.strategy === "NO_ACTION") ??
    comparison.winner;

  const reason =
    winner.strategy === "NO_ACTION" || winner.netRevenueImpactPaise <= 0
      ? "No recovery strategy beat standing down after cost, risk, and policy constraints."
      : `Selected ${label(winner.strategy)} for the highest expected net revenue (${winner.netRevenueImpactPaise} paise).`;

  return {
    strategy: winner.strategy,
    executableAction: toExecutableAction(winner.strategy),
    netRevenueImpactPaise: winner.netRevenueImpactPaise,
    expectedRecoveryPaise: winner.expectedRecoveryPaise,
    expectedRecoveryRate: winner.expectedRecoveryRate,
    confidence: winner.confidence,
    reason,
    compared: comparison.results.length,
    winner,
  };
}

function label(strategy: SimulationStrategy): string {
  switch (strategy) {
    case "SMART_RETRY":
      return "Smart Retry";
    case "PAYMENT_LINK":
      return "Payment Link";
    case "PAYMENT_REMINDER":
      return "Payment Reminder";
    case "ALTERNATE_PAYMENT_METHOD":
      return "Alternate Payment Method";
    case "COMBINED_RECOVERY":
      return "Combined Recovery";
    case "ESCALATE":
      return "Escalate";
    case "NO_ACTION":
      return "No Action";
  }
}

export function strategyLabel(strategy: SimulationStrategy): string {
  return label(strategy);
}
