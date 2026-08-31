import { formatINR, formatPercent } from "@/lib/utils/money";
import { isTemporaryFailure } from "./actions";
import type { FactorScore, RecoverySignals } from "./types";
import type { RecoveryAction } from "@/lib/types";

export function generateRecoveryReasoning(params: {
  probability: number;
  action: RecoveryAction;
  signals: RecoverySignals;
  factors: FactorScore[];
}): string {
  const { probability, action, signals, factors } = params;
  const total = signals.successfulPayments + signals.failedPayments;
  const history =
    total === 0
      ? "this customer has no prior captured payments"
      : `the customer has successfully completed ${signals.successfulPayments} of ${total} previous payments`;

  const failure = (signals.failureReason ?? "UNKNOWN").replaceAll("_", " ").toLowerCase();
  const transient = isTemporaryFailure(signals.failureReason)
    ? `the current failure is a temporary ${failure}`
    : `the current failure is ${failure}`;

  const histFactor = factors.find((f) => f.factor === "historicalRecoveryPattern");
  const similar =
    histFactor && histFactor.score >= 55
      ? "similar transactions have a strong retry recovery rate"
      : "similar failures recover only some of the time";

  const band = probability >= 0.6 ? "high" : probability >= 0.35 ? "moderate" : "low";

  return (
    `Recovery probability is ${band} (${formatPercent(probability, 0)}) because ${history}, ${transient}, ` +
    `and ${similar}. Ticket ${formatINR(signals.amountPaise)}. Recommended action: ${action}.`
  );
}
