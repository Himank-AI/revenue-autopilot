import type { AutopilotStatus, PrismaClient, RecoveryAction } from "@prisma/client";

import type { AutopilotRunMode, MerchantPolicy, PolicyVerdict, RecoveryAction as ActionType } from "@/lib/types";
import { DEFAULT_MERCHANT_POLICY } from "@/lib/types";
import { evaluatePolicy, type PolicyCheck } from "@/lib/policy/evaluate";

export type { PolicyVerdict };

export interface PolicyDecision {
  verdict: PolicyVerdict;
  allowed: boolean;
  requiresApproval: boolean;
  reason: string;
}

export function toPolicyVerdict(check: PolicyCheck): PolicyVerdict {
  if (!check.allowed) return "DENY";
  if (check.requiresApproval) return "REQUIRE_APPROVAL";
  return "ALLOW";
}

export function evaluateActionPolicy(params: {
  policy: MerchantPolicy;
  action: ActionType;
  amountPaise: number;
  retryCount: number;
  recoveryProbability: number;
  remindersSent: number;
  riskLevel?: string;
}): PolicyDecision {
  const check = evaluatePolicy(params);
  const verdict = toPolicyVerdict(check);
  return {
    verdict,
    allowed: check.allowed,
    requiresApproval: check.requiresApproval,
    reason: check.reason,
  };
}

export function modeFromAutopilotStatus(status: AutopilotStatus | MerchantPolicy["autopilotMode"]): AutopilotRunMode {
  if (status === "FULL" || status === "full") return "FULL_AUTOPILOT";
  if (status === "ANALYSIS" || status === "analysis" || status === "OFF") return "ANALYSIS_ONLY";
  return "APPROVAL_REQUIRED";
}

export function ruleToPolicy(params: {
  minimumRecoveryProbability: number;
  maximumRetryAttempts: number;
  maximumTransactionAmount: number;
  requireApprovalAboveAmount: number;
  maximumCustomerReminders: number;
  allowedActions: RecoveryAction[];
  autopilotStatus?: AutopilotStatus;
}): MerchantPolicy {
  const mode = params.autopilotStatus ? modeFromAutopilotStatus(params.autopilotStatus) : "APPROVAL_REQUIRED";
  return {
    minAmountPaise: 0,
    maxRetryAttempts: params.maximumRetryAttempts,
    minRecoveryProbability: params.minimumRecoveryProbability,
    highValueApprovalPaise: params.requireApprovalAboveAmount,
    requireApprovalHighValue: true,
    maxRemindersPerCustomer: params.maximumCustomerReminders,
    allowedActions: [...params.allowedActions],
    autopilotEnabled: mode !== "ANALYSIS_ONLY",
    autopilotMode: mode === "FULL_AUTOPILOT" ? "full" : mode === "ANALYSIS_ONLY" ? "analysis" : "approval",
    maxTransactionAmountPaise: params.maximumTransactionAmount,
  };
}

export async function loadMerchantPolicy(db: PrismaClient, merchantId: string): Promise<MerchantPolicy> {
  const [rule, merchant] = await Promise.all([
    db.recoveryRule.findFirst({ where: { merchantId }, orderBy: { id: "asc" } }),
    db.merchant.findUnique({ where: { id: merchantId } }),
  ]);
  if (!rule) {
    return {
      ...DEFAULT_MERCHANT_POLICY,
      allowedActions: [...DEFAULT_MERCHANT_POLICY.allowedActions],
      autopilotMode: merchant ? (modeFromAutopilotStatus(merchant.autopilotStatus) === "FULL_AUTOPILOT" ? "full" : merchant.autopilotStatus === "ANALYSIS" || merchant.autopilotStatus === "OFF" ? "analysis" : "approval") : DEFAULT_MERCHANT_POLICY.autopilotMode,
    };
  }
  return ruleToPolicy({ ...rule, autopilotStatus: merchant?.autopilotStatus });
}

export async function countCustomerReminders(db: PrismaClient, customerId: string): Promise<number> {
  return db.aIAction.count({
    where: { actionType: "PAYMENT_REMINDER", transaction: { customerId } },
  });
}

export function canExecuteVerdict(verdict: PolicyVerdict, mode: AutopilotRunMode): boolean {
  if (mode === "ANALYSIS_ONLY") return false;
  if (mode === "APPROVAL_REQUIRED") return false;
  return verdict === "ALLOW";
}
