import { NextRequest, NextResponse } from "next/server";

import { getPaymentProvider } from "@/lib/payment-provider";
import { jsonError } from "@/lib/utils/errors";
import { isDemoRequest } from "@/lib/demo/http";
import { demoCustomersPayload } from "@/lib/demo/runtime";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const params = request.nextUrl.searchParams;
    if (isDemoRequest(request)) {
      return NextResponse.json(
        demoCustomersPayload(toInt(params.get("limit")) ?? 40, toInt(params.get("offset")) ?? 0, params.get("q") ?? undefined),
      );
    }
    const provider = getPaymentProvider();
    const data = await provider.getCustomers({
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
