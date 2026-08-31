import { NextRequest, NextResponse } from "next/server";

import { getPrisma } from "@/lib/db";
import { jsonError } from "@/lib/utils/errors";
import { loadRecoveryQueue } from "@/lib/workspace/queries";
import { isDemoRequest } from "@/lib/demo/http";
import { demoRecoveryPayload } from "@/lib/demo/runtime";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    if (isDemoRequest(request)) {
      const params = request.nextUrl.searchParams;
      return NextResponse.json(
        demoRecoveryPayload(
          toInt(params.get("limit")) ?? 40,
          toInt(params.get("offset")) ?? 0,
          params.get("q") ?? undefined,
        ),
      );
    }
    const params = request.nextUrl.searchParams;
    const data = await loadRecoveryQueue(getPrisma(), {
      q: params.get("q") ?? undefined,
      status: params.get("status") ?? undefined,
      risk: params.get("risk") ?? undefined,
      sort: (params.get("sort") as "expected" | "score" | "amount" | "probability") ?? "expected",
      limit: toInt(params.get("limit")),
      offset: toInt(params.get("offset")),
    });
    return NextResponse.json({ ok: true, ...data });
  } catch (error) {
    const body = jsonError(error);
    return NextResponse.json(body, { status: body.status });
  }
}

function toInt(value: string | null) {
  if (!value) return undefined;
  const n = Number.parseInt(value, 10);
  return Number.isFinite(n) ? n : undefined;
}
