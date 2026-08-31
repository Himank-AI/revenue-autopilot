import "server-only";

import type { ActionType, AgentLoopStage, AutopilotRunMode, MerchantPolicy } from "@/lib/types";
import { AGENT_LOOP_STAGES } from "@/lib/types";
import { getPrisma } from "@/lib/db";
import { runRevenueAgent, type AgentContext as RuntimeContext, type AgentTickResult as RuntimeTick } from "./revenue-agent";

export { AGENT_LOOP_STAGES };
export { decideStrategy } from "./decision-engine";
export { evaluateActionPolicy, loadMerchantPolicy } from "./policy-engine";
export { executeApprovedAction } from "./action-executor";
export { learnFromOutcomes } from "./learning-engine";
export { runRevenueAgent } from "./revenue-agent";

export interface AgentContext {
  merchantId: string;
  policy: MerchantPolicy;
  mode?: AutopilotRunMode;
  limit?: number;
  transactionIds?: string[];
}

export interface LoopStepResult {
  stage: AgentLoopStage;
  ok: boolean;
  summary: string;
}

export interface AgentTickResult {
  ran: boolean;
  reason: string;
  steps: LoopStepResult[];
}

/**
 * Autonomous recovery employee. Runs DETECT → PREDICT → SIMULATE → DECIDE → POLICY CHECK → ACT → MEASURE → LEARN.
 */
export async function tickAgent(context: AgentContext): Promise<AgentTickResult> {
  const result: RuntimeTick = await runRevenueAgent(getPrisma(), context as RuntimeContext);
  return {
    ran: result.ran,
    reason: result.reason,
    steps: result.steps,
  };
}

export function isActionAllowed(policy: MerchantPolicy, action: ActionType): boolean {
  return policy.allowedActions.includes(action);
}
