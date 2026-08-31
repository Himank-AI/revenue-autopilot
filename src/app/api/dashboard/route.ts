import { NextRequest, NextResponse } from "next/server";

import { getPrisma } from "@/lib/db";
import { jsonError } from "@/lib/utils/errors";
import { loadDashboard, type DashboardWindow } from "@/lib/workspace/queries";
import { isDemoRequest } from "@/lib/demo/http";
import { demoDashboardPayload } from "@/lib/demo/runtime";
import { buildIntelligenceFromTwin } from "@/lib/intelligence/from-twin";

export const dynamic = "force-dynamic";

const WINDOWS = new Set<DashboardWindow>(["24h", "7d", "30d", "90d"]);

export async function GET(request: NextRequest) {
  try {
    if (isDemoRequest(request)) {
      return NextResponse.json(demoDashboardPayload());
    }
    const raw = request.nextUrl.searchParams.get("window") ?? "7d";
    const window = WINDOWS.has(raw as DashboardWindow) ? (raw as DashboardWindow) : "7d";
    const data = await loadDashboard(getPrisma(), window);
    return NextResponse.json({
      ok: true,
      window: data.window,
      hero: data.hero,
      series: data.series,
      insight: data.insight,
      flow: data.flow,
      beforeAfter: data.beforeAfter,
      merchant: data.twin.merchant,
      patterns: data.twin.patterns.slice(0, 4),
      methods: data.twin.paymentMethods,
      intelligence: buildIntelligenceFromTwin(data.twin),
      builtAt: data.twin.builtAt,
    });
  } catch (error) {
    const body = jsonError(error);
    return NextResponse.json(body, { status: body.status });
  }
}
