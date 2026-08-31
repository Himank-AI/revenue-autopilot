import type { FailureReason, RecoveryAction, SimulationStrategy } from "@/lib/types";

export interface TwinNode {
  id: string;
  label: string;
  amountPaise: number;
  count: number;
  share: number;
  trend: number;
  recoverablePaise: number;
  kind: "root" | "channel" | "leak" | "pool" | "act" | "recovered";
}

export interface FailureSlice {
  reason: FailureReason | string;
  count: number;
  amountPaise: number;
  recoverablePaise: number;
  probability: number;
  action: RecoveryAction | string;
  trend: number;
  peakHours?: string;
}

export interface RadarItem {
  id: string;
  tone: "HIGH" | "GROWING" | "EMERGING";
  title: string;
  atRiskPaise: number;
  recoverablePaise: number;
  probability: number | null;
  trend: number | null;
  href: string;
}

export interface DecisionSignal {
  ok: boolean;
  text: string;
}

export interface IntelligenceDecision {
  strategy: SimulationStrategy | string;
  transactions: number;
  revenueExposedPaise: number;
  expectedRecoveryPaise: number;
  costPaise: number;
  netPaise: number;
  confidence: number;
  risk: "LOW" | "MEDIUM" | "HIGH";
  why: string;
  signals: DecisionSignal[];
  guardrails: DecisionSignal[];
}

export interface CausalBreakdown {
  declinePaise: number;
  causes: { label: string; amountPaise: number; share: number }[];
  recommendation: string;
}

export interface AccuracyView {
  predictedPaise: number;
  actualPaise: number;
  accuracy: number;
  byAction: { action: string; predictedPaise: number; actualPaise: number }[];
}

export interface ReasoningEvent {
  stage: string;
  summary: string;
  atOffsetMin: number;
}

export interface ApprovalItem {
  transactionId: string;
  customer: string;
  amountPaise: number;
  reason: string;
  action: string;
  probability: number;
  thresholdPaise: number;
  status: "WAITING" | "APPROVED" | "REJECTED";
}

export interface IntelligencePayload {
  detected: string;
  nodes: TwinNode[];
  failures: FailureSlice[];
  radar: RadarItem[];
  decision: IntelligenceDecision;
  causal: CausalBreakdown;
  accuracy: AccuracyView;
  learned: { action: string; before: number; after: number }[];
  reasoning: ReasoningEvent[];
  approval: ApprovalItem;
  policy: {
    minRecoveryProbability: number;
    maxRetryAttempts: number;
    highValueApprovalPaise: number;
    maxRemindersPerCustomer: number;
  };
}
