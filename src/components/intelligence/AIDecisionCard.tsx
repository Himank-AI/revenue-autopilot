"use client";

import Link from "next/link";

import { formatInrCompact, formatPercent } from "@/lib/utils/money";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { IntelligenceDecision } from "@/lib/intelligence/types";

export function AIDecisionCard({
  decision,
  onApprove,
  onReject,
  busy,
}: {
  decision: IntelligenceDecision;
  onApprove?: () => void;
  onReject?: () => void;
  busy?: boolean;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>AI recommendation</CardTitle>
        <CardDescription>Expected net rupees after cost and policy — not a decorative score</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-[11px] uppercase tracking-wide text-muted-foreground">Strategy</p>
            <p className="font-display text-2xl">{decision.strategy.replaceAll("_", " ")}</p>
          </div>
          <Badge>{decision.risk} risk</Badge>
        </div>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4 text-sm">
          <Stat label="Target" value={decision.transactions.toLocaleString("en-IN")} />
          <Stat label="Revenue exposed" value={formatInrCompact(decision.revenueExposedPaise)} />
          <Stat label="Expected recovery" value={formatInrCompact(decision.expectedRecoveryPaise)} />
          <Stat label="Confidence" value={formatPercent(decision.confidence)} />
        </div>
        <p className="text-sm leading-relaxed">{decision.why}</p>
        <div className="grid gap-3 md:grid-cols-2 text-sm">
          <div>
            <p className="text-[11px] uppercase tracking-wide text-muted-foreground">Why</p>
            <ul className="mt-1 space-y-1">
              {decision.signals.map((row) => (
                <li key={row.text}>{row.ok ? "✓" : "⚠"} {row.text}</li>
              ))}
            </ul>
          </div>
          <div>
            <p className="text-[11px] uppercase tracking-wide text-muted-foreground">Guardrails</p>
            <ul className="mt-1 space-y-1">
              {decision.guardrails.map((row) => (
                <li key={row.text}>{row.ok ? "✓" : "✗"} {row.text}</li>
              ))}
            </ul>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {onApprove ? (
            <Button disabled={busy} onClick={onApprove}>
              Approve
            </Button>
          ) : (
            <Button asChild>
              <Link href="/ai-agent">Open agent</Link>
            </Button>
          )}
          {onReject ? (
            <Button variant="outline" disabled={busy} onClick={onReject}>
              Reject
            </Button>
          ) : null}
          <Button asChild variant="ghost">
            <Link href="/analytics">Simulate again</Link>
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md border border-border px-3 py-2">
      <p className="text-[11px] uppercase text-muted-foreground">{label}</p>
      <p className="mt-1 tabular">{value}</p>
    </div>
  );
}
