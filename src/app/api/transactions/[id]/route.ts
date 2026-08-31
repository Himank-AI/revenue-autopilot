import { NextRequest, NextResponse } from "next/server";

import { getPaymentProvider } from "@/lib/payment-provider";
import { getPrisma } from "@/lib/db";
import { AppError, jsonError } from "@/lib/utils/errors";
import { loadTransactionDetail } from "@/lib/workspace/queries";
import { isDemoRequest } from "@/lib/demo/http";
import { demoTransactionDetailPayload } from "@/lib/demo/runtime";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    if (isDemoRequest(request) || id.startsWith("demo_")) {
      return NextResponse.json(demoTransactionDetailPayload(id));
    }
    const detail = await loadTransactionDetail(getPrisma(), id);
    if (detail) {
      return NextResponse.json({
        ok: true,
        transaction: { ...detail.transaction, attempts: detail.transaction.attempts },
        analysis: detail.analysis,
        policy: detail.policy,
        actions: detail.actions,
        events: detail.events,
      });
    }
    const provider = getPaymentProvider();
    const transaction = await provider.getTransaction(id);
    if (!transaction) {
      throw new AppError("not_found", "Transaction not found", 404);
    }
    const attempts = await provider.getPaymentAttempts(transaction.id);
    return NextResponse.json({ ok: true, transaction: { ...transaction, attempts } });
  } catch (error) {
    const body = jsonError(error);
    return NextResponse.json(body, { status: body.status });
  }
}
