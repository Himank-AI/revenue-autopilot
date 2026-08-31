import type { FailureReason, MerchantPolicy, RecoveryAction, SimulationStrategy } from "@/lib/types";
import type { CustomerFriction } from "./effects";

export interface SimulationTarget {
  transactionId: string;
  amountPaise: number;
  failureReason: FailureReason | null;
  recoveryProbability: number;
  retryCount: number;
  riskLevel: string;
  customerId: string;
  lifetimeValuePaise: number;
}

export interface SimulateStrategyInput {
  merchantId?: string;
  from?: Date;
  to?: Date;
  transactionIds?: string[];
  strategy: SimulationStrategy;
  minProbability?: number;
  highValueOnly?: boolean;
  highValueFloorPaise?: number;
  policy?: MerchantPolicy;
}

export interface TransactionActionProjection {
  transactionId: string;
  strategy: SimulationStrategy;
  executableAction: RecoveryAction;
  baseProbability: number;
  projectedProbability: number;
  expectedRecoveryPaise: number;
  estimatedCostPaise: number;
  riskImpact: number;
  customerImpact: CustomerFriction;
  netRevenueImpactPaise: number;
  policyAllowed: boolean;
}

export interface StrategySimulation {
  strategy: SimulationStrategy;
  transactionsAffected: number;
  transactionsSkippedByPolicy: number;
  revenueAtRiskPaise: number;
  expectedRecoveryPaise: number;
  expectedRecoveryRate: number;
  estimatedCostPaise: number;
  riskImpact: number;
  customerImpact: CustomerFriction;
  netRevenueImpactPaise: number;
  confidence: number;
  projections: TransactionActionProjection[];
}

export interface StrategyComparison {
  results: StrategySimulation[];
  winner: StrategySimulation;
}

export interface WhatIfQuestion {
  id: "retry_high_probability" | "payment_links" | "high_value_only" | "combined_retry_and_alternate";
  label: string;
}

export interface PredictionAccuracy {
  samples: number;
  predictedRecoveryPaise: number;
  actualRecoveryPaise: number;
  predictionAccuracy: number;
}
