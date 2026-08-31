import { formatInrCompact, formatPercent } from "@/lib/utils/money";
import type { DemoRuntime } from "./runtime";
import {
  DEMO,
  DEMO_CHANNEL_RECOVERABLE,
  DEMO_COMPARISON,
  DEMO_FAILURES,
  DEMO_LEARNED,
} from "./snapshot";
import type { IntelligencePayload, TwinNode } from "@/lib/intelligence/types";

export function buildDemoIntelligence(runtime: DemoRuntime): IntelligencePayload {
  const recovered = runtime.recoveredPaise;
  const processed = DEMO.processedPaise;
  const bank = DEMO_FAILURES[0]!;
  const bankShareOfRecoverable = bank.recoverablePaise / DEMO.recoverablePaise;
  const peak = bank.peakHours && bank.peakHours !== "scattered" ? ` and are concentrated between ${bank.peakHours}` : "";
  const detected = `${labelReason(bank.reason)} account for ${formatPercent(bankShareOfRecoverable)} of recoverable revenue${peak}.`;

  const checkoutCount = 218;
  const paymentCount = DEMO_FAILURES.reduce((n, row) => n + row.count, 0);
  const subscriptionCount = 141;
  const nodes: TwinNode[] = [
    {
      id: "total",
      label: "Total revenue",
      amountPaise: processed,
      count: DEMO.transactions,
      share: 1,
      trend: 0,
      recoverablePaise: DEMO.recoverablePaise,
      kind: "root",
    },
    {
      id: "checkout",
      label: "Checkout",
      amountPaise: DEMO.leakage.checkoutPaise,
      count: checkoutCount,
      share: DEMO.leakage.checkoutPaise / processed,
      trend: 0.18,
      recoverablePaise: DEMO_CHANNEL_RECOVERABLE.checkoutPaise,
      kind: "channel",
    },
    {
      id: "payment",
      label: "Payment",
      amountPaise: DEMO.leakage.paymentPaise,
      count: paymentCount,
      share: DEMO.leakage.paymentPaise / processed,
      trend: 0.08,
      recoverablePaise: DEMO_FAILURES.reduce((n, row) => n + row.recoverablePaise, 0),
      kind: "channel",
    },
    {
      id: "subscription",
      label: "Subscription",
      amountPaise: DEMO.leakage.subscriptionPaise,
      count: subscriptionCount,
      share: DEMO.leakage.subscriptionPaise / processed,
      trend: 0.11,
      recoverablePaise: DEMO_CHANNEL_RECOVERABLE.subscriptionPaise,
      kind: "channel",
    },
    {
      id: "abandoned",
      label: "Abandoned",
      amountPaise: DEMO.leakage.checkoutPaise,
      count: checkoutCount,
      share: DEMO.leakage.checkoutPaise / DEMO.atRiskPaise,
      trend: 0.18,
      recoverablePaise: DEMO_CHANNEL_RECOVERABLE.checkoutPaise,
      kind: "leak",
    },
    {
      id: "failed_payments",
      label: "Failed payments",
      amountPaise: DEMO.leakage.paymentPaise,
      count: paymentCount,
      share: DEMO.leakage.paymentPaise / DEMO.atRiskPaise,
      trend: 0.08,
      recoverablePaise: DEMO_FAILURES.reduce((n, row) => n + row.recoverablePaise, 0),
      kind: "leak",
    },
    {
      id: "failed_subs",
      label: "Failed subscriptions",
      amountPaise: DEMO.leakage.subscriptionPaise,
      count: subscriptionCount,
      share: DEMO.leakage.subscriptionPaise / DEMO.atRiskPaise,
      trend: 0.11,
      recoverablePaise: DEMO_CHANNEL_RECOVERABLE.subscriptionPaise,
      kind: "leak",
    },
    {
      id: "pool",
      label: "Recoverable pool",
      amountPaise: DEMO.recoverablePaise,
      count: DEMO.opportunities,
      share: DEMO.recoverablePaise / DEMO.atRiskPaise,
      trend: 0,
      recoverablePaise: DEMO.recoverablePaise,
      kind: "pool",
    },
    {
      id: "actions",
      label: "AI actions",
      amountPaise: recovered > 0 ? DEMO.projectedPaise : 0,
      count: recovered > 0 ? DEMO.opportunities : 0,
      share: recovered > 0 ? 1 : 0,
      trend: 0,
      recoverablePaise: DEMO.projectedPaise,
      kind: "act",
    },
    {
      id: "recovered",
      label: "Recovered",
      amountPaise: recovered,
      count: recovered > 0 ? DEMO.opportunities : 0,
      share: recovered / Math.max(1, DEMO.recoverablePaise),
      trend: 0,
      recoverablePaise: recovered,
      kind: "recovered",
    },
  ];

  const combined = DEMO_COMPARISON.find((row) => row.recommended)!;
  const retry = DEMO_COMPARISON.find((row) => row.strategy === "SMART_RETRY")!;
  const lift = (combined.netRevenueImpactPaise - retry.netRevenueImpactPaise) / Math.max(1, retry.netRevenueImpactPaise);

  const radar = [
    {
      id: "bank",
      tone: "HIGH" as const,
      title: labelReason(bank.reason),
      atRiskPaise: bank.amountPaise,
      recoverablePaise: bank.recoverablePaise,
      probability: bank.probability,
      trend: bank.trend,
      href: "/recovery?q=BANK_DECLINE",
    },
    {
      id: "checkout",
      tone: "GROWING" as const,
      title: "Checkout abandonment",
      atRiskPaise: DEMO.leakage.checkoutPaise,
      recoverablePaise: DEMO_CHANNEL_RECOVERABLE.checkoutPaise,
      probability: null,
      trend: 0.18,
      href: "/recovery?q=CHECKOUT",
    },
    {
      id: "subs",
      tone: "EMERGING" as const,
      title: "Subscription failures",
      atRiskPaise: DEMO.leakage.subscriptionPaise,
      recoverablePaise: DEMO_CHANNEL_RECOVERABLE.subscriptionPaise,
      probability: null,
      trend: 0.11,
      href: "/recovery?q=SUBSCRIPTION",
    },
  ];

  const causes = [
    { label: "Payment failures", amountPaise: DEMO.leakage.paymentPaise },
    { label: "Checkout abandonment", amountPaise: DEMO.leakage.checkoutPaise },
    { label: "Subscription failures", amountPaise: DEMO.leakage.subscriptionPaise },
  ]
    .sort((a, b) => b.amountPaise - a.amountPaise)
    .map((row) => ({
      ...row,
      share: row.amountPaise / DEMO.atRiskPaise,
    }));

  const topCause = causes[0]!;
  const recommendation =
    topCause.label === "Payment failures"
      ? `Prioritize delayed ${labelAction(bank.action)} for ${labelReason(bank.reason).toLowerCase()} and alternate rails where the same card keeps failing.`
      : `Prioritize the ${topCause.label.toLowerCase()} pool first — it is ${formatPercent(topCause.share)} of revenue at risk.`;

  return {
    detected,
    nodes,
    failures: DEMO_FAILURES.map((row) => ({ ...row })),
    radar,
    decision: {
      strategy: combined.strategy,
      transactions: DEMO.opportunities,
      revenueExposedPaise: DEMO.atRiskPaise,
      expectedRecoveryPaise: combined.expectedRecoveryPaise,
      costPaise: combined.estimatedCostPaise,
      netPaise: combined.netRevenueImpactPaise,
      confidence: combined.confidence,
      risk: "LOW",
      why: `${labelAction(combined.strategy)} produces ${formatPercent(lift)} more expected net revenue than Smart Retry while staying inside contact and retry limits.`,
      signals: [
        { ok: true, text: `${formatPercent(bank.probability)} recovery probability on the largest failure cluster (${labelReason(bank.reason)}).` },
        { ok: true, text: `${DEMO.opportunities.toLocaleString("en-IN")} scored opportunities sit above the merchant probability floor.` },
        { ok: true, text: `${labelReason(bank.reason)} look temporary (peak ${bank.peakHours}).` },
        { ok: true, text: "Retry window is inside 24 hours of the original decline." },
        { ok: false, text: `${DEMO.policySplit.approval} tickets sit over the ₹50,000 approval line.` },
      ],
      guardrails: [
        { ok: true, text: `Recovery probability floor ${formatPercent(0.35)} respected on auto-approved work.` },
        { ok: true, text: "Retry cap of 2 attempts on SMART_RETRY." },
        { ok: true, text: `High-value threshold ${formatInrCompact(DEMO.approvalThresholdPaise)} routes to a human.` },
        { ok: true, text: "Customer reminder cap of 2 respected." },
      ],
    },
    causal: {
      declinePaise: DEMO.atRiskPaise,
      causes,
      recommendation,
    },
    accuracy: {
      predictedPaise: DEMO.projectedPaise,
      actualPaise: recovered,
      accuracy: recovered > 0 ? DEMO.predictionAccuracy : 0,
      byAction: DEMO_LEARNED.byAction.map((row) => ({
        action: row.action,
        predictedPaise: Math.round(row.recoveredPaise * (DEMO.projectedPaise / DEMO.recoveredFinalPaise)),
        actualPaise: recovered > 0 ? row.recoveredPaise : 0,
      })),
    },
    learned: DEMO_LEARNED.byAction.map((row) => ({ action: row.action, before: row.before, after: row.successRate })),
    reasoning: [
      { stage: "DETECT", summary: `${DEMO.transactions.toLocaleString("en-IN")} transactions mapped. ${formatInrCompact(DEMO.atRiskPaise)} still at risk.`, atOffsetMin: -8 },
      { stage: "PREDICT", summary: `${DEMO.opportunities.toLocaleString("en-IN")} opportunities above 50% recovery probability (${formatInrCompact(DEMO.recoverablePaise)}).`, atOffsetMin: -6 },
      { stage: "SIMULATE", summary: "Five recovery strategies plus do-nothing evaluated on the same pool.", atOffsetMin: -5 },
      { stage: "DECIDE", summary: `${labelAction(combined.strategy)} wins on expected net ${formatInrCompact(combined.netRevenueImpactPaise)}.`, atOffsetMin: -4 },
      {
        stage: "POLICY_CHECK",
        summary: `${DEMO.policySplit.allow.toLocaleString("en-IN")} actions allowed. ${DEMO.policySplit.approval} require human approval.`,
        atOffsetMin: -3,
      },
      { stage: "ACT", summary: recovered > 0 ? "Approved recovery actions executed (simulated — not Razorpay)." : "Standing by to execute approved actions.", atOffsetMin: -2 },
      { stage: "MEASURE", summary: recovered > 0 ? `Recovered ${formatInrCompact(recovered)} vs ${formatInrCompact(DEMO.projectedPaise)} predicted.` : "No recovery measured yet.", atOffsetMin: -1 },
      { stage: "LEARN", summary: recovered > 0 ? `Twin updated from ${DEMO.opportunities.toLocaleString("en-IN")} outcomes.` : "Twin has not ingested recovery outcomes yet.", atOffsetMin: 0 },
    ],
    approval: {
      transactionId: "demo_txn_0050",
      customer: "Kabir Menon",
      amountPaise: 8_500_000,
      reason: "High transaction value",
      action: "SMART_RETRY",
      probability: 0.83,
      thresholdPaise: DEMO.approvalThresholdPaise,
      status: runtime.approval,
    },
    policy: {
      minRecoveryProbability: 0.35,
      maxRetryAttempts: 2,
      highValueApprovalPaise: DEMO.approvalThresholdPaise,
      maxRemindersPerCustomer: 2,
    },
  };
}

function labelReason(reason: string) {
  return reason.replaceAll("_", " ").toLowerCase().replace(/^\w/, (c) => c.toUpperCase());
}

function labelAction(action: string) {
  return action.replaceAll("_", " ");
}

export function scaleDemoSimulation(minProbability: number, highValueOnly: boolean) {
  const t = Number.isFinite(minProbability) ? minProbability : 0.35;
  const keep = Math.max(0.42, Math.min(1, 1 - Math.max(0, t - 0.35) * 1.35));
  const hv = highValueOnly ? 0.62 : 1;
  const factor = keep * hv;
  return {
    transactionsAffected: Math.round(DEMO.opportunities * factor),
    revenueAtRiskPaise: Math.round(DEMO.atRiskPaise * factor),
    factor,
  };
}

export interface DemoWhatIfInput {
  minProbability?: number;
  highValueOnly?: boolean;
  retryShare?: number;
  linkShare?: number;
  reminderShare?: number;
  alternateShare?: number;
  maxRetries?: number;
  approvalThresholdPaise?: number;
}

const DEFAULT_MIX = {
  retry: DEMO.actions.SMART_RETRY,
  link: DEMO.actions.PAYMENT_LINK,
  alternate: DEMO.actions.ALTERNATE_PAYMENT_METHOD,
  reminder: DEMO.actions.PAYMENT_REMINDER,
};

function mixTilt(mix: { retry: number; link: number; alternate: number; reminder: number }) {
  const sum = mix.retry + mix.link + mix.alternate + mix.reminder;
  if (sum <= 0) return 1;
  return (mix.retry / sum) * 0.82 + (mix.link / sum) * 0.65 + (mix.alternate / sum) * 0.54 + (mix.reminder / sum) * 0.44;
}

export function simulateDemoWhatIf(input: DemoWhatIfInput = {}) {
  const scale = scaleDemoSimulation(input.minProbability ?? 0.35, input.highValueOnly ?? false);
  const retryCap = Number.isFinite(input.maxRetries) ? Math.max(1, input.maxRetries ?? 2) : 2;
  const retryCapFactor = Math.max(0.72, Math.min(1.08, retryCap / 2));
  const approval = input.approvalThresholdPaise ?? DEMO.approvalThresholdPaise;
  const approvalFactor = Math.max(0.86, Math.min(1.04, approval / DEMO.approvalThresholdPaise));
  const mix = {
    retry: input.retryShare ?? DEFAULT_MIX.retry,
    link: input.linkShare ?? DEFAULT_MIX.link,
    alternate: input.alternateShare ?? DEFAULT_MIX.alternate,
    reminder: input.reminderShare ?? DEFAULT_MIX.reminder,
  };
  const mixFactor = mixTilt(mix) / mixTilt(DEFAULT_MIX);
  const factor = scale.factor * retryCapFactor * approvalFactor;

  const results = DEMO_COMPARISON.map((row) => {
    const none = row.strategy === "NO_ACTION";
    const combined = row.strategy === "COMBINED_RECOVERY";
    const f = none ? 1 : combined ? factor * mixFactor : factor;
    return {
      strategy: row.strategy,
      transactionsAffected: none ? 0 : Math.round(DEMO.opportunities * (combined ? factor * mixFactor : factor)),
      revenueAtRiskPaise: Math.round(DEMO.atRiskPaise * (none ? scale.factor : combined ? factor * mixFactor : factor)),
      expectedRecoveryPaise: Math.round(row.expectedRecoveryPaise * (none ? 1 : f)),
      expectedRecoveryRate: row.expectedRecoveryRate,
      estimatedCostPaise: Math.round(row.estimatedCostPaise * (none ? 1 : f)),
      riskImpact: none ? 0 : combined ? 0.06 : 0.08,
      netRevenueImpactPaise: Math.round(row.netRevenueImpactPaise * (none ? 1 : f)),
      confidence: row.confidence,
    };
  });

  const winner = results.reduce((best, row) => (row.netRevenueImpactPaise > best.netRevenueImpactPaise ? row : best));
  const runner = results
    .filter((row) => row.strategy !== winner.strategy)
    .reduce((best, row) => (row.netRevenueImpactPaise > best.netRevenueImpactPaise ? row : best));
  const lift = runner.netRevenueImpactPaise > 0
    ? (winner.netRevenueImpactPaise - runner.netRevenueImpactPaise) / runner.netRevenueImpactPaise
    : 1;
  const why = `${labelAction(winner.strategy)} produces ${formatPercent(lift)} more expected net revenue than ${labelAction(runner.strategy)} (${formatInrCompact(winner.netRevenueImpactPaise)} vs ${formatInrCompact(runner.netRevenueImpactPaise)}) after cost, mix, and policy bounds.`;

  return {
    results,
    winner,
    why,
    eligible: scale,
    mixFactor,
    factor,
  };
}
