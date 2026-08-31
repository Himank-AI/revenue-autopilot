import "server-only";

import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).optional(),
  DATABASE_URL: z.string().min(1).optional(),
  PAYMENT_PROVIDER_MODE: z.enum(["mock", "razorpay"]).default("mock"),
  RAZORPAY_KEY_ID: z.string().optional().default(""),
  RAZORPAY_KEY_SECRET: z.string().optional().default(""),
  RAZORPAY_WEBHOOK_SECRET: z.string().optional().default(""),
  OPENAI_API_KEY: z.string().optional().default(""),
});

export type AppEnv = z.infer<typeof envSchema>;

function readEnv(): AppEnv {
  const parsed = envSchema.safeParse({
    NODE_ENV: process.env.NODE_ENV,
    DATABASE_URL: process.env.DATABASE_URL,
    PAYMENT_PROVIDER_MODE: process.env.PAYMENT_PROVIDER_MODE ?? "mock",
    RAZORPAY_KEY_ID: process.env.RAZORPAY_KEY_ID ?? "",
    RAZORPAY_KEY_SECRET: process.env.RAZORPAY_KEY_SECRET ?? "",
    RAZORPAY_WEBHOOK_SECRET: process.env.RAZORPAY_WEBHOOK_SECRET ?? "",
    OPENAI_API_KEY: process.env.OPENAI_API_KEY ?? "",
  });

  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
    throw new Error(`Invalid environment: ${issues}`);
  }

  const env = parsed.data;
  if (env.NODE_ENV === "production" && env.DATABASE_URL && isLocalDatabaseUrl(env.DATABASE_URL)) {
    return { ...env, DATABASE_URL: undefined };
  }
  return env;
}

function isLocalDatabaseUrl(url: string) {
  try {
    const host = new URL(url).hostname;
    return host === "localhost" || host === "127.0.0.1";
  } catch {
    return url.includes("localhost") || url.includes("127.0.0.1");
  }
}

const env = readEnv();

export function getServerEnv(): AppEnv {
  return env;
}

export function getPaymentProviderMode(): "mock" | "razorpay" {
  return resolveProviderMode().effective;
}

export function getRequestedProviderMode(): "mock" | "razorpay" {
  return env.PAYMENT_PROVIDER_MODE;
}

export function isRazorpayConfigured(): boolean {
  return Boolean(env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET);
}

export function isRazorpayWebhookConfigured(): boolean {
  return Boolean(env.RAZORPAY_WEBHOOK_SECRET);
}

export function resolveProviderMode(): {
  requested: "mock" | "razorpay";
  effective: "mock" | "razorpay";
  razorpayConfigured: boolean;
  webhookConfigured: boolean;
  fallbackReason: string | null;
} {
  const requested = env.PAYMENT_PROVIDER_MODE;
  const configured = isRazorpayConfigured();
  if (requested === "razorpay" && !configured) {
    return {
      requested,
      effective: "mock",
      razorpayConfigured: false,
      webhookConfigured: isRazorpayWebhookConfigured(),
      fallbackReason: "Razorpay keys are missing. Remaining in MOCK mode.",
    };
  }
  return {
    requested,
    effective: requested,
    razorpayConfigured: configured,
    webhookConfigured: isRazorpayWebhookConfigured(),
    fallbackReason: null,
  };
}

export function isLlmConfigured(): boolean {
  return Boolean(env.OPENAI_API_KEY);
}

/** Public, non-secret snapshot for health/status APIs. */
export function getPublicRuntimeStatus() {
  const resolved = resolveProviderMode();
  return {
    providerMode: resolved.effective,
    requestedProviderMode: resolved.requested,
    razorpayConfigured: resolved.razorpayConfigured,
    webhookConfigured: resolved.webhookConfigured,
    fallbackReason: resolved.fallbackReason,
    llmConfigured: isLlmConfigured(),
    databaseConfigured: Boolean(env.DATABASE_URL),
  } as const;
}
