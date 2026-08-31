import { NextRequest, NextResponse } from "next/server";

import { getPrisma } from "@/lib/db";
import { jsonError } from "@/lib/utils/errors";
import { loadActivity } from "@/lib/workspace/queries";
import { isDemoRequest } from "@/lib/demo/http";
import { demoActivityPayload } from "@/lib/demo/runtime";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    if (isDemoRequest(request)) {
      return NextResponse.json(demoActivityPayload());
    }
    const limit = Number.parseInt(request.nextUrl.searchParams.get("limit") ?? "50", 10);
    const data = await loadActivity(getPrisma(), Number.isFinite(limit) ? limit : 50);
    return NextResponse.json({ ok: true, ...data });
  } catch (error) {
    const body = jsonError(error);
    return NextResponse.json(body, { status: body.status });
  }
}
