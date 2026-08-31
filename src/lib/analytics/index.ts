import "server-only";

import { getPrisma } from "@/lib/db";
import { computeRevenueTwin } from "@/lib/revenue-twin/build";
import { calculateRecoveryRate } from "@/lib/utils/money";

export interface RecoveryMetrics {
  transactionsAnalyzed: number;
  revenueAtRiskPaise: number;
  revenueRecoveredPaise: number;
  stillRecoverablePaise: number;
  recoveryRate: number;
  aiActions: number;
}

export function emptyMetrics(): RecoveryMetrics {
  return {
    transactionsAnalyzed: 0,
    revenueAtRiskPaise: 0,
    revenueRecoveredPaise: 0,
    stillRecoverablePaise: 0,
    recoveryRate: 0,
    aiActions: 0,
  };
}

export async function getRecoveryMetrics(merchantId?: string): Promise<RecoveryMetrics> {
  const twin = await computeRevenueTwin(getPrisma(), merchantId);
  return {
    transactionsAnalyzed: twin.transactionStatistics.count,
    revenueAtRiskPaise: twin.leakage.stillAtRiskPaise,
    revenueRecoveredPaise: twin.leakage.recoveredRevenuePaise,
    stillRecoverablePaise: twin.leakage.recoverableRevenuePaise,
    recoveryRate: calculateRecoveryRate(
      twin.leakage.recoveredRevenuePaise,
      twin.leakage.stillAtRiskPaise + twin.leakage.recoveredRevenuePaise,
    ),
    aiActions: twin.recovery.actionsAttempted,
  };
}
