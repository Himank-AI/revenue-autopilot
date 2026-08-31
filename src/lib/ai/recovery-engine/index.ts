import "server-only";

import { getPrisma } from "@/lib/db";
import {
  analyzeAllRecoverableTransactions as analyzeAllWithClient,
  analyzeTransaction as analyzeOneWithClient,
  analyzeTransactions as analyzeManyWithClient,
} from "./analyze";

export { SCORE_WEIGHTS } from "./weights";
export { recommendRecoveryAction } from "./actions";
export { generateRecoveryReasoning } from "./reasoning";
export {
  calculateRecoveryScore,
  calculateRecoveryProbability,
  estimateRecoverableRevenue,
} from "./score";
export { analyzeSignals } from "./analyze";
export type { RecoveryAnalysis, RecoverySignals, FactorScore, PersistedAnalysis } from "./types";

function db() {
  return getPrisma();
}

export async function analyzeTransaction(transactionId: string) {
  return analyzeOneWithClient(db(), transactionId);
}

export async function analyzeTransactions(transactionIds: string[]) {
  return analyzeManyWithClient(db(), transactionIds);
}

export async function analyzeAllRecoverableTransactions(merchantId?: string) {
  return analyzeAllWithClient(db(), merchantId);
}

export { analyzeAllWithClient, analyzeOneWithClient };
