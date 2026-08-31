import type {
  AIActionStatus,
  AgentEventType,
  CheckoutEventType,
  FailureReason,
  PaymentMethod,
  RecoveryAction,
  RecoveryOpportunityStatus,
  RiskLevel,
  SubscriptionStatus,
  TransactionStatus,
} from "@/lib/types";

export type PaymentProviderMode = "mock" | "razorpay";

export type ProviderPaymentStatus =
  | "created"
  | "authorized"
  | "captured"
  | "failed"
  | "refunded"
  | "unknown";

export interface ProviderPayment {
  id: string;
  orderId: string | null;
  customerId: string | null;
  amountPaise: number;
  currency: string;
  status: ProviderPaymentStatus;
  failureReason: string | null;
  method: string | null;
  createdAt: string;
}

export interface ProviderCustomer {
  id: string;
  name?: string;
  email?: string;
  phone?: string;
}

export interface ProviderResult {
  ok: boolean;
  provider: PaymentProviderMode;
  operation: string;
  paymentId?: string;
  paymentLink?: string;
  status?: string;
  error?: string;
  payload?: Record<string, unknown>;
}

export interface CreatePaymentLinkInput {
  amountPaise: number;
  customer: ProviderCustomer;
  note: string;
}

export interface SendReminderInput {
  customer: ProviderCustomer;
  message: string;
  channel?: "whatsapp" | "sms" | "email";
}

export interface Paged<T> {
  items: T[];
  total: number;
  limit: number;
  offset: number;
}

export interface TransactionQuery {
  merchantId?: string;
  status?: TransactionStatus;
  customerId?: string;
  q?: string;
  limit?: number;
  offset?: number;
}

export interface CustomerQuery {
  merchantId?: string;
  q?: string;
  limit?: number;
  offset?: number;
}

export interface SubscriptionQuery {
  merchantId?: string;
  status?: SubscriptionStatus;
  limit?: number;
  offset?: number;
}

export interface TransactionRecord {
  id: string;
  merchantId: string;
  customerId: string;
  orderId: string;
  paymentId: string;
  amountPaise: number;
  currency: string;
  status: TransactionStatus;
  paymentMethod: PaymentMethod;
  failureReason: FailureReason | null;
  createdAt: string;
  updatedAt: string;
  recoveryScore: number;
  recoveryProbability: number;
  estimatedRecoverableAmountPaise: number;
  recommendedAction: RecoveryAction | null;
  riskLevel: RiskLevel;
  customer?: CustomerRecord;
  attempts?: PaymentAttemptRecord[];
  opportunity?: OpportunityRecord | null;
}

export interface CustomerRecord {
  id: string;
  merchantId: string;
  name: string;
  email: string;
  phone: string;
  lifetimeValuePaise: number;
  transactionCount: number;
  successfulPayments: number;
  failedPayments: number;
  preferredPaymentMethod: PaymentMethod;
  riskLevel: RiskLevel;
  createdAt: string;
  updatedAt: string;
  nextBestAction?: RecoveryAction;
  nextBestReason?: string;
}

export interface SubscriptionRecord {
  id: string;
  merchantId: string;
  customerId: string;
  amountPaise: number;
  status: SubscriptionStatus;
  nextBillingDate: string;
  failureCount: number;
  lastPaymentStatus: TransactionStatus;
  createdAt: string;
  updatedAt: string;
}

export interface PaymentAttemptRecord {
  id: string;
  transactionId: string;
  attemptNumber: number;
  status: TransactionStatus;
  paymentMethod: PaymentMethod;
  failureReason: FailureReason | null;
  timestamp: string;
}

export interface OpportunityRecord {
  id: string;
  transactionId: string;
  recoveryScore: number;
  recoveryProbability: number;
  estimatedRecoveryPaise: number;
  priority: number;
  recommendedAction: RecoveryAction;
  reasoning: string;
  status: RecoveryOpportunityStatus;
}

export interface AIActionRecord {
  id: string;
  transactionId: string;
  actionType: RecoveryAction;
  confidence: number;
  reason: string;
  status: AIActionStatus;
  executedAt: string | null;
  result: string | null;
  attemptedAmountPaise: number;
  recoveredAmountPaise: number;
}

export interface RecoveryResultRecord {
  id: string;
  actionId: string;
  success: boolean;
  attemptedAmountPaise: number;
  recoveredAmountPaise: number;
  failureReason: FailureReason | null;
  timestamp: string;
}

export interface AgentEventRecord {
  id: string;
  type: AgentEventType;
  transactionId: string | null;
  actionId: string | null;
  message: string;
  metadata: unknown;
  timestamp: string;
}

export interface IssuedPaymentLink {
  id: string;
  url: string;
  amount: number;
  currency: string;
  status: string;
  expiresAt: string | null;
  transactionId: string;
  mock: boolean;
}

/** @deprecated Prefer IssuedPaymentLink — mock links set `mock: true`. */
export type MockPaymentLink = IssuedPaymentLink & { mock: true; currency: "INR" };

export interface PaymentLinkResult {
  ok: boolean;
  provider: PaymentProviderMode;
  link: IssuedPaymentLink;
  attempt: PaymentAttemptRecord;
  action: AIActionRecord;
  event: AgentEventRecord;
  transaction: TransactionRecord;
}

export interface RetryPaymentResult {
  ok: boolean;
  provider: PaymentProviderMode;
  success: boolean;
  probability: number;
  transaction: TransactionRecord;
  attempt: PaymentAttemptRecord;
  action: AIActionRecord;
  recoveryResult: RecoveryResultRecord;
  event: AgentEventRecord;
}

export interface CheckoutEventRecord {
  id: string;
  eventType: CheckoutEventType;
  sessionId: string;
  productValuePaise: number;
  timestamp: string;
}

/**
 * Single seam between the product and a payment rail.
 * UI and agent code must depend on this interface — never on Razorpay SDKs.
 */
export interface PaymentProvider {
  readonly mode: PaymentProviderMode;

  listPayments(limit?: number): Promise<ProviderPayment[]>;
  getPayment(paymentId: string): Promise<ProviderPayment | null>;
  sendReminder(input: SendReminderInput): Promise<ProviderResult>;

  getTransactions(query?: TransactionQuery): Promise<Paged<TransactionRecord>>;
  getTransaction(id: string): Promise<TransactionRecord | null>;
  getCustomers(query?: CustomerQuery): Promise<Paged<CustomerRecord>>;
  getCustomer(id: string): Promise<CustomerRecord | null>;
  getSubscriptions(query?: SubscriptionQuery): Promise<Paged<SubscriptionRecord>>;
  getPaymentAttempts(transactionId: string): Promise<PaymentAttemptRecord[]>;
  createPaymentLink(transactionId: string): Promise<PaymentLinkResult>;
  retryPayment(transactionId: string): Promise<RetryPaymentResult>;
  getPaymentStatus(transactionId: string): Promise<TransactionStatus>;
}
