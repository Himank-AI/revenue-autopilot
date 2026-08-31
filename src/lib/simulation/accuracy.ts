import type { PrismaClient } from "@prisma/client";

import { calculateRecoveryRate } from "@/lib/utils/money";
import { resolveMerchantId } from "@/lib/revenue-twin/build";
import type { PredictionAccuracy } from "./types";

/**
 * predictedRecovery vs actualRecovery from persisted SimulationRun + RecoveryResult.
 * Accuracy is 1 − |predicted − actual| / max(predicted, actual, 1).
 */
export async function measurePredictionAccuracy(
  db: PrismaClient,
  merchantId?: string,
): Promise<PredictionAccuracy> {
  const id = await resolveMerchantId(db, merchantId);
  const runs = await db.simulationRun.findMany({
    where: { opportunity: { merchantId: id } },
    include: {
      opportunity: {
        include: {
          transaction: {
            include: {
              actions: { include: { recoveryResult: true } },
            },
          },
        },
      },
    },
  });

  let predictedRecoveryPaise = 0;
  let actualRecoveryPaise = 0;
  let samples = 0;
  let accuracySum = 0;

  for (const run of runs) {
    const results = run.opportunity.transaction.actions
      .map((action) => action.recoveryResult)
      .filter((row): row is NonNullable<typeof row> => Boolean(row));
    if (results.length === 0) continue;
    const actual = results.reduce((sum, row) => sum + row.recoveredAmountPaise, 0);
    const predicted = run.predictedAmountPaise;
    predictedRecoveryPaise += predicted;
    actualRecoveryPaise += actual;
    samples += 1;
    const denom = Math.max(predicted, actual, 1);
    accuracySum += 1 - Math.abs(predicted - actual) / denom;
  }

  return {
    samples,
    predictedRecoveryPaise,
    actualRecoveryPaise,
    predictionAccuracy: samples === 0 ? 0 : accuracySum / samples,
  };
}

export function predictionAccuracyFromTotals(predictedPaise: number, actualPaise: number): number {
  const denom = Math.max(predictedPaise, actualPaise, 1);
  return 1 - Math.abs(predictedPaise - actualPaise) / denom;
}

export function recoveryRateFromActual(actualPaise: number, attemptedPaise: number): number {
  return calculateRecoveryRate(actualPaise, attemptedPaise);
}
