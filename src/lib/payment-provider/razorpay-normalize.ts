import type { FailureReason, PaymentMethod, TransactionStatus } from "@/lib/types";
import type { ProviderPayment, ProviderPaymentStatus } from "./types";

/** Razorpay Payment entity — fields documented on GET /v1/payments/:id */
export interface RazorpayPaymentEntity {
  id: string;
  entity?: string;
  amount: number;
  currency?: string | null;
  status: string;
  order_id?: string | null;
  invoice_id?: string | null;
  method?: string | null;
  captured?: boolean;
  description?: string | null;
  email?: string | null;
  contact?: string | null;
  customer_id?: string | null;
  error_code?: string | null;
  error_description?: string | null;
  error_reason?: string | null;
  error_source?: string | null;
  error_step?: string | null;
  created_at?: number;
  notes?: Record<string, string> | unknown[] | null;
}

export interface RazorpayPaymentLinkEntity {
  id: string;
  short_url?: string;
  amount: number;
  currency?: string;
  status?: string;
  expire_by?: number | null;
  reference_id?: string | null;
}

export interface RazorpayCollection<T> {
  entity: "collection";
  count: number;
  items: T[];
}

export function isRazorpayPaymentId(id: string): boolean {
  return id.startsWith("pay_");
}

export function isRazorpayPaymentLinkId(id: string): boolean {
  return id.startsWith("plink_");
}

export function mapRazorpayStatus(status: string, captured?: boolean): TransactionStatus {
  if (status === "captured" || captured) return "SUCCESS";
  if (status === "refunded") return "REFUNDED";
  if (status === "failed") return "FAILED";
  return "PENDING";
}

export function mapRazorpayProviderStatus(status: string): ProviderPaymentStatus {
  if (status === "captured" || status === "authorized" || status === "created" || status === "refunded" || status === "failed") {
    return status;
  }
  return "unknown";
}

export function mapRazorpayMethod(method: string | null | undefined): PaymentMethod {
  switch (method) {
    case "upi":
      return "UPI";
    case "netbanking":
      return "NETBANKING";
    case "wallet":
    case "emi":
    case "cardless_emi":
    case "paylater":
      return "WALLET";
    case "card":
    default:
      return "CARD";
  }
}

export function mapRazorpayFailure(entity: RazorpayPaymentEntity): FailureReason | null {
  if (entity.status !== "failed" && !entity.error_reason && !entity.error_code) return null;
  const hay = `${entity.error_reason ?? ""} ${entity.error_step ?? ""} ${entity.error_description ?? ""} ${entity.error_code ?? ""}`.toLowerCase();
  if (hay.includes("insufficient")) return "INSUFFICIENT_FUNDS";
  if (hay.includes("expired")) return "CARD_EXPIRED";
  if (hay.includes("otp") || hay.includes("auth")) return "AUTHENTICATION_FAILURE";
  if (hay.includes("timeout")) return "GATEWAY_TIMEOUT";
  if (hay.includes("network")) return "NETWORK_FAILURE";
  if (hay.includes("upi")) return "UPI_FAILURE";
  if (hay.includes("subscription")) return "SUBSCRIPTION_FAILURE";
  return "BANK_DECLINE";
}

export function notesRecord(notes: RazorpayPaymentEntity["notes"]): Record<string, string> {
  if (!notes || Array.isArray(notes)) return {};
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(notes)) {
    if (typeof value === "string") out[key] = value;
  }
  return out;
}

export function toProviderPaymentFromRazorpay(entity: RazorpayPaymentEntity): ProviderPayment {
  return {
    id: entity.id,
    orderId: entity.order_id ?? null,
    customerId: entity.customer_id ?? null,
    amountPaise: entity.amount,
    currency: entity.currency || "INR",
    status: mapRazorpayProviderStatus(entity.status),
    failureReason: mapRazorpayFailure(entity),
    method: entity.method ?? null,
    createdAt: entity.created_at ? new Date(entity.created_at * 1000).toISOString() : new Date().toISOString(),
  };
}

export function customerNameFromPayment(entity: RazorpayPaymentEntity): string {
  const notes = notesRecord(entity.notes);
  if (notes.name) return notes.name;
  if (entity.email) return entity.email.split("@")[0] ?? "Razorpay customer";
  if (entity.contact) return entity.contact;
  return "Razorpay customer";
}
