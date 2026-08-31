import "server-only";

import type { ActionType, FailureReason } from "@/lib/types";
import { DEFAULT_MERCHANT_POLICY } from "@/lib/types";
import { getPrisma } from "@/lib/db";
import { compareStrategies as compareWithClient, projectAction, simulateStrategy as simulateWithClient } from "./engine";
import type { SimulateStrategyInput } from "./types";

export type {
  SimulateStrategyInput,
  SimulationTarget,
  StrategySimulation,
  StrategyComparison,
  TransactionActionProjection,
  WhatIfQuestion,
  PredictionAccuracy,
} from "./types";
export {
  simulateStrategy,
  simulateTransactionAction,
  compareStrategies,
  simulateRecoveryPlan,
  calculateProjectedRevenue,
  calculateProjectedRecovery,
  calculateNetRevenueImpact,
  simulateStrategyOnTargets,
  compareStrategiesOnTargets,
  persistStrategySimulation,
  DEFAULT_STRATEGIES,
  projectAction,
} from "./engine";
export { answerWhatIf, runWhatIfSuite, WHAT_IF_QUESTIONS } from "./what-if";
export { measurePredictionAccuracy, predictionAccuracyFromTotals } from "./accuracy";

export interface InterventionSimulation {
  action: ActionType;
  predictedRecoveryProbability: number;
  predictedRecoveryPaise: number;
  customerFriction: "low" | "medium" | "high";
}

export interface SimulationInput {
  amountPaise: number;
  failureReason: string | null;
  retryCount: number;
  candidateActions: ActionType[];
}

/**
 * Counterfactual recovery simulator. Layer 1 contract; scoring is deterministic.
 */
export async function simulateInterventions(input: SimulationInput): Promise<InterventionSimulation[]> {
  return input.candidateActions.map((action) => {
    const projection = projectAction({
      amountPaise: input.amountPaise,
      failureReason: (input.failureReason as FailureReason | null) ?? null,
      baseProbability: 0.42,
      retryCount: input.retryCount,
      strategy: action,
      policy: DEFAULT_MERCHANT_POLICY,
    });
    return {
      action,
      predictedRecoveryProbability: projection.projectedProbability,
      predictedRecoveryPaise: projection.expectedRecoveryPaise,
      customerFriction: projection.customerImpact,
    };
  });
}

export async function simulateMerchantStrategy(input: SimulateStrategyInput) {
  return simulateWithClient(getPrisma(), input);
}

export async function compareMerchantStrategies(
  input: Omit<SimulateStrategyInput, "strategy"> & { strategies?: SimulateStrategyInput["strategy"][] },
) {
  return compareWithClient(getPrisma(), input);
}
