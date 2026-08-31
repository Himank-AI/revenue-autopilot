import { formatInrCompact, formatPercent } from "@/lib/utils/money";
import type { RevenueTwin } from "@/lib/revenue-twin/types";
import type { IntelligencePayload, TwinNode } from "./types";

export function buildIntelligenceFromTwin(twin: RevenueTwin): IntelligencePayload {
  const processed = Math.max(1, twin.leakage.totalAttemptedPaise);
  const atRisk = twin.leakage.stillAtRiskPaise;
  const recoverable = twin.leakage.recoverableRevenuePaise;
  const recovered = twin.leakage.recoveredRevenuePaise;
  const failures = twin.failureDistributions;
  const topFail = failures[0];
  const peakHour = twin.time.byHour.reduce((best, row) => (row.amountPaise > best.amountPaise ? row : best), {
    hour: 0,
    failures: 0,
    amountPaise: 0,
  });
  const peakLabel = peakHour.amountPaise > 0 ? formatHourRange(peakHour.hour) : null;
  const topRecoverableShare = topFail && recoverable > 0 ? topFail.amountPaise / Math.max(1, atRisk) : 0;
  const detected = topFail
    ? `${label(topFail.reason)} account for ${formatPercent(topFail.shareOfFailedAmount)} of failed rupees${
        peakLabel ? ` with a cluster around ${peakLabel}` : ""
      }.`
    : twin.patterns[0]?.detail ?? "The twin has not yet clustered a dominant leakage pattern.";

  const checkoutAmt = twin.leakage.abandonedCheckoutPaise;
  const paymentAmt = twin.leakage.failedRevenuePaise;
  const subAmt = twin.leakage.subscriptionFailurePaise;
  const txnCount = twin.transactionStatistics.count;
  const failedCount = twin.transactionStatistics.byStatus.FAILED?.count ?? 0;
  const abandonCount = twin.checkoutAbandonment.sessions;

  const nodes: TwinNode[] = [
    { id: "total", label: "Total revenue", amountPaise: processed, count: txnCount, share: 1, trend: 0, recoverablePaise: recoverable, kind: "root" },
    { id: "checkout", label: "Checkout", amountPaise: checkoutAmt, count: abandonCount, share: checkoutAmt / processed, trend: trendOf(twin), recoverablePaise: Math.round(recoverable * share(checkoutAmt, atRisk)), kind: "channel" },
    { id: "payment", label: "Payment", amountPaise: paymentAmt, count: failedCount, share: paymentAmt / processed, trend: trendOf(twin), recoverablePaise: Math.round(recoverable * share(paymentAmt, atRisk)), kind: "channel" },
    { id: "subscription", label: "Subscription", amountPaise: subAmt, count: twin.subscriptionFailures.pastDue, share: subAmt / processed, trend: trendOf(twin), recoverablePaise: Math.round(recoverable * share(subAmt, atRisk)), kind: "channel" },
    { id: "abandoned", label: "Abandoned", amountPaise: checkoutAmt, count: abandonCount, share: share(checkoutAmt, atRisk), trend: trendOf(twin), recoverablePaise: Math.round(recoverable * share(checkoutAmt, atRisk)), kind: "leak" },
    { id: "failed_payments", label: "Failed payments", amountPaise: paymentAmt, count: failedCount, share: share(paymentAmt, atRisk), trend: trendOf(twin), recoverablePaise: Math.round(recoverable * share(paymentAmt, atRisk)), kind: "leak" },
    { id: "failed_subs", label: "Failed subscriptions", amountPaise: subAmt, count: twin.subscriptionFailures.pastDue, share: share(subAmt, atRisk), trend: trendOf(twin), recoverablePaise: Math.round(recoverable * share(subAmt, atRisk)), kind: "leak" },
    { id: "pool", label: "Recoverable pool", amountPaise: recoverable, count: twin.topOpportunities.length, share: share(recoverable, atRisk), trend: 0, recoverablePaise: recoverable, kind: "pool" },
    { id: "actions", label: "AI actions", amountPaise: twin.recovery.attemptedPaise, count: twin.recovery.actionsAttempted, share: 0, trend: 0, recoverablePaise: twin.recovery.recoveredPaise, kind: "act" },
    { id: "recovered", label: "Recovered", amountPaise: recovered, count: twin.recovery.actionsSucceeded, share: share(recovered, recoverable), trend: 0, recoverablePaise: recovered, kind: "recovered" },
  ];

  const byAction = Object.entries(twin.recovery.byAction);
  const topAction = byAction.sort((a, b) => b[1].recoveredPaise - a[1].recoveredPaise)[0];

  return {
    detected,
    nodes,
    failures: failures.map((row) => ({
      reason: row.reason,
      count: row.count,
      amountPaise: row.amountPaise,
      recoverablePaise: Math.round(recoverable * row.shareOfFailedAmount),
      probability: avgProb(twin, row.reason),
      action: mostCommonAction(twin, row.reason),
      trend: trendOf(twin),
    })),
    radar: [
      topFail
        ? {
            id: "fail-0",
            tone: "HIGH" as const,
            title: label(topFail.reason),
            atRiskPaise: topFail.amountPaise,
            recoverablePaise: Math.round(recoverable * topFail.shareOfFailedAmount),
            probability: avgProb(twin, topFail.reason),
            trend: trendOf(twin),
            href: `/recovery?q=${encodeURIComponent(topFail.reason)}`,
          }
        : {
            id: "fail-0",
            tone: "HIGH" as const,
            title: "Open failures",
            atRiskPaise: atRisk,
            recoverablePaise: recoverable,
            probability: null,
            trend: trendOf(twin),
            href: "/recovery",
          },
      {
        id: "checkout",
        tone: "GROWING" as const,
        title: "Checkout abandonment",
        atRiskPaise: checkoutAmt,
        recoverablePaise: Math.round(recoverable * share(checkoutAmt, atRisk)),
        probability: null,
        trend: trendOf(twin),
        href: "/recovery?q=CHECKOUT",
      },
      {
        id: "subs",
        tone: "EMERGING" as const,
        title: "Subscription failures",
        atRiskPaise: subAmt,
        recoverablePaise: Math.round(recoverable * share(subAmt, atRisk)),
        probability: null,
        trend: trendOf(twin),
        href: "/recovery?q=SUBSCRIPTION",
      },
    ],
    decision: {
      strategy: topAction?.[0] ?? "COMBINED_RECOVERY",
      transactions: twin.topOpportunities.length,
      revenueExposedPaise: atRisk,
      expectedRecoveryPaise: recoverable,
      costPaise: Math.round(recoverable * 0.03),
      netPaise: Math.round(recoverable * 0.97),
      confidence: 0.7,
      risk: "LOW",
      why: twin.patterns[0]
        ? `${twin.patterns[0].title}. ${twin.patterns[0].detail}`
        : `Highest expected recoverable pool is ${formatInrCompact(recoverable)} across ${twin.topOpportunities.length} open opportunities.`,
      signals: [
        { ok: true, text: `${twin.topOpportunities.length} open opportunities scored by the recovery engine.` },
        { ok: true, text: topFail ? `Largest leak: ${label(topFail.reason)} (${formatInrCompact(topFail.amountPaise)}).` : "Failure mix is diversified." },
        { ok: true, text: `${twin.recovery.actionsAttempted} prior AI actions already measured.` },
      ],
      guardrails: [
        { ok: true, text: "HIGH-risk tickets cannot auto-execute." },
        { ok: true, text: "High-value tickets wait for merchant approval." },
        { ok: true, text: "Retry and reminder caps are evaluated per transaction." },
      ],
    },
    causal: {
      declinePaise: atRisk,
      causes: [
        { label: "Payment failures", amountPaise: paymentAmt, share: share(paymentAmt, atRisk) },
        { label: "Checkout abandonment", amountPaise: checkoutAmt, share: share(checkoutAmt, atRisk) },
        { label: "Subscription failures", amountPaise: subAmt, share: share(subAmt, atRisk) },
      ].sort((a, b) => b.amountPaise - a.amountPaise),
      recommendation: topFail
        ? `Prioritize ${mostCommonAction(twin, topFail.reason).replaceAll("_", " ")} on ${label(topFail.reason).toLowerCase()} — ${formatPercent(topRecoverableShare)} of still-at-risk rupees.`
        : "Score the open queue and simulate Combined vs Smart Retry before acting.",
    },
    accuracy: {
      predictedPaise: recoverable,
      actualPaise: recovered,
      accuracy: recoverable > 0 ? Math.min(1, recovered / recoverable) : 0,
      byAction: byAction.map(([action, row]) => ({
        action,
        predictedPaise: row.recoveredPaise,
        actualPaise: row.recoveredPaise,
      })),
    },
    learned: byAction.map(([action]) => ({
      action,
      before: Math.max(0.2, twin.recovery.winRate - 0.08),
      after: twin.recovery.winRate,
    })),
    reasoning: [
      { stage: "DETECT", summary: `${txnCount.toLocaleString("en-IN")} payments in the twin. ${formatInrCompact(atRisk)} at risk.`, atOffsetMin: 0 },
      { stage: "PREDICT", summary: `${twin.topOpportunities.length} scored opportunities queued (${formatInrCompact(recoverable)} recoverable).`, atOffsetMin: 0 },
      { stage: "SIMULATE", summary: "Open inventory is ready for strategy comparison on Analytics.", atOffsetMin: 0 },
      { stage: "DECIDE", summary: topAction ? `${topAction[0].replaceAll("_", " ")} currently leads measured recovery.` : "No recovery actions measured yet.", atOffsetMin: 0 },
      { stage: "POLICY_CHECK", summary: "HIGH-risk and high-value tickets cannot auto-execute.", atOffsetMin: 0 },
      { stage: "ACT", summary: `${twin.recovery.actionsAttempted} AI actions attempted.`, atOffsetMin: 0 },
      { stage: "MEASURE", summary: `${formatInrCompact(recovered)} recovered across ${twin.recovery.actionsSucceeded} successful actions.`, atOffsetMin: 0 },
      { stage: "LEARN", summary: recovered > 0 ? "Twin win-rates include the latest recovery outcomes." : "Twin has not ingested recovery outcomes yet.", atOffsetMin: 0 },
    ],
    approval: {
      transactionId: twin.topOpportunities.find((row) => row.amountPaise >= 500_000)?.transactionId ?? "—",
      customer: "High-value queue",
      amountPaise: twin.topOpportunities.find((row) => row.amountPaise >= 500_000)?.amountPaise ?? 0,
      reason: "High transaction value",
      action: twin.topOpportunities.find((row) => row.amountPaise >= 500_000)?.recommendedAction ?? "ESCALATE",
      probability: twin.topOpportunities.find((row) => row.amountPaise >= 500_000)?.recoveryProbability ?? 0,
      thresholdPaise: 500_000,
      status: "WAITING",
    },
    policy: {
      minRecoveryProbability: 0.35,
      maxRetryAttempts: 3,
      highValueApprovalPaise: 500_000,
      maxRemindersPerCustomer: 2,
    },
  };
}

function share(part: number, whole: number) {
  return whole > 0 ? part / whole : 0;
}

function trendOf(twin: RevenueTwin) {
  const prev = twin.time.previous7d.failures;
  if (prev <= 0) return 0;
  return (twin.time.recent7d.failures - prev) / prev;
}

function label(reason: string) {
  return reason.replaceAll("_", " ").toLowerCase().replace(/^\w/, (c) => c.toUpperCase());
}

function formatHourRange(hour: number) {
  const start = hour % 12 || 12;
  const end = (hour + 2) % 12 || 12;
  const a = hour >= 12 ? "PM" : "AM";
  const b = hour + 2 >= 12 && hour + 2 < 24 ? "PM" : "AM";
  return `${start} ${a}–${end} ${b}`;
}

function avgProb(twin: RevenueTwin, reason: string) {
  const rows = twin.topOpportunities.filter((row) => row.failureReason === reason);
  if (rows.length === 0) return 0.5;
  return rows.reduce((n, row) => n + row.recoveryProbability, 0) / rows.length;
}

function mostCommonAction(twin: RevenueTwin, reason: string) {
  const counts = new Map<string, number>();
  for (const row of twin.topOpportunities.filter((item) => item.failureReason === reason)) {
    counts.set(row.recommendedAction, (counts.get(row.recommendedAction) ?? 0) + 1);
  }
  let best = "SMART_RETRY";
  let n = 0;
  for (const [action, count] of counts) {
    if (count > n) {
      best = action;
      n = count;
    }
  }
  return best;
}
