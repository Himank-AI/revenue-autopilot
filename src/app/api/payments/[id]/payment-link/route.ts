import { NextRequest, NextResponse } from "next/server";

import { getPaymentProvider } from "@/lib/payment-provider";
import { jsonError } from "@/lib/utils/errors";
import { isDemoRequest } from "@/lib/demo/http";
import { demoPaymentActionPayload } from "@/lib/demo/runtime";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    if (isDemoRequest(request) || id.startsWith("demo_")) {
      return NextResponse.json(demoPaymentActionPayload(id, "link"));
    }
    const provider = getPaymentProvider();
    const result = await provider.createPaymentLink(id);
    return NextResponse.json(result);
  } catch (error) {
    const body = jsonError(error);
    return NextResponse.json(body, { status: body.status });
  }
}
