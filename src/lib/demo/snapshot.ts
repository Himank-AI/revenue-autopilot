import { createRng } from "@/lib/domain/rng";
import type { FailureReason, RecoveryAction, SimulationStrategy } from "@/lib/types";
import type { SimulationTarget } from "@/lib/simulation/types";

/** All demo money is integer paise. These are the canonical hackathon story numbers. */
export const DEMO = {
  seed: 20260831,
  transactions: 10_000,
  processedPaise: 1_000_000_000,
  atRiskPaise: 248_000_000,
  recoverablePaise: 92_000_000,
  recoveredStartPaise: 0,
  projectedPaise: 78_000_000,
  recoveredFinalPaise: 71_000_000,
  confidence: 0.84,
  predictionAccuracy: 0.91,
  recoveryRate: 71_000_000 / 92_000_000,
  opportunities: 1_124,
  actions: {
    SMART_RETRY: 742,
    PAYMENT_LINK: 218,
    ALTERNATE_PAYMENT_METHOD: 103,
    PAYMENT_REMINDER: 42,
    ESCALATE: 19,
  },
  rampPaise: [0, 12_000_000, 28_000_000, 47_000_000, 61_000_000, 71_000_000],
  leakage: {
    checkoutPaise: 42_000_000,
    paymentPaise: 161_000_000,
    subscriptionPaise: 31_000_000,
    customerPaise: 14_000_000,
  },
  policySplit: { allow: 1_087, approval: 37, deny: 0 },
  approvalThresholdPaise: 5_000_000,
  disclaimer: "DEMO MODE — simulated rupees. Not a Razorpay settlement.",
} as const;

export const DEMO_FAILURES = [
  {
    reason: "BANK_DECLINE" as const,
    count: 402,
    amountPaise: 94_000_000,
    recoverablePaise: 34_960_000,
    probability: 0.69,
    action: "SMART_RETRY" as const,
    trend: 0.08,
    peakHours: "7 PM–9 PM",
  },
  {
    reason: "NETWORK_FAILURE" as const,
    count: 310,
    amountPaise: 38_000_000,
    recoverablePaise: 18_200_000,
    probability: 0.74,
    action: "SMART_RETRY" as const,
    trend: 0.03,
    peakHours: "scattered",
  },
  {
    reason: "UPI_FAILURE" as const,
    count: 94,
    amountPaise: 16_000_000,
    recoverablePaise: 8_100_000,
    probability: 0.61,
    action: "ALTERNATE_PAYMENT_METHOD" as const,
    trend: 0.05,
    peakHours: "evening",
  },
  {
    reason: "INSUFFICIENT_FUNDS" as const,
    count: 88,
    amountPaise: 13_000_000,
    recoverablePaise: 5_100_000,
    probability: 0.39,
    action: "PAYMENT_REMINDER" as const,
    trend: -0.02,
    peakHours: "month-end",
  },
];

export const DEMO_CHANNEL_RECOVERABLE = {
  checkoutPaise: 16_560_000,
  subscriptionPaise: 9_080_000,
} as const;

export const DEMO_COMPARISON: {
  strategy: SimulationStrategy;
  label: string;
  expectedRecoveryPaise: number;
  estimatedCostPaise: number;
  netRevenueImpactPaise: number;
  expectedRecoveryRate: number;
  confidence: number;
  recommended: boolean;
  friction: string;
}[] = [
  {
    strategy: "SMART_RETRY",
    label: "Smart Retry",
    expectedRecoveryPaise: 64_000_000,
    estimatedCostPaise: 1_200_000,
    netRevenueImpactPaise: 62_400_000,
    expectedRecoveryRate: 0.696,
    confidence: 0.79,
    recommended: false,
    friction: "Low — silent retry, no customer ping",
  },
  {
    strategy: "PAYMENT_LINK",
    label: "Payment Link",
    expectedRecoveryPaise: 51_000_000,
    estimatedCostPaise: 1_680_000,
    netRevenueImpactPaise: 49_000_000,
    expectedRecoveryRate: 0.554,
    confidence: 0.74,
    recommended: false,
    friction: "Medium — extra click for the customer",
  },
  {
    strategy: "PAYMENT_REMINDER",
    label: "Reminder",
    expectedRecoveryPaise: 34_000_000,
    estimatedCostPaise: 340_000,
    netRevenueImpactPaise: 33_400_000,
    expectedRecoveryRate: 0.37,
    confidence: 0.61,
    recommended: false,
    friction: "Low cost, reminder fatigue if repeated",
  },
  {
    strategy: "ALTERNATE_PAYMENT_METHOD",
    label: "Alternate Method",
    expectedRecoveryPaise: 42_000_000,
    estimatedCostPaise: 980_000,
    netRevenueImpactPaise: 40_800_000,
    expectedRecoveryRate: 0.457,
    confidence: 0.7,
    recommended: false,
    friction: "Medium — method switch at checkout",
  },
  {
    strategy: "COMBINED_RECOVERY",
    label: "Combined",
    expectedRecoveryPaise: 78_000_000,
    estimatedCostPaise: 2_150_000,
    netRevenueImpactPaise: 75_200_000,
    expectedRecoveryRate: 0.848,
    confidence: 0.84,
    recommended: true,
    friction: "Orchestrated mix — retry first, remind only if needed",
  },
  {
    strategy: "NO_ACTION",
    label: "Do nothing",
    expectedRecoveryPaise: 0,
    estimatedCostPaise: 0,
    netRevenueImpactPaise: 0,
    expectedRecoveryRate: 0,
    confidence: 0.99,
    recommended: false,
    friction: "Leave leakage in the recoverable pool",
  },
];

export const DEMO_WHY = {
  SMART_RETRY: "These customers have a >85% historical success rate on retry within 24 hours.",
  PAYMENT_LINK: "Abandoned checkouts recover when the customer gets a one-tap link, not another charge.",
  ALTERNATE_PAYMENT_METHOD: "UPI-first buyers often complete on a second rail after a card decline.",
  PAYMENT_REMINDER: "Low-ticket failures convert on a single reminder; a second reminder burns trust.",
  ESCALATE: "Tickets over ₹50,000 stay with a human — policy, not model discretion.",
} as const;

export const DEMO_RATIONALE =
  "Balances retry timing against reminder fatigue — Combined wins on net rupees, not raw volume.";

export const DEMO_POLICY_NOTE =
  "3 transactions routed to human escalation — over ₹50,000 threshold.";

export const DEMO_BUSINESS_LINE =
  "At this rate, a ₹1 Cr/month business recovers what would otherwise be permanently lost revenue.";

export const DEMO_RAMP_LABELS = ["₹0", "₹1.2L", "₹2.8L", "₹4.7L", "₹6.1L", "₹7.1L"] as const;

export const DEMO_LEARNED = {
  byAction: [
    { action: "SMART_RETRY", successRate: 0.68, before: 0.57, n: 742, recoveredPaise: 46_800_000 },
    { action: "PAYMENT_LINK", successRate: 0.54, before: 0.41, n: 218, recoveredPaise: 14_200_000 },
    { action: "ALTERNATE_PAYMENT_METHOD", successRate: 0.61, before: 0.48, n: 103, recoveredPaise: 7_100_000 },
    { action: "PAYMENT_REMINDER", successRate: 0.41, before: 0.33, n: 42, recoveredPaise: 2_400_000 },
    { action: "ESCALATE", successRate: 0.22, before: 0.18, n: 19, recoveredPaise: 600_000 },
  ],
  byFailure: [
    { failureReason: "NETWORK_FAILURE", successRate: 0.74, before: 0.61, n: 310 },
    { failureReason: "BANK_DECLINE", successRate: 0.58, before: 0.49, n: 402 },
    { failureReason: "CHECKOUT_ABANDONED", successRate: 0.51, before: 0.36, n: 218 },
    { failureReason: "INSUFFICIENT_FUNDS", successRate: 0.39, before: 0.31, n: 94 },
  ],
  segments: [
    { segment: "HIGH_VALUE", customers: 312, recoveredPaise: 38_400_000 },
    { segment: "HIGH_RECOVERY_PROBABILITY", customers: 428, recoveredPaise: 21_200_000 },
    { segment: "SUBSCRIPTION", customers: 141, recoveredPaise: 7_800_000 },
    { segment: "CHECKOUT_ABANDONER", customers: 218, recoveredPaise: 3_600_000 },
  ],
  probabilities: [
    { label: "High-value customers", probability: 0.71, before: 0.58 },
    { label: "High recovery probability", probability: 0.64, before: 0.51 },
    { label: "Subscription failures", probability: 0.58, before: 0.44 },
    { label: "Checkout abandoners", probability: 0.51, before: 0.33 },
  ],
};

export const DEMO_COMMANDS = [
  "How much revenue is recoverable?",
  "Where are we losing the most money?",
  "Why did revenue drop?",
  "Which customers should we prioritize?",
  "Simulate retrying high-probability payments.",
  "Recover all eligible payments.",
] as const;

const NAMES = [
  "Meera Iyer",
  "Arjun Shah",
  "Dev Bhat",
  "Sana Qureshi",
  "Kabir Menon",
  "Ananya Rao",
  "Vikram Nair",
  "Isha Kapoor",
] as const;

const FAILURES: FailureReason[] = [
  "NETWORK_FAILURE",
  "BANK_DECLINE",
  "GATEWAY_TIMEOUT",
  "CHECKOUT_ABANDONED",
  "INSUFFICIENT_FUNDS",
  "SUBSCRIPTION_FAILURE",
];

export function generateDemoOpportunities(limit = 40, offset = 0, q?: string) {
  const rng = createRng(DEMO.seed + offset);
  const mix: RecoveryAction[] = [
    ...Array.from({ length: 20 }, () => "SMART_RETRY" as const),
    ...Array.from({ length: 8 }, () => "PAYMENT_LINK" as const),
    ...Array.from({ length: 6 }, () => "ALTERNATE_PAYMENT_METHOD" as const),
    ...Array.from({ length: 4 }, () => "PAYMENT_REMINDER" as const),
    ...Array.from({ length: 2 }, () => "ESCALATE" as const),
  ];
  const pool = Array.from({ length: 80 }, (_, i) => {
    const n = offset + i;
    const amountPaise = rng.int(1_990, 38_900) * 100;
    const probability = 0.42 + rng.float() * 0.4;
    return {
      id: `demo_opp_${n}`,
      transactionId: `demo_txn_${String(n).padStart(4, "0")}`,
      customer: rng.pick(NAMES),
      customerId: `demo_cust_${n}`,
      amountPaise,
      failure: rng.pick(FAILURES),
      recoveryScore: Math.round(40 + probability * 55),
      probability,
      expectedRecoveryPaise: Math.round(amountPaise * probability),
      recommendedAction: mix[n % mix.length]!,
      risk: probability > 0.7 ? "LOW" : probability > 0.5 ? "MEDIUM" : "HIGH",
      status: "OPEN" as const,
    };
  });
  const needle = q?.trim().toLowerCase();
  const filtered = needle
    ? pool.filter((row) =>
        `${row.customer} ${row.transactionId} ${row.failure} ${row.recommendedAction}`.toLowerCase().includes(needle),
      )
    : pool;
  return {
    total: needle ? filtered.length : DEMO.opportunities,
    limit,
    offset,
    items: filtered.slice(0, limit),
  };
}

const METHODS = ["UPI", "CARD", "NETBANKING", "WALLET"] as const;

export function generateDemoTransactions(limit = 40, offset = 0, status?: string, q?: string) {
  const items = Array.from({ length: 80 }, (_, i) => {
    const opp = generateDemoOpportunities(1, i).items[0]!;
    const st = i % 9 === 0 ? "SUCCESS" : i % 11 === 0 ? "ABANDONED" : "FAILED";
    return {
      id: opp.transactionId,
      amountPaise: opp.amountPaise,
      status: st,
      paymentMethod: METHODS[i % METHODS.length]!,
      failureReason: st === "SUCCESS" ? null : opp.failure,
      recoveryScore: opp.recoveryScore,
      recoveryProbability: opp.probability,
      estimatedRecoverableAmountPaise: opp.expectedRecoveryPaise,
      recommendedAction: opp.recommendedAction,
      riskLevel: opp.risk,
      orderId: `demo_order_${i}`,
      paymentId: `demo_pay_${i}`,
      createdAt: new Date(Date.UTC(2026, 7, 31, 12, 0, 0) - i * 2_700_000).toISOString(),
      customer: {
        id: opp.customerId,
        name: opp.customer,
        email: `${opp.customer.toLowerCase().replace(/\s+/g, ".")}@demo.local`,
        phone: `+9198${String(10000000 + i).slice(-8)}`,
        lifetimeValuePaise: opp.amountPaise * (2 + (i % 4)),
      },
    };
  });
  const filtered = items.filter((row) => {
    if (status && row.status !== status) return false;
    if (q) {
      const hay = `${row.id} ${row.customer.name} ${row.orderId}`.toLowerCase();
      if (!hay.includes(q.toLowerCase())) return false;
    }
    return true;
  });
  return { total: DEMO.transactions, limit, offset, items: filtered.slice(offset, offset + limit) };
}

export function generateDemoCustomers(limit = 40, offset = 0, q?: string) {
  const rng = createRng(DEMO.seed + 17);
  const items = Array.from({ length: 48 }, (_, i) => {
    const name = NAMES[i % NAMES.length]!;
    const suffix = i >= NAMES.length ? ` ${Math.floor(i / NAMES.length) + 1}` : "";
    return {
      id: `demo_cust_${i}`,
      name: `${name}${suffix}`,
      email: `${name.toLowerCase().replace(/\s+/g, ".")}${suffix ? i : ""}@demo.local`,
      phone: `+9198${String(20000000 + i).slice(-8)}`,
      lifetimeValuePaise: rng.int(8_000, 96_000) * 100,
      successfulPayments: rng.int(2, 18),
      failedPayments: rng.int(1, 6),
      preferredPaymentMethod: METHODS[i % METHODS.length]!,
      riskLevel: i % 7 === 0 ? "HIGH" : i % 3 === 0 ? "MEDIUM" : "LOW",
      segments: i % 4 === 0 ? ["HIGH_VALUE"] : i % 3 === 0 ? ["CHECKOUT_ABANDONER"] : ["HIGH_RECOVERY_PROBABILITY"],
      recoveryProbability: 0.42 + (i % 5) * 0.08,
      nextBestAction: i % 3 === 0 ? "PAYMENT_LINK" : "SMART_RETRY",
      nextBestReason:
        i % 3 === 0
          ? "Card attempts keep failing; previous UPI capture succeeded — send a UPI payment link."
          : "Temporary bank decline with a strong pay-in history — delayed smart retry is the next best action.",
      recoveryHistory: i % 3 === 0 ? 1 : 0,
      preferredRail: METHODS[i % METHODS.length]!,
    };
  });
  const filtered = q
    ? items.filter((row) => `${row.name} ${row.email} ${row.phone}`.toLowerCase().includes(q.toLowerCase()))
    : items;
  return { total: filtered.length, limit, offset, items: filtered.slice(offset, offset + limit) };
}

export function generateDemoTransactionDetail(id: string) {
  const match = /demo_txn_(\d+)/.exec(id);
  const n = match ? Number.parseInt(match[1]!, 10) : 0;
  const list = generateDemoTransactions(1, n);
  const row = list.items[0] ?? generateDemoTransactions(1, 0).items[0]!;
  return {
    transaction: {
      ...row,
      attempts: [
        {
          attemptNumber: 1,
          status: row.status,
          paymentMethod: row.paymentMethod,
          timestamp: row.createdAt,
          failureReason: row.failureReason,
        },
      ],
    },
    analysis: {
      reasoning: `Digital Twin scores this ${row.failureReason?.replaceAll("_", " ").toLowerCase() ?? "failure"} as ${row.recommendedAction.replaceAll("_", " ")}. Simulated — not a Razorpay capture.`,
      factors: [
        { factor: "Failure type", score: 72, weight: 0.3, note: row.failureReason ?? "unknown" },
        { factor: "Ticket size", score: 64, weight: 0.25, note: "Within recoverable band" },
        { factor: "Customer LTV", score: 70, weight: 0.25, note: "Repeat buyer" },
        { factor: "Retry history", score: 58, weight: 0.2, note: "First recovery attempt" },
      ],
      recommendedAction: row.recommendedAction,
      nextBestAction: row.paymentMethod === "CARD" ? "PAYMENT_LINK" : row.recommendedAction,
      nextBestReason:
        row.paymentMethod === "CARD"
          ? "Card attempts keep failing on this customer; previous UPI capture succeeded — send a UPI payment link."
          : `History on ${row.paymentMethod} supports ${row.recommendedAction.replaceAll("_", " ")}.`,
    },
    policy: { verdict: "ALLOW", reason: "Demo policy allows simulated recovery actions." },
    actions: [],
    events: [],
  };
}

export function generateDemoTargets(count = 80): SimulationTarget[] {
  const rng = createRng(DEMO.seed);
  const per = Math.round(DEMO.atRiskPaise / count);
  return Array.from({ length: count }, (_, i) => ({
    transactionId: `demo_txn_${i}`,
    amountPaise: per + rng.int(-8_000, 8_000),
    failureReason: rng.pick(FAILURES),
    recoveryProbability: 0.4 + rng.float() * 0.35,
    retryCount: rng.chance(0.25) ? 1 : 0,
    riskLevel: i % 17 === 0 ? "HIGH" : "LOW",
    customerId: `demo_cust_${i}`,
    lifetimeValuePaise: per * 3,
  }));
}

export function demoHero(recoveredPaise: number) {
  return {
    revenueAtRiskPaise: DEMO.atRiskPaise,
    recoverablePaise: DEMO.recoverablePaise,
    recoveredPaise,
    recoveryRate: recoveredPaise / Math.max(1, DEMO.recoverablePaise),
    aiActions: recoveredPaise > 0 ? DEMO.opportunities : 0,
  };
}
