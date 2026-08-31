"use client";

import { formatInrCompact, formatPercent } from "@/lib/utils/money";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { ApprovalItem, IntelligencePayload } from "@/lib/intelligence/types";

export function AgentPolicyPanel({
  policy,
  approval,
  onApprove,
  onReject,
  busy,
}: {
  policy: IntelligencePayload["policy"];
  approval: ApprovalItem;
  onApprove?: () => void;
  onReject?: () => void;
  busy?: boolean;
}) {
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle>Agent policy</CardTitle>
          <CardDescription>The model cannot bypass these bounds</CardDescription>
        </CardHeader>
        <CardContent className="space-y-1 text-sm">
          <Row label="Minimum recovery probability" value={formatPercent(policy.minRecoveryProbability)} />
          <Row label="Maximum retries" value={String(policy.maxRetryAttempts)} />
          <Row label="Approval threshold" value={formatInrCompact(policy.highValueApprovalPaise)} />
          <Row label="Maximum reminders" value={String(policy.maxRemindersPerCustomer)} />
          <Row label="High-risk transactions" value="Manual review" />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Human approval required</CardTitle>
          <CardDescription>Controlled autonomy — value over the merchant line</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          <div className="flex items-center gap-2">
            <Badge variant={approval.status === "WAITING" ? "gold" : approval.status === "APPROVED" ? "default" : "leak"}>
              {approval.status.replaceAll("_", " ")}
            </Badge>
            <span className="font-mono text-xs">{approval.transactionId}</span>
          </div>
          <p>
            {approval.customer} · {formatInrCompact(approval.amountPaise)}
          </p>
          <p className="text-muted-foreground">
            {approval.reason}. AI recommends {approval.action.replaceAll("_", " ")} at {formatPercent(approval.probability)}{" "}
            recovery probability. Policy: tickets above {formatInrCompact(approval.thresholdPaise)} wait for a human.
          </p>
          {approval.status === "WAITING" && onApprove ? (
            <div className="flex gap-2">
              <Button size="sm" disabled={busy} onClick={onApprove}>
                Approve
              </Button>
              <Button size="sm" variant="outline" disabled={busy} onClick={onReject}>
                Reject
              </Button>
            </div>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <p className="flex justify-between border-b border-border/40 py-1.5 last:border-0">
      <span className="text-muted-foreground">{label}</span>
      <span className="tabular">{value}</span>
    </p>
  );
}
