import { NextRequest, NextResponse } from "next/server";

import { getPrisma } from "@/lib/db";
import { describeProvider } from "@/lib/payment-provider";
import { getPublicRuntimeStatus } from "@/lib/env";
import { jsonError } from "@/lib/utils/errors";
import { loadSettings, saveSettings } from "@/lib/workspace/queries";
import type { RecoveryAction } from "@/lib/types";
import { isDemoRequest } from "@/lib/demo/http";
import { DEMO } from "@/lib/demo/snapshot";
import { getDemoRuntime } from "@/lib/demo/runtime";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    if (isDemoRequest(request)) {
      const runtime = getDemoRuntime();
      return NextResponse.json({
        ok: true,
        demo: true,
        merchant: { id: "merch_meadowbox", name: "Meadowbox Wellness", autopilotStatus: runtime.completed ? "FULL" : "APPROVAL" },
        policy: {
          minRecoveryProbability: 0.35,
          maxRetryAttempts: 2,
          highValueApprovalPaise: DEMO.approvalThresholdPaise,
          maxRemindersPerCustomer: 2,
          autopilotMode: runtime.completed ? "full" : "approval",
        },
        runtime: { mode: "demo" },
      });
    }
    const data = await loadSettings(getPrisma());
    return NextResponse.json({
      ok: true,
      policy: data.policy,
      merchant: {
        id: data.merchant.id,
        name: data.merchant.name,
        autopilotStatus: data.merchant.autopilotStatus,
      },
      rule: data.rule,
      provider: describeProvider(),
      runtime: getPublicRuntimeStatus(),
    });
  } catch (error) {
    const body = jsonError(error);
    return NextResponse.json(body, { status: body.status });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    if (isDemoRequest(request)) {
      return NextResponse.json({
        ok: true,
        demo: true,
        merchant: { id: "merch_meadowbox", name: "Meadowbox Wellness", autopilotStatus: getDemoRuntime().completed ? "FULL" : "APPROVAL" },
      });
    }
    const body = (await request.json()) as {
      autopilotStatus?: "OFF" | "ANALYSIS" | "APPROVAL" | "FULL";
      minimumRecoveryProbability?: number;
      maximumRetryAttempts?: number;
      requireApprovalAboveAmount?: number;
      maximumCustomerReminders?: number;
      maximumTransactionAmount?: number;
      allowedActions?: RecoveryAction[];
    };
    const data = await saveSettings(getPrisma(), body);
    return NextResponse.json({
      ok: true,
      policy: data.policy,
      merchant: {
        id: data.merchant.id,
        name: data.merchant.name,
        autopilotStatus: data.merchant.autopilotStatus,
      },
    });
  } catch (error) {
    const body = jsonError(error);
    return NextResponse.json(body, { status: body.status });
  }
}
