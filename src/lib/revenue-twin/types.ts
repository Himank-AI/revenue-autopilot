import type {
  CustomerSegment,
  FailureReason,
  PaymentMethod,
  RecoveryAction,
  RiskLevel,
} from "@/lib/types";

export interface MoneyMetric {
  paise: number;
  label: string;
}

export interface RevenueLeakage {
  totalAttemptedPaise: number;
  successfulRevenuePaise: number;
  failedRevenuePaise: number;
  abandonedCheckoutPaise: number;
  subscriptionFailurePaise: number;
  recoverableRevenuePaise: number;
  recoveredRevenuePaise: number;
  stillAtRiskPaise: number;
  captureRate: number;
  recoveryRate: number;
}

export interface TransactionStatistics {
  count: number;
  byStatus: Record<string, { count: number; amountPaise: number }>;
  averageTicketPaise: number;
  medianTicketPaise: number;
}

export interface PaymentMethodPerformance {
  method: PaymentMethod;
  attempts: number;
  successes: number;
  failures: number;
  successRate: number;
  failureRate: number;
  averageTicketPaise: number;
  recoveredPaise: number;
  recoveryRate: number;
  recoveredRevenuePaise: number;
  failureDistribution: Partial<Record<FailureReason, number>>;
}

export interface FailureDistributionRow {
  reason: FailureReason;
  count: number;
  amountPaise: number;
  shareOfFailedAmount: number;
}

export interface SegmentSnapshot {
  segment: CustomerSegment;
  customerCount: number;
  lifetimeValuePaise: number;
  atRiskPaise: number;
}

export interface DetectedPattern {
  id: string;
  title: string;
  detail: string;
  severity: RiskLevel;
  amountPaise: number;
  evidence: Record<string, unknown>;
}

export interface HourBucket {
  hour: number;
  failures: number;
  amountPaise: number;
}

export interface WeekdayBucket {
  weekday: string;
  failures: number;
  amountPaise: number;
}

export interface TrendWindow {
  label: string;
  failures: number;
  amountPaise: number;
}

export interface TimeIntelligence {
  byHour: HourBucket[];
  byWeekday: WeekdayBucket[];
  recent7d: TrendWindow;
  previous7d: TrendWindow;
  failureClusters: { date: string; failures: number; amountPaise: number; spike: boolean }[];
  medianHoursToRecover: number | null;
}

export interface RecoveryPerformance {
  actionsAttempted: number;
  actionsSucceeded: number;
  recoveredPaise: number;
  attemptedPaise: number;
  winRate: number;
  byAction: Partial<Record<RecoveryAction, { count: number; recoveredPaise: number }>>;
}

export interface LeakageSource {
  reason: FailureReason | "ABANDONED_CHECKOUT" | "SUBSCRIPTION";
  amountPaise: number;
  count: number;
}

export interface OpportunitySummary {
  transactionId: string;
  customerId: string;
  amountPaise: number;
  estimatedRecoveryPaise: number;
  recoveryScore: number;
  recoveryProbability: number;
  recommendedAction: RecoveryAction;
  failureReason: FailureReason | null;
}

export interface MerchantTwinMetrics {
  merchantId: string;
  name: string;
  businessType: string;
  currency: string;
  customerCount: number;
  subscriberCount: number;
}

export interface CustomerProfile {
  id: string;
  name: string;
  email: string;
  phone: string;
  lifetimeValuePaise: number;
  transactionCount: number;
  successfulPayments: number;
  failedPayments: number;
  successRatio: number;
  preferredPaymentMethod: PaymentMethod;
  riskLevel: RiskLevel;
  segments: CustomerSegment[];
  openAtRiskPaise: number;
  subscriptionStatus: string | null;
}

export interface RevenueTwin {
  merchant: MerchantTwinMetrics;
  builtAt: string;
  leakage: RevenueLeakage;
  transactionStatistics: TransactionStatistics;
  paymentMethods: PaymentMethodPerformance[];
  failureDistributions: FailureDistributionRow[];
  checkoutAbandonment: {
    sessions: number;
    afterPaymentSelection: number;
    amountPaise: number;
  };
  subscriptionFailures: {
    pastDue: number;
    failureValuePaise: number;
    repeatFailureCustomers: number;
  };
  segments: SegmentSnapshot[];
  recovery: RecoveryPerformance;
  patterns: DetectedPattern[];
  time: TimeIntelligence;
  topOpportunities: OpportunitySummary[];
}

export interface TwinQueryOptions {
  merchantId?: string;
  limit?: number;
}
