import type { Prisma, PrismaClient } from "@prisma/client";

import type {
  AgentLoopStage,
  AutopilotRunMode,
  MerchantPolicy,
  PolicyVerdict,
  RecoveryAction,
} from "@/lib/types";
import { AGENT_LOOP_STAGES, DEFAULT_MERCHANT_POLICY } from "@/lib/types";
import { formatINR, formatInrCompact } from "@/lib/utils/money";
import { computeRevenueTwin, resolveMerchantId } from "@/lib/revenue-twin/build";
import { persistAnalysis } from "@/lib/ai/recovery-engine/analyze";
import {
  compareStrategiesOnTargets,
  historicalActionRates,
  loadSimulationTargets,
  persistStrategySimulation,
} from "@/lib/simulation/engine";
import { predictionAccuracyFromTotals } from "@/lib/simulation/accuracy";
import { toExecutableAction } from "@/lib/simulation/effects";
import { decideStrategy, strategyLabel } from "./decision-engine";
import { executeApprovedAction, queueForApproval, type ExecutionOutcome } from "./action-executor";
import { learnFromOutcomes } from "./learning-engine";
import {
  canExecuteVerdict,
  countCustomerReminders,
  evaluateActionPolicy,
  loadMerchantPolicy,
  modeFromAutopilotStatus,
} from "./policy-engine";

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
  mode: AutopilotRunMode;
  selectedStrategy: RecoveryAction | "COMBINED_RECOVERY";
  detectedAtRiskPaise: number;
  predictedRecoveryPaise: number;
  recoveredPaise: number;
  policyCounts: { allow: number; approval: number; deny: number };
  outcomes: ExecutionOutcome[];
  eventIds: string[];
}

const COMPARE_STRATEGIES = [
  "SMART_RETRY",
  "PAYMENT_LINK",
  "PAYMENT_REMINDER",
  "ALTERNATE_PAYMENT_METHOD",
  "COMBINED_RECOVERY",
  "NO_ACTION",
] as const;

export async function runRevenueAgent(db: PrismaClient, context: AgentContext): Promise<AgentTickResult> {
  const merchantId = await resolveMerchantId(db, context.merchantId);
  const storedPolicy = await loadMerchantPolicy(db, merchantId);
  const policy: MerchantPolicy = {
    ...DEFAULT_MERCHANT_POLICY,
    ...storedPolicy,
    ...context.policy,
    allowedActions: context.policy?.allowedActions ?? storedPolicy.allowedActions,
  };
  const merchant = await db.merchant.findUniqueOrThrow({ where: { id: merchantId } });
  const mode =
    context.mode ??
    (policy.autopilotEnabled === false && !context.mode
      ? "ANALYSIS_ONLY"
      : modeFromAutopilotStatus(merchant.autopilotStatus));

  const steps: LoopStepResult[] = [];
  const eventIds: string[] = [];
  const actLimit = context.limit ?? 8;

  const record = async (
    type: "DETECTED" | "PREDICTED" | "SIMULATED" | "DECIDED" | "ACTED" | "MEASURED" | "LEARNED",
    message: string,
    extra?: Prisma.InputJsonObject,
  ) => {
    const event = await db.agentEvent.create({
      data: {
        merchantId,
        type,
        transactionId: context.transactionIds?.[0] ?? null,
        message,
        ...(extra ? { metadata: extra } : {}),
      },
    });
    eventIds.push(event.id);
    return event;
  };

  const twin = await computeRevenueTwin(db, merchantId);
  const detectedAtRiskPaise = twin.leakage.stillAtRiskPaise;
  await record("DETECTED", `Detected ${formatInrCompact(detectedAtRiskPaise)} revenue at risk.`, {
    atRiskPaise: detectedAtRiskPaise,
    recoverablePaise: twin.leakage.recoverableRevenuePaise,
  });
  steps.push({
    stage: "DETECT",
    ok: true,
    summary: `Detected ${formatInrCompact(detectedAtRiskPaise)} revenue at risk.`,
  });

  if (context.transactionIds?.length) {
    for (const id of context.transactionIds) {
      await persistAnalysis(db, id);
    }
  }

  const predictedPool = await db.recoveryOpportunity.findMany({
    where: {
      merchantId,
      status: { in: ["OPEN", "IN_PROGRESS"] },
      ...(context.transactionIds?.length ? { transactionId: { in: context.transactionIds } } : {}),
    },
    orderBy: { estimatedRecoveryPaise: "desc" },
    take: 40,
  });
  const predictedRecoveryPaise = predictedPool.reduce((sum, row) => sum + row.estimatedRecoveryPaise, 0);
  await record("PREDICTED", `Identified ${formatInrCompact(predictedRecoveryPaise)} recoverable revenue.`, {
    opportunities: predictedPool.length,
    predictedRecoveryPaise,
  });
  steps.push({
    stage: "PREDICT",
    ok: predictedPool.length > 0 || Boolean(context.transactionIds?.length),
    summary: `Identified ${formatInrCompact(predictedRecoveryPaise)} recoverable revenue across ${predictedPool.length} opportunities.`,
  });

  const candidateIds = predictedPool.map((row) => row.transactionId);
  const targets = await loadSimulationTargets(db, {
    merchantId,
    transactionIds: candidateIds.length ? candidateIds : context.transactionIds,
  });
  const rates = await historicalActionRates(db, merchantId);
  const comparison = compareStrategiesOnTargets(targets, rates, policy, [...COMPARE_STRATEGIES]);
  await persistStrategySimulation(db, comparison.winner);
  await record("SIMULATED", `Compared ${comparison.results.length} recovery strategies.`, {
    nets: Object.fromEntries(comparison.results.map((row) => [row.strategy, row.netRevenueImpactPaise])),
  });
  steps.push({
    stage: "SIMULATE",
    ok: true,
    summary: `Compared ${comparison.results.length} recovery strategies.`,
  });

  const decision = decideStrategy(comparison);
  await record("DECIDED", `Selected ${strategyLabel(decision.strategy)}.`, {
    strategy: decision.strategy,
    netRevenueImpactPaise: decision.netRevenueImpactPaise,
    expectedRecoveryPaise: decision.expectedRecoveryPaise,
  });
  if (predictedPool[0]) {
    await db.agentDecision.create({
      data: {
        opportunityId: predictedPool[0].id,
        stage: "DECIDE",
        selectedAction: decision.executableAction,
        policyAllowed: true,
        requiresApproval: mode !== "FULL_AUTOPILOT",
        confidence: decision.confidence,
        reasoning: decision.reason,
        toolTrace: {
          compared: decision.compared,
          nets: Object.fromEntries(comparison.results.map((row) => [row.strategy, row.netRevenueImpactPaise])),
        },
      },
    });
  }
  steps.push({ stage: "DECIDE", ok: true, summary: `Selected ${strategyLabel(decision.strategy)}.` });

  const executable = toExecutableAction(decision.strategy);
  const policyCounts = { allow: 0, approval: 0, deny: 0 };
  const gated: { transactionId: string; verdict: PolicyVerdict; reason: string; riskLevel: string; amountPaise: number; retryCount: number; probability: number }[] = [];

  for (const target of targets) {
    const remindersSent = await countCustomerReminders(db, target.customerId);
    const decisionPolicy = evaluateActionPolicy({
      policy,
      action: executable,
      amountPaise: target.amountPaise,
      retryCount: target.retryCount,
      recoveryProbability: target.recoveryProbability,
      remindersSent,
      riskLevel: target.riskLevel,
    });
    if (decisionPolicy.verdict === "ALLOW") policyCounts.allow += 1;
    else if (decisionPolicy.verdict === "REQUIRE_APPROVAL") policyCounts.approval += 1;
    else policyCounts.deny += 1;
    gated.push({
      transactionId: target.transactionId,
      verdict: decisionPolicy.verdict,
      reason: decisionPolicy.reason,
      riskLevel: target.riskLevel,
      amountPaise: target.amountPaise,
      retryCount: target.retryCount,
      probability: target.recoveryProbability,
    });
  }

  await record("DECIDED", `Policy approved ${policyCounts.allow} transactions.`, {
    ...policyCounts,
    type: "POLICY_CHECK",
  });
  steps.push({
    stage: "POLICY_CHECK",
    ok: true,
    summary: `Policy approved ${policyCounts.allow} transactions (${policyCounts.approval} need approval, ${policyCounts.deny} denied).`,
  });

  const outcomes: ExecutionOutcome[] = [];
  if (executable !== "NO_ACTION") {
    const toAct = gated.filter((row) => row.verdict !== "DENY").slice(0, actLimit);
    for (const row of toAct) {
      if (canExecuteVerdict(row.verdict, mode)) {
        const outcome = await executeApprovedAction(db, {
          merchantId,
          transactionId: row.transactionId,
          action: executable,
          reason: decision.reason,
          confidence: decision.confidence,
        });
        outcomes.push(outcome);
      } else if (row.verdict === "REQUIRE_APPROVAL" || mode === "APPROVAL_REQUIRED") {
        const outcome = await queueForApproval(db, {
          merchantId,
          transactionId: row.transactionId,
          action: executable,
          reason: row.reason,
          confidence: decision.confidence,
        });
        outcomes.push(outcome);
      }
    }
  }

  const recoveredPaise = outcomes.reduce((sum, row) => sum + row.recoveredAmountPaise, 0);
  const acted = outcomes.filter((row) => row.status === "SUCCEEDED" || row.status === "EXECUTED" || row.status === "FAILED").length;
  if (acted > 0) {
    await record("ACTED", `Recovered ${formatINR(recoveredPaise)}.`, {
      acted,
      recoveredPaise,
      strategy: executable,
    });
  }
  steps.push({
    stage: "ACT",
    ok: mode !== "ANALYSIS_ONLY",
    summary:
      mode === "ANALYSIS_ONLY"
        ? "Analysis only — no financial action executed."
        : `Acted on ${acted} transactions. Recovered ${formatINR(recoveredPaise)}.`,
  });

  const predictedForActed = decision.winner.projections
    .filter((row) => outcomes.some((o) => o.transactionId === row.transactionId))
    .reduce((sum, row) => sum + row.expectedRecoveryPaise, 0);
  const accuracy = predictionAccuracyFromTotals(predictedForActed, recoveredPaise);
  await record("MEASURED", `Measured recovery ${formatINR(recoveredPaise)} vs predicted ${formatINR(predictedForActed)}.`, {
    predictedRecovery: predictedForActed,
    actualRecovery: recoveredPaise,
    predictionAccuracy: accuracy,
    recoveryRate: outcomes.length
      ? recoveredPaise / Math.max(1, outcomes.reduce((sum, row) => sum + row.attemptedAmountPaise, 0))
      : 0,
  });
  steps.push({
    stage: "MEASURE",
    ok: true,
    summary: `Predicted ${formatINR(predictedForActed)} vs actual ${formatINR(recoveredPaise)} (accuracy ${(accuracy * 100).toFixed(1)}%).`,
  });

  const learned = await learnFromOutcomes(db, merchantId);
  await record("LEARNED", `Updated the Digital Revenue Twin from ${learned.samples} recovery outcomes.`, {
    byAction: learned.byAction,
    byFailure: learned.byFailure,
    predictionAccuracy: learned.predictionAccuracy,
  });
  steps.push({
    stage: "LEARN",
    ok: true,
    summary: `Learned from ${learned.samples} outcomes across ${learned.byAction.length} actions.`,
  });

  const missing = AGENT_LOOP_STAGES.filter((stage) => !steps.some((step) => step.stage === stage));
  for (const stage of missing) {
    steps.push({ stage, ok: false, summary: "skipped" });
  }

  return {
    ran: true,
    reason: decision.reason,
    steps: AGENT_LOOP_STAGES.map((stage) => steps.find((step) => step.stage === stage)!),
    mode,
    selectedStrategy: decision.strategy,
    detectedAtRiskPaise,
    predictedRecoveryPaise,
    recoveredPaise,
    policyCounts,
    outcomes,
    eventIds,
  };
}
