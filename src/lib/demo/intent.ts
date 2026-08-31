export const DEMO_COOKIE = "ra_demo";

export function isDemoCookie(value: string | undefined | null): boolean {
  return value === "1" || value === "true";
}

export type DemoIntent =
  | "recoverable"
  | "leakage"
  | "causal"
  | "prioritize"
  | "simulate_retry"
  | "recover"
  | "recommend"
  | "safety"
  | "unknown";

export function parseDemoIntent(query: string): DemoIntent {
  const q = query.trim().toLowerCase();
  if (!q) return "unknown";
  if (
    q.includes("razorpay") ||
    q.includes("settlement") ||
    q.includes("real money") ||
    q.includes("actually recover") ||
    (q.includes("live") && (q.includes("demo") || q.includes("simulat"))) ||
    q.includes("is this simulated") ||
    q.includes("fake")
  ) {
    return "safety";
  }
  if (q.includes("why") && (q.includes("combined") || q.includes("recommend") || q.includes("choose") || q.includes("strategy"))) {
    return "recommend";
  }
  if (q.includes("simulat") || (q.includes("retry") && q.includes("high"))) return "simulate_retry";
  if (q.includes("recover all") || q.includes("eligible") || q.includes("enable autopilot")) return "recover";
  if (q.includes("recoverable") || q.includes("how much") || q.includes("at risk")) return "recoverable";
  if (
    q.includes("drop") ||
    q.includes("caused") ||
    q.includes("cause") ||
    (q.includes("why") && (q.includes("revenue") || q.includes("losing") || q.includes("lost")))
  ) {
    return "causal";
  }
  if (q.includes("leak") || q.includes("losing") || q.includes("where")) return "leakage";
  if (q.includes("priorit") || q.includes("customer")) return "prioritize";
  if (q.includes("recover")) return "recover";
  return "unknown";
}
