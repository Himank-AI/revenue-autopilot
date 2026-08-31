import type { PrismaClient } from "@prisma/client";

import type { FailureReason, MerchantPolicy, SimulationStrategy } from "@/lib/types";
import { DEFAULT_MERCHANT_POLICY } from "@/lib/types";
import { calculateRecoveryAmount, calculateRecoveryRate } from "@/lib/utils/money";
import { resolveMerchantId } from "@/lib/revenue-twin/build";
import {
  actionCostPaise,
  frictionFor,
  riskImpactScore,
  strategyFit,
  toExecutableAction,
  type CustomerFriction,
} from "./effects";
import type {
  SimulateStrategyInput,
  SimulationTarget,
  StrategyComparison,
  StrategySimulation,
  TransactionActionProjection,
} from "./types";

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function isProjectedAllowed(
  policy: MerchantPolicy,
  action: ReturnType<typeof toExecutableAction>,
  amountPaise: number,
  recoveryProbability: number,
  retryCount: number,
  riskLevel: string,
): boolean {
  if (action === "NO_ACTION") return true;
  if (!policy.allowedActions.includes(action)) return false;
  if (amountPaise < policy.minAmountPaise) return false;
  if (amountPaise > policy.maxTransactionAmountPaise && action !== "ESCALATE") return false;
  if (action === "SMART_RETRY" && retryCount >= policy.maxRetryAttempts) return false;
  if (recoveryProbability < policy.minRecoveryProbability && action !== "ESCALATE") return false;
  if (riskLevel === "HIGH" && action !== "ESCALATE") return false;
  return true;
}

export function projectAction(params: {
  amountPaise: number;
  failureReason: FailureReason | null;
  baseProbability: number;
  retryCount: number;
  strategy: SimulationStrategy;
  historicalActionRate?: number;
  policy?: MerchantPolicy;
  transactionId?: string;
  riskLevel?: string;
}): TransactionActionProjection {
  const policy = params.policy ?? DEFAULT_MERCHANT_POLICY;
  const executable = toExecutableAction(params.strategy);
  const riskLevel = params.riskLevel ?? "MEDIUM";

  if (params.strategy === "NO_ACTION") {
    return {
      transactionId: params.transactionId ?? "",
      strategy: params.strategy,
      executableAction: "NO_ACTION",
      baseProbability: params.baseProbability,
      projectedProbability: 0,
      expectedRecoveryPaise: 0,
      estimatedCostPaise: 0,
      riskImpact: 0,
      customerImpact: "low",
      netRevenueImpactPaise: 0,
      policyAllowed: true,
    };
  }

  if (params.strategy === "ESCALATE") {
    const policyAllowed = isProjectedAllowed(
      policy,
      "ESCALATE",
      params.amountPaise,
      params.baseProbability,
      params.retryCount,
      riskLevel,
    );
    return {
      transactionId: params.transactionId ?? "",
      strategy: params.strategy,
      executableAction: "ESCALATE",
      baseProbability: params.baseProbability,
      projectedProbability: 0,
      expectedRecoveryPaise: 0,
      estimatedCostPaise: 0,
      riskImpact: 0.08,
      customerImpact: "low",
      netRevenueImpactPaise: 0,
      policyAllowed,
    };
  }

  const retryPenalty = Math.pow(0.86, Math.max(0, params.retryCount));
  const fit = strategyFit(params.strategy, params.failureReason);
  const historical = params.historicalActionRate ?? params.baseProbability;
  let projected = params.baseProbability * fit * retryPenalty * 0.7 + historical * 0.3;

  if (params.strategy === "COMBINED_RECOVERY") {
    const retryP = clamp(
      params.baseProbability * strategyFit("SMART_RETRY", params.failureReason) * retryPenalty,
      0.02,
      0.92,
    );
    const altP = clamp(
      params.baseProbability * strategyFit("ALTERNATE_PAYMENT_METHOD", params.failureReason),
      0.02,
      0.92,
    );
    projected = 1 - (1 - retryP) * (1 - altP * 0.65);
  }

  projected = clamp(projected, 0.02, 0.92);
  const expectedRecoveryPaise = calculateRecoveryAmount(params.amountPaise, projected);
  const estimatedCostPaise = actionCostPaise(params.strategy, params.amountPaise);
  const customerImpact = frictionFor(params.strategy, params.failureReason);
  const riskImpact = riskImpactScore(customerImpact, params.strategy);
  const riskPenalty = Math.round(params.amountPaise * riskImpact * 0.015);
  const policyAllowed = isProjectedAllowed(
    policy,
    executable,
    params.amountPaise,
    params.baseProbability,
    params.retryCount,
    riskLevel,
  );

  return {
    transactionId: params.transactionId ?? "",
    strategy: params.strategy,
    executableAction: executable,
    baseProbability: params.baseProbability,
    projectedProbability: projected,
    expectedRecoveryPaise: policyAllowed ? expectedRecoveryPaise : 0,
    estimatedCostPaise: policyAllowed ? estimatedCostPaise : 0,
    riskImpact,
    customerImpact,
    netRevenueImpactPaise: policyAllowed ? expectedRecoveryPaise - estimatedCostPaise - riskPenalty : 0,
    policyAllowed,
  };
}

export function simulateTransactionAction(
  target: SimulationTarget,
  strategy: SimulationStrategy,
  historicalActionRate?: number,
  policy?: MerchantPolicy,
): TransactionActionProjection {
  return projectAction({
    amountPaise: target.amountPaise,
    failureReason: target.failureReason,
    baseProbability: target.recoveryProbability,
    retryCount: target.retryCount,
    strategy,
    historicalActionRate,
    policy,
    transactionId: target.transactionId,
    riskLevel: target.riskLevel,
  });
}

function frictionFromAverage(projections: TransactionActionProjection[]): CustomerFriction {
  const score = { low: 0, medium: 1, high: 2 } as const;
  if (projections.length === 0) return "low";
  const avg = projections.reduce((sum, row) => sum + score[row.customerImpact], 0) / projections.length;
  if (avg >= 1.5) return "high";
  if (avg >= 0.6) return "medium";
  return "low";
}

export function aggregateProjections(
  strategy: SimulationStrategy,
  targets: SimulationTarget[],
  projections: TransactionActionProjection[],
  historicalN = 0,
): StrategySimulation {
  const counted = strategy === "NO_ACTION" ? projections : projections.filter((row) => row.policyAllowed);
  const skipped = projections.filter((row) => !row.policyAllowed).length;
  const atRiskPaise = targets.reduce((sum, row) => sum + row.amountPaise, 0);
  const expectedRecoveryPaise = counted.reduce((sum, row) => sum + row.expectedRecoveryPaise, 0);
  const estimatedCostPaise = counted.reduce((sum, row) => sum + row.estimatedCostPaise, 0);
  const netRevenueImpactPaise = counted.reduce((sum, row) => sum + row.netRevenueImpactPaise, 0);
  const riskImpact = counted.length
    ? counted.reduce((sum, row) => sum + row.riskImpact, 0) / counted.length
    : 0;

  return {
    strategy,
    transactionsAffected: counted.length,
    transactionsSkippedByPolicy: skipped,
    revenueAtRiskPaise: atRiskPaise,
    expectedRecoveryPaise,
    expectedRecoveryRate: calculateRecoveryRate(expectedRecoveryPaise, atRiskPaise),
    estimatedCostPaise,
    riskImpact,
    customerImpact: frictionFromAverage(counted),
    netRevenueImpactPaise,
    confidence: clamp(0.48 + 0.4 * (1 - 1 / (1 + historicalN / 40)), 0.48, 0.9),
    projections,
  };
}

export function simulateStrategyOnTargets(
  targets: SimulationTarget[],
  strategy: SimulationStrategy,
  historical?: { rate: number; n: number },
  policy?: MerchantPolicy,
): StrategySimulation {
  const executable = toExecutableAction(strategy);
  const rate = historical?.rate;
  const projections = targets.map((target) =>
    simulateTransactionAction(target, strategy, executable === "NO_ACTION" ? undefined : rate, policy),
  );
  return aggregateProjections(strategy, targets, projections, historical?.n ?? 0);
}

export async function loadSimulationTargets(
  db: PrismaClient,
  input: Omit<SimulateStrategyInput, "strategy">,
): Promise<SimulationTarget[]> {
  const merchantId = await resolveMerchantId(db, input.merchantId);
  const rows = await db.transaction.findMany({
    where: {
      merchantId,
      status: { in: ["FAILED", "ABANDONED", "PENDING"] },
      ...(input.transactionIds?.length ? { id: { in: input.transactionIds } } : {}),
      ...(input.from || input.to
        ? {
            createdAt: {
              ...(input.from ? { gte: input.from } : {}),
              ...(input.to ? { lte: input.to } : {}),
            },
          }
        : {}),
    },
    include: {
      customer: { select: { lifetimeValuePaise: true } },
      attempts: { select: { id: true } },
    },
    take: 2000,
    orderBy: { estimatedRecoverableAmountPaise: "desc" },
  });

  const floor = input.highValueFloorPaise ?? 500_000;
  return rows
    .filter((row) => (input.minProbability != null ? row.recoveryProbability >= input.minProbability : true))
    .filter((row) =>
      input.highValueOnly ? row.amountPaise >= floor || row.customer.lifetimeValuePaise >= floor : true,
    )
    .map((row) => ({
      transactionId: row.id,
      amountPaise: row.amountPaise,
      failureReason: row.failureReason,
      recoveryProbability: row.recoveryProbability,
      retryCount: Math.max(0, row.attempts.length - 1),
      riskLevel: row.riskLevel,
      customerId: row.customerId,
      lifetimeValuePaise: row.customer.lifetimeValuePaise,
    }));
}

export async function historicalActionRates(
  db: PrismaClient,
  merchantId: string,
): Promise<Map<string, { rate: number; n: number }>> {
  const rows = await db.recoveryResult.findMany({
    where: { action: { transaction: { merchantId } } },
    include: { action: { select: { actionType: true } } },
  });
  const stats = new Map<string, { ok: number; n: number }>();
  for (const row of rows) {
    const key = row.action.actionType;
    const cur = stats.get(key) ?? { ok: 0, n: 0 };
    cur.n += 1;
    if (row.success) cur.ok += 1;
    stats.set(key, cur);
  }
  const out = new Map<string, { rate: number; n: number }>();
  for (const [key, cur] of stats) {
    out.set(key, { rate: cur.n ? cur.ok / cur.n : 0.35, n: cur.n });
  }
  return out;
}

function historicalFor(
  rates: Map<string, { rate: number; n: number }>,
  strategy: SimulationStrategy,
): { rate: number; n: number } | undefined {
  return rates.get(toExecutableAction(strategy));
}

export async function simulateStrategy(db: PrismaClient, input: SimulateStrategyInput): Promise<StrategySimulation> {
  const merchantId = await resolveMerchantId(db, input.merchantId);
  const policy = input.policy ?? DEFAULT_MERCHANT_POLICY;
  const targets = await loadSimulationTargets(db, input);
  const rates = await historicalActionRates(db, merchantId);
  return simulateStrategyOnTargets(targets, input.strategy, historicalFor(rates, input.strategy), policy);
}

export const DEFAULT_STRATEGIES: SimulationStrategy[] = [
  "SMART_RETRY",
  "PAYMENT_LINK",
  "PAYMENT_REMINDER",
  "ALTERNATE_PAYMENT_METHOD",
  "COMBINED_RECOVERY",
  "NO_ACTION",
];

export function compareStrategiesOnTargets(
  targets: SimulationTarget[],
  rates: Map<string, { rate: number; n: number }>,
  policy?: MerchantPolicy,
  strategies: SimulationStrategy[] = DEFAULT_STRATEGIES,
): StrategyComparison {
  const results = strategies.map((strategy) =>
    simulateStrategyOnTargets(targets, strategy, historicalFor(rates, strategy), policy),
  );
  const winner = results.reduce((best, row) =>
    row.netRevenueImpactPaise > best.netRevenueImpactPaise ? row : best,
  );
  return { results, winner };
}

export async function compareStrategies(
  db: PrismaClient,
  input: Omit<SimulateStrategyInput, "strategy"> & { strategies?: SimulationStrategy[] },
): Promise<StrategyComparison> {
  const merchantId = await resolveMerchantId(db, input.merchantId);
  const policy = input.policy ?? DEFAULT_MERCHANT_POLICY;
  const targets = await loadSimulationTargets(db, input);
  const rates = await historicalActionRates(db, merchantId);
  return compareStrategiesOnTargets(targets, rates, policy, input.strategies ?? DEFAULT_STRATEGIES);
}

export function calculateProjectedRevenue(sim: StrategySimulation): number {
  return sim.expectedRecoveryPaise;
}

export function calculateProjectedRecovery(sim: StrategySimulation): number {
  return sim.expectedRecoveryRate;
}

export function calculateNetRevenueImpact(sim: StrategySimulation): number {
  return sim.netRevenueImpactPaise;
}

export interface RecoveryPlanAssignment {
  transactionId: string;
  strategy: SimulationStrategy;
}

export function simulateRecoveryPlanOnTargets(
  targets: SimulationTarget[],
  assignments: RecoveryPlanAssignment[],
  rates: Map<string, { rate: number; n: number }>,
  policy?: MerchantPolicy,
): StrategySimulation {
  const byId = new Map(targets.map((row) => [row.transactionId, row]));
  const projections: TransactionActionProjection[] = [];
  const used: SimulationTarget[] = [];
  for (const assignment of assignments) {
    const target = byId.get(assignment.transactionId);
    if (!target) continue;
    used.push(target);
    projections.push(
      simulateTransactionAction(
        target,
        assignment.strategy,
        historicalFor(rates, assignment.strategy)?.rate,
        policy,
      ),
    );
  }
  return aggregateProjections("COMBINED_RECOVERY", used, projections, rates.get("SMART_RETRY")?.n ?? 0);
}

export async function simulateRecoveryPlan(
  db: PrismaClient,
  input: Omit<SimulateStrategyInput, "strategy"> & { assignments: RecoveryPlanAssignment[] },
): Promise<StrategySimulation> {
  const merchantId = await resolveMerchantId(db, input.merchantId);
  const policy = input.policy ?? DEFAULT_MERCHANT_POLICY;
  const ids = input.assignments.map((row) => row.transactionId);
  const targets = await loadSimulationTargets(db, { ...input, transactionIds: ids });
  const rates = await historicalActionRates(db, merchantId);
  return simulateRecoveryPlanOnTargets(targets, input.assignments, rates, policy);
}

export async function persistStrategySimulation(
  db: PrismaClient,
  sim: StrategySimulation,
): Promise<number> {
  const ids = sim.projections.map((row) => row.transactionId).filter(Boolean);
  if (ids.length === 0) return 0;
  const opportunities = await db.recoveryOpportunity.findMany({
    where: { transactionId: { in: ids } },
    select: { id: true, transactionId: true },
  });
  const byTxn = new Map(opportunities.map((row) => [row.transactionId, row.id]));
  let written = 0;
  for (const projection of sim.projections) {
    const opportunityId = byTxn.get(projection.transactionId);
    if (!opportunityId) continue;
    await db.simulationRun.create({
      data: {
        opportunityId,
        action: projection.executableAction,
        predictedUplift: projection.projectedProbability,
        predictedAmountPaise: projection.expectedRecoveryPaise,
        notes: projection.strategy === "COMBINED_RECOVERY" ? "COMBINED_RECOVERY" : projection.strategy,
      },
    });
    written += 1;
  }
  return written;
}
