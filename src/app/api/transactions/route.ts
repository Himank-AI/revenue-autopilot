import { NextRequest, NextResponse } from "next/server";

import { getPaymentProvider } from "@/lib/payment-provider";
import type { TransactionStatus } from "@/lib/types";
import { jsonError } from "@/lib/utils/errors";
import { isDemoRequest } from "@/lib/demo/http";
import { demoTransactionsPayload } from "@/lib/demo/runtime";

export const dynamic = "force-dynamic";

const STATUSES = new Set<TransactionStatus>(["PENDING", "SUCCESS", "FAILED", "ABANDONED", "REFUNDED"]);

export async function GET(request: NextRequest) {
  try {
    const params = request.nextUrl.searchParams;
    const statusParam = params.get("status");
    const status =
      statusParam && STATUSES.has(statusParam as TransactionStatus)
        ? (statusParam as TransactionStatus)
        : undefined;

    if (isDemoRequest(request)) {
      return NextResponse.json(
        demoTransactionsPayload(toInt(params.get("limit")) ?? 40, toInt(params.get("offset")) ?? 0, status, params.get("q") ?? undefined),
      );
    }

    const provider = getPaymentProvider();
    const data = await provider.getTransactions({
      status,
      customerId: params.get("customerId") ?? undefined,
      q: params.get("q") ?? undefined,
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
