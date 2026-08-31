import type { PrismaClient } from "@prisma/client";

import { istHour } from "@/lib/utils/ist";
import { resolveMerchantId } from "@/lib/revenue-twin/build";
import { measurePredictionAccuracy } from "@/lib/simulation/accuracy";

interface Count {
  ok: number;
  n: number;
  recoveredPaise: number;
}

export interface LearnedRates {
  byAction: { action: string; successRate: number; n: number; recoveredPaise: number }[];
  byFailure: { failureReason: string; successRate: number; n: number }[];
  byMethod: { paymentMethod: string; successRate: number; n: number }[];
  byHour: { hour: number; successRate: number; n: number }[];
  predictionAccuracy: number;
  samples: number;
}

export async function learnFromOutcomes(db: PrismaClient, merchantId?: string): Promise<LearnedRates> {
  const id = await resolveMerchantId(db, merchantId);
  const results = await db.recoveryResult.findMany({
    where: { action: { transaction: { merchantId: id } } },
    include: {
      action: {
        include: {
          transaction: { select: { failureReason: true, paymentMethod: true } },
        },
      },
    },
  });

  const actionStats = new Map<string, Count>();
  const failureStats = new Map<string, Count>();
  const methodStats = new Map<string, Count>();
  const hourStats = new Map<number, Count>();

  for (const row of results) {
    bump(actionStats, row.action.actionType, row.success, row.recoveredAmountPaise);
    if (row.action.transaction.failureReason) {
      bump(failureStats, row.action.transaction.failureReason, row.success);
    }
    bump(methodStats, row.action.transaction.paymentMethod, row.success);
    bump(hourStats, istHour(row.timestamp), row.success);
  }

  const accuracy = await measurePredictionAccuracy(db, id);

  return {
    byAction: serialize(actionStats).map((row) => ({
      action: row.key,
      successRate: row.successRate,
      n: row.n,
      recoveredPaise: row.recoveredPaise,
    })),
    byFailure: serialize(failureStats).map((row) => ({
      failureReason: row.key,
      successRate: row.successRate,
      n: row.n,
    })),
    byMethod: serialize(methodStats).map((row) => ({
      paymentMethod: row.key,
      successRate: row.successRate,
      n: row.n,
    })),
    byHour: serialize(hourStats)
      .sort((a, b) => Number(a.key) - Number(b.key))
      .map((row) => ({
        hour: Number(row.key),
        successRate: row.successRate,
        n: row.n,
      })),
    predictionAccuracy: accuracy.predictionAccuracy,
    samples: results.length,
  };
}

function bump<K>(map: Map<K, Count>, key: K, success: boolean, recoveredPaise = 0) {
  const cur = map.get(key) ?? { ok: 0, n: 0, recoveredPaise: 0 };
  cur.n += 1;
  if (success) cur.ok += 1;
  cur.recoveredPaise += recoveredPaise;
  map.set(key, cur);
}

function serialize<K>(map: Map<K, Count>) {
  return [...map.entries()].map(([key, stats]) => ({
    key: String(key),
    successRate: stats.n ? stats.ok / stats.n : 0,
    n: stats.n,
    recoveredPaise: stats.recoveredPaise,
  }));
}
