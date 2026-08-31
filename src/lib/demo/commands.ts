import { compareStrategiesOnTargets } from "@/lib/simulation/engine";
import { DEFAULT_MERCHANT_POLICY } from "@/lib/types";
import { formatInrCompact, formatINR, formatPercent } from "@/lib/utils/money";
import { parseDemoIntent, type DemoIntent } from "./intent";
import {
  DEMO,
  DEMO_COMPARISON,
  DEMO_RATIONALE,
  generateDemoOpportunities,
  generateDemoTargets,
} from "./snapshot";
import { buildDemoIntelligence } from "./state";
import { getDemoRuntime } from "./runtime";

export interface CommandAnswer {
  intent: DemoIntent;
  title: string;
  body: string;
  data?: unknown;
  demoAction?: "simulate" | "recover" | "none";
  source: "demo" | "live";
}

export function answerDemoCommand(query: string): CommandAnswer {
  const intent = parseDemoIntent(query);
  switch (intent) {
    case "recoverable":
      return {
        intent,
        title: "Recoverable revenue",
        body: `${formatInrCompact(DEMO.recoverablePaise)} of ${formatInrCompact(DEMO.atRiskPaise)} at risk is recoverable across ${DEMO.opportunities.toLocaleString("en-IN")} opportunities. Nothing has been recovered yet in this demo.`,
        data: { recoverablePaise: DEMO.recoverablePaise, atRiskPaise: DEMO.atRiskPaise },
        demoAction: "none",
        source: "demo",
      };
    case "leakage":
      return {
        intent,
        title: "Where revenue is leaking",
        body: `Largest pool: payment failures ${formatInrCompact(DEMO.leakage.paymentPaise)}. Checkout abandonment ${formatInrCompact(DEMO.leakage.checkoutPaise)}. Subscription ${formatInrCompact(DEMO.leakage.subscriptionPaise)}.`,
        data: DEMO.leakage,
        demoAction: "none",
        source: "demo",
      };
    case "causal": {
      const intel = buildDemoIntelligence(getDemoRuntime());
      const [primary, secondary, third] = intel.causal.causes;
      return {
        intent,
        title: "What caused the revenue drop?",
        body: `${formatInrCompact(intel.causal.declinePaise)} at risk. Primary: ${primary?.label} (${formatInrCompact(primary?.amountPaise ?? 0)}). Secondary: ${secondary?.label} (${formatInrCompact(secondary?.amountPaise ?? 0)}). Third: ${third?.label} (${formatInrCompact(third?.amountPaise ?? 0)}). ${intel.causal.recommendation}`,
        data: intel.causal,
        demoAction: "none",
        source: "demo",
      };
    }
    case "prioritize": {
      const top = generateDemoOpportunities(5).items;
      return {
        intent,
        title: "Priority customers",
        body: `Start with high expected recovery: ${top.map((row) => `${row.customer} (${formatINR(row.expectedRecoveryPaise)})`).join(", ")}.`,
        data: { items: top },
        demoAction: "none",
        source: "demo",
      };
    }
    case "simulate_retry": {
      const engine = runDemoEngine();
      const combined = DEMO_COMPARISON.find((row) => row.recommended)!;
      return {
        intent,
        title: "Simulation",
        body: `Combined recovery has the highest expected net revenue at ${formatInrCompact(combined.netRevenueImpactPaise)} (projected ${formatInrCompact(combined.expectedRecoveryPaise)}, confidence ${formatPercent(combined.confidence)}). The in-memory engine ranked ${engine.winner.strategy}.`,
        data: { story: DEMO_COMPARISON, engineWinner: engine.winner.strategy, engineNet: engine.winner.netRevenueImpactPaise },
        demoAction: "simulate",
        source: "demo",
      };
    }
    case "recover":
      return {
        intent,
        title: "Autopilot",
        body: `Ready to run ${DEMO.opportunities.toLocaleString("en-IN")} policy-gated actions. This is a simulated recovery — not a Razorpay capture.`,
        demoAction: "recover",
        source: "demo",
      };
    case "recommend":
      return {
        intent,
        title: "Why Combined",
        body: `${DEMO_RATIONALE} Projected ${formatInrCompact(DEMO.projectedPaise)} at ${formatPercent(DEMO.confidence)} confidence. Simulated — not a Razorpay capture.`,
        demoAction: "none",
        source: "demo",
      };
    case "safety":
      return {
        intent,
        title: "Demo vs live",
        body: "Every rupee in this walkthrough is simulated. DEMO MODE never settles through Razorpay. LIVE / RAZORPAY MODE uses the configured payment provider on the live twin — look at the badge on this screen.",
        demoAction: "none",
        source: "demo",
      };
    default:
      return {
        intent: "unknown",
        title: "Not in this demo dataset",
        body: "I don't have that in this demo dataset. I can answer recoverable revenue, where money is leaking, why revenue dropped, who to prioritize, why Combined won, simulate retries, or recover eligible payments.",
        demoAction: "none",
        source: "demo",
      };
  }
}

export function runDemoEngine() {
  const targets = generateDemoTargets(80);
  return compareStrategiesOnTargets(targets, new Map(), DEFAULT_MERCHANT_POLICY, [
    "SMART_RETRY",
    "PAYMENT_LINK",
    "PAYMENT_REMINDER",
    "ALTERNATE_PAYMENT_METHOD",
    "COMBINED_RECOVERY",
    "NO_ACTION",
  ]);
}
