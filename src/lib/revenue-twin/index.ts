import "server-only";

import { getPrisma } from "@/lib/db";
import {
  computeCustomerProfile,
  computeFailureDistribution,
  computeLeakage,
  computeMethodPerformance,
  computeRevenueTwin,
  resolveMerchantId,
  segmentCustomers,
} from "./build";
import * as q from "./queries";
import type { RevenueLeak, TwinSnapshot } from "./legacy";
import type { RevenueTwin } from "./types";

export type {
  RevenueTwin,
  RevenueLeakage,
  CustomerProfile,
  DetectedPattern,
  PaymentMethodPerformance,
  OpportunitySummary,
  LeakageSource,
} from "./types";
export type { RevenueLeak, TwinSnapshot } from "./legacy";

export {
  computeRevenueTwin,
  computeLeakage,
  computeMethodPerformance,
  computeFailureDistribution,
  segmentCustomers,
  resolveMerchantId,
};

function db() {
  return getPrisma();
}

export async function buildRevenueTwin(merchantId?: string): Promise<RevenueTwin> {
  return computeRevenueTwin(db(), merchantId);
}

export async function getRevenueTwin(merchantId?: string): Promise<RevenueTwin> {
  return computeRevenueTwin(db(), merchantId);
}

export async function updateRevenueTwin(merchantId?: string): Promise<RevenueTwin> {
  return computeRevenueTwin(db(), merchantId);
}

export async function analyzeRevenueLeakage(merchantId?: string) {
  const twin = await computeRevenueTwin(db(), merchantId);
  return twin.leakage;
}

export async function getCustomerProfile(customerId: string) {
  return computeCustomerProfile(db(), customerId);
}

export async function getPaymentMethodPerformance(merchantId?: string) {
  const twin = await computeRevenueTwin(db(), merchantId);
  return twin.paymentMethods;
}

export async function getFailurePatterns(merchantId?: string) {
  const twin = await computeRevenueTwin(db(), merchantId);
  return { distributions: twin.failureDistributions, patterns: twin.patterns, time: twin.time };
}

export async function getRecoveryPatterns(merchantId?: string) {
  const twin = await computeRevenueTwin(db(), merchantId);
  return { recovery: twin.recovery, opportunities: twin.topOpportunities };
}

export async function getRevenueAtRisk(merchantId?: string) {
  return q.getRevenueAtRisk(db(), { merchantId });
}

export async function getRecoverableRevenue(merchantId?: string) {
  return q.getRecoverableRevenue(db(), { merchantId });
}

export async function getTopLeakageSources(merchantId?: string, limit = 5) {
  return q.getTopLeakageSources(db(), { merchantId, limit });
}

export async function getHighestValueRecoveryOpportunities(merchantId?: string, limit = 20) {
  return q.getHighestValueRecoveryOpportunities(db(), { merchantId, limit });
}

export async function getBestRecoveryActions(merchantId?: string) {
  return q.getBestRecoveryActions(db(), { merchantId });
}

export async function getCustomerRiskProfile(customerId: string) {
  return q.getCustomerRiskProfile(db(), customerId);
}

export function emptyTwinSnapshot(merchantId: string): TwinSnapshot {
  return {
    merchantId,
    paymentsIngested: 0,
    leaks: [],
    atRiskPaise: 0,
    recoveredPaise: 0,
  };
}

export async function getTwinSnapshot(merchantId: string): Promise<TwinSnapshot> {
  const twin = await computeRevenueTwin(db(), merchantId);
  const leaks: RevenueLeak[] = twin.failureDistributions.slice(0, 12).map((row) => ({
    paymentId: row.reason,
    amountPaise: row.amountPaise,
    failureReason: row.reason,
    recoverable: row.reason !== "CARD_EXPIRED",
  }));
  return {
    merchantId: twin.merchant.merchantId,
    paymentsIngested: twin.transactionStatistics.count,
    leaks,
    atRiskPaise: twin.leakage.stillAtRiskPaise,
    recoveredPaise: twin.leakage.recoveredRevenuePaise,
  };
}
