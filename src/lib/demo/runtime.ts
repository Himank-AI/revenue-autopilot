import {
  DEMO,
  demoHero,
  generateDemoCustomers,
  generateDemoOpportunities,
  generateDemoTransactionDetail,
  generateDemoTransactions,
} from "./snapshot";
import { buildDemoIntelligence } from "./state";

export interface DemoRuntime {
  recoveredPaise: number;
  completed: boolean;
  approval: "WAITING" | "APPROVED" | "REJECTED";
}

const runtime: DemoRuntime = {
  recoveredPaise: 0,
  completed: false,
  approval: "WAITING",
};

export function getDemoRuntime(): DemoRuntime {
  return { ...runtime };
}

export function resetDemoRuntime() {
  runtime.recoveredPaise = 0;
  runtime.completed = false;
  runtime.approval = "WAITING";
  return getDemoRuntime();
}

export function completeDemoRuntime() {
  runtime.recoveredPaise = DEMO.recoveredFinalPaise;
  runtime.completed = true;
  return getDemoRuntime();
}

export function setDemoApproval(status: DemoRuntime["approval"]) {
  runtime.approval = status;
  return getDemoRuntime();
}

export function demoDashboardPayload() {
  const { recoveredPaise, completed } = runtime;
  const hero = demoHero(recoveredPaise);
  const intelligence = buildDemoIntelligence(runtime);
  return {
    ok: true as const,
    demo: true,
    disclaimer: DEMO.disclaimer,
    window: "7d" as const,
    hero,
    series: DEMO.rampPaise.map((recovered, i) => ({
      t: `2026-08-${String(25 + i).padStart(2, "0")}`,
      atRisk: DEMO.atRiskPaise,
      expected: DEMO.projectedPaise,
      recovered: completed ? Math.min(recovered, recoveredPaise) : 0,
    })),
    insight: {
      headline: intelligence.detected,
      detail: intelligence.causal.recommendation,
      patternId: "demo-bank-cluster",
      delta: 0.18,
    },
    flow: {
      checkoutPaise: DEMO.leakage.checkoutPaise,
      paymentFailedPaise: DEMO.leakage.paymentPaise,
      subscriptionPaise: DEMO.leakage.subscriptionPaise,
      recoveryPaise: DEMO.recoverablePaise,
      recoveredPaise,
      successfulPaise: DEMO.processedPaise - DEMO.atRiskPaise,
    },
    beforeAfter: {
      withoutAiAtRiskPaise: DEMO.atRiskPaise,
      withoutAiRecoveredPaise: 0,
      withAiRecoveredPaise: recoveredPaise,
      withAiRecoveryRate: recoveredPaise / DEMO.recoverablePaise,
    },
    merchant: { merchantId: "merch_meadowbox", name: "Meadowbox Wellness", businessType: "D2C", currency: "INR" },
    patterns: [
      {
        id: "demo-bank-cluster",
        title: "Bank / rail failures clustered in time",
        detail: "Temporary declines dominate today's leakage.",
        severity: "MEDIUM",
        amountPaise: DEMO.leakage.paymentPaise,
      },
    ],
    methods: [],
    intelligence,
    builtAt: new Date().toISOString(),
  };
}

export function demoRecoveryPayload(limit = 40, offset = 0, q?: string) {
  return { ok: true as const, demo: true, ...generateDemoOpportunities(limit, offset, q) };
}

export function demoActivityPayload() {
  const intel = buildDemoIntelligence(runtime);
  const items = intel.reasoning.map((row) => ({
    type: row.stage,
    message: row.summary,
    timestamp: iso(row.atOffsetMin),
  }));
  return { ok: true as const, demo: true, items };
}

export function demoTransactionsPayload(limit = 40, offset = 0, status?: string, q?: string) {
  return { ok: true as const, demo: true, disclaimer: DEMO.disclaimer, ...generateDemoTransactions(limit, offset, status, q) };
}

export function demoCustomersPayload(limit = 40, offset = 0, q?: string) {
  return { ok: true as const, demo: true, disclaimer: DEMO.disclaimer, ...generateDemoCustomers(limit, offset, q) };
}

export function demoTransactionDetailPayload(id: string) {
  return { ok: true as const, demo: true, disclaimer: DEMO.disclaimer, ...generateDemoTransactionDetail(id) };
}

export function demoPaymentActionPayload(id: string, kind: "retry" | "link") {
  return {
    ok: true as const,
    demo: true,
    disclaimer: DEMO.disclaimer,
    paymentId: id,
    status: "simulated",
    action: kind,
    message:
      kind === "retry"
        ? "Simulated smart retry queued. Not sent to Razorpay."
        : "Simulated payment link created. Not a Razorpay payment link.",
  };
}

function iso(minutesOffset: number) {
  return new Date(Date.now() + minutesOffset * 60_000).toISOString();
}
