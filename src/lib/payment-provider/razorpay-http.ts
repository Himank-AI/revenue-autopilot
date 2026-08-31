import { AppError } from "@/lib/utils/errors";

const RAZORPAY_API_BASE = "https://api.razorpay.com/v1";

export interface RazorpayCredentials {
  keyId: string;
  keySecret: string;
}

export interface RazorpayErrorBody {
  error?: {
    code?: string;
    description?: string;
    reason?: string;
    source?: string;
    step?: string;
  };
}

export async function razorpayRequest<T>(
  credentials: RazorpayCredentials,
  method: "GET" | "POST" | "PATCH",
  path: string,
  body?: unknown,
  fetchImpl: typeof fetch = fetch,
): Promise<T> {
  const auth = Buffer.from(`${credentials.keyId}:${credentials.keySecret}`).toString("base64");
  const response = await fetchImpl(`${RAZORPAY_API_BASE}${path}`, {
    method,
    headers: {
      Authorization: `Basic ${auth}`,
      "Content-Type": "application/json",
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store",
  });

  const text = await response.text();
  let parsed: unknown = null;
  if (text) {
    try {
      parsed = JSON.parse(text) as unknown;
    } catch {
      parsed = { raw: text };
    }
  }

  if (!response.ok) {
    const err = parsed as RazorpayErrorBody;
    const description = err.error?.description ?? `Razorpay ${method} ${path} failed (${response.status})`;
    throw new AppError("razorpay_error", description, response.status >= 400 && response.status < 500 ? response.status : 502);
  }

  return parsed as T;
}

/** Official: GET /v1/payments */
export function listPaymentsPath(count: number, skip = 0): string {
  const safeCount = Math.min(100, Math.max(1, count));
  return `/payments?count=${safeCount}&skip=${Math.max(0, skip)}`;
}

/** Official: GET /v1/payments/:id */
export function paymentByIdPath(id: string): string {
  return `/payments/${encodeURIComponent(id)}`;
}

/** Official: POST /v1/payment_links */
export const CREATE_PAYMENT_LINK_PATH = "/payment_links";

/** Official: GET /v1/payment_links/:id */
export function paymentLinkByIdPath(id: string): string {
  return `/payment_links/${encodeURIComponent(id)}`;
}

/** Official: POST /v1/payment_links/:id/notify_by/:medium */
export function notifyPaymentLinkPath(id: string, medium: "sms" | "email"): string {
  return `/payment_links/${encodeURIComponent(id)}/notify_by/${medium}`;
}

export const RAZORPAY_API = {
  base: RAZORPAY_API_BASE,
  listPaymentsPath,
  paymentByIdPath,
  CREATE_PAYMENT_LINK_PATH,
  paymentLinkByIdPath,
  notifyPaymentLinkPath,
} as const;
