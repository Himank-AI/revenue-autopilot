import {
  DEFAULT_MERCHANT_POLICY,
  type ActionType,
  type MerchantPolicy,
} from "@/lib/types";

export interface PolicyCheck {
  allowed: boolean;
  requiresApproval: boolean;
  reason: string;
}

export function getDefaultPolicy(): MerchantPolicy {
  return { ...DEFAULT_MERCHANT_POLICY, allowedActions: [...DEFAULT_MERCHANT_POLICY.allowedActions] };
}

export function evaluatePolicy(params: {
  policy: MerchantPolicy;
  action: ActionType;
  amountPaise: number;
  retryCount: number;
  recoveryProbability: number;
  remindersSent: number;
  riskLevel?: string;
}): PolicyCheck {
  const { policy, action, amountPaise, retryCount, recoveryProbability, remindersSent, riskLevel } = params;

  if (!policy.allowedActions.includes(action)) {
    return { allowed: false, requiresApproval: false, reason: `${action} is not in the merchant allow-list.` };
  }

  if (amountPaise < policy.minAmountPaise) {
    return { allowed: false, requiresApproval: false, reason: "Amount is below the merchant minimum." };
  }

  if (amountPaise > policy.maxTransactionAmountPaise && action !== "ESCALATE" && action !== "NO_ACTION") {
    return { allowed: false, requiresApproval: false, reason: "Amount exceeds the merchant maximum." };
  }

  if (retryCount >= policy.maxRetryAttempts && action === "SMART_RETRY") {
    return { allowed: false, requiresApproval: false, reason: "Retry cap reached." };
  }

  if (recoveryProbability < policy.minRecoveryProbability && action !== "ESCALATE" && action !== "NO_ACTION") {
    return { allowed: false, requiresApproval: false, reason: "Recovery probability is below policy threshold." };
  }

  if (action === "PAYMENT_REMINDER" && remindersSent >= policy.maxRemindersPerCustomer) {
    return { allowed: false, requiresApproval: false, reason: "Reminder cap reached for this customer." };
  }

  if (riskLevel === "HIGH" && action !== "ESCALATE" && action !== "NO_ACTION") {
    return { allowed: false, requiresApproval: false, reason: "High-risk transactions cannot be acted on automatically." };
  }

  const requiresApproval =
    policy.requireApprovalHighValue && amountPaise >= policy.highValueApprovalPaise && action !== "NO_ACTION";

  return {
    allowed: true,
    requiresApproval,
    reason: requiresApproval ? "High-value action needs merchant approval." : "Within merchant policy.",
  };
}
