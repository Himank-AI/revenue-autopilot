import type { PrismaClient } from "@prisma/client";

import type { MerchantPolicy } from "@/lib/types";
import { DEFAULT_MERCHANT_POLICY } from "@/lib/types";
import { compareStrategies, simulateStrategy } from "./engine";
import type { SimulateStrategyInput, StrategySimulation, WhatIfQuestion } from "./types";

export const WHAT_IF_QUESTIONS: WhatIfQuestion[] = [
  {
    id: "retry_high_probability",
    label: "What if we retry all high-probability failures?",
  },
  {
    id: "payment_links",
    label: "What if we use payment links instead?",
  },
  {
    id: "high_value_only",
    label: "What if we only contact high-value customers?",
  },
  {
    id: "combined_retry_and_alternate",
    label: "What if we combine retry + alternate payment?",
  },
];

export async function answerWhatIf(
  db: PrismaClient,
  question: WhatIfQuestion["id"],
  input: Omit<SimulateStrategyInput, "strategy"> & { policy?: MerchantPolicy } = {},
): Promise<StrategySimulation> {
  const policy = input.policy ?? DEFAULT_MERCHANT_POLICY;
  switch (question) {
    case "retry_high_probability":
      return simulateStrategy(db, {
        ...input,
        policy,
        strategy: "SMART_RETRY",
        minProbability: Math.max(0.55, policy.minRecoveryProbability),
      });
    case "payment_links":
      return simulateStrategy(db, { ...input, policy, strategy: "PAYMENT_LINK" });
    case "high_value_only":
      return simulateStrategy(db, {
        ...input,
        policy,
        strategy: "PAYMENT_REMINDER",
        highValueOnly: true,
        highValueFloorPaise: policy.highValueApprovalPaise,
      });
    case "combined_retry_and_alternate":
      return simulateStrategy(db, { ...input, policy, strategy: "COMBINED_RECOVERY" });
  }
}

export async function runWhatIfSuite(
  db: PrismaClient,
  input: Omit<SimulateStrategyInput, "strategy"> = {},
): Promise<{ question: WhatIfQuestion; result: StrategySimulation }[]> {
  const out: { question: WhatIfQuestion; result: StrategySimulation }[] = [];
  for (const question of WHAT_IF_QUESTIONS) {
    out.push({ question, result: await answerWhatIf(db, question.id, input) });
  }
  return out;
}

export async function bestWhatIf(
  db: PrismaClient,
  input: Omit<SimulateStrategyInput, "strategy"> = {},
) {
  const comparison = await compareStrategies(db, {
    ...input,
    strategies: ["SMART_RETRY", "PAYMENT_LINK", "PAYMENT_REMINDER", "COMBINED_RECOVERY"],
  });
  return comparison;
}
