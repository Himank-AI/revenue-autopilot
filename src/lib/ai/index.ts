import "server-only";

import { isLlmConfigured } from "@/lib/env";

export { SCORE_WEIGHTS } from "./recovery-engine/weights";
export {
  calculateRecoveryScore,
  calculateRecoveryProbability,
  estimateRecoverableRevenue,
} from "./recovery-engine/score";
export { recommendRecoveryAction } from "./recovery-engine/actions";
export { generateRecoveryReasoning } from "./recovery-engine/reasoning";
export {
  analyzeTransaction,
  analyzeTransactions,
  analyzeAllRecoverableTransactions,
  analyzeSignals,
} from "./recovery-engine";
export type { RecoveryAnalysis, RecoverySignals } from "./recovery-engine/types";

export interface LlmStatus {
  enabled: boolean;
  provider: "openai" | "none";
}

export function getLlmStatus(): LlmStatus {
  return {
    enabled: isLlmConfigured(),
    provider: isLlmConfigured() ? "openai" : "none",
  };
}

/**
 * Planner entry point for later layers.
 * Layer 1 does not call the model — heuristic policy remains the default planner
 * until the agent layer is implemented.
 */
export async function planWithLlm(prompt: string): Promise<never> {
  throw new Error(`LLM planning is not implemented in Layer 1 (prompt length ${prompt.length}).`);
}
