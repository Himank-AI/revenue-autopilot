import { NextRequest, NextResponse } from "next/server";

import { getPaymentProvider } from "@/lib/payment-provider";
import type { SubscriptionStatus } from "@/lib/types";
import { jsonError } from "@/lib/utils/errors";

export const dynamic = "force-dynamic";

const STATUSES = new Set<SubscriptionStatus>(["ACTIVE", "PAST_DUE", "PAUSED", "CANCELLED", "EXPIRED"]);

export async function GET(request: NextRequest) {
  try {
    const params = request.nextUrl.searchParams;
    const statusParam = params.get("status");
    const status =
      statusParam && STATUSES.has(statusParam as SubscriptionStatus)
        ? (statusParam as SubscriptionStatus)
        : undefined;

    const provider = getPaymentProvider();
    const data = await provider.getSubscriptions({
      status,
      limit: toInt(params.get("limit")),
      offset: toInt(params.get("offset")),
    });
    return NextResponse.json({ ok: true, ...data });
  } catch (error) {
    const body = jsonError(error);
    return NextResponse.json(body, { status: body.status });
  }
}

function toInt(value: string | null): number | undefined {
  if (!value) return undefined;
  const n = Number.parseInt(value, 10);
  return Number.isFinite(n) ? n : undefined;
}
