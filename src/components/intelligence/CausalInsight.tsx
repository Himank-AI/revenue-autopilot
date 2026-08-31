"use client";

import { formatInrCompact, formatPercent } from "@/lib/utils/money";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { AccuracyView, CausalBreakdown } from "@/lib/intelligence/types";

export function CausalInsight({ causal }: { causal: CausalBreakdown }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>What caused the revenue drop?</CardTitle>
        <CardDescription>Share of still-at-risk rupees, not a canned headline</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <p className="font-display text-2xl tabular">{formatInrCompact(causal.declinePaise)} at risk</p>
        {causal.causes.map((row) => (
          <div key={row.label}>
            <div className="flex justify-between text-sm">
              <span>{row.label}</span>
              <span className="tabular">
                {formatInrCompact(row.amountPaise)} · {formatPercent(row.share)}
              </span>
            </div>
            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-secondary">
              <div className="h-full bg-destructive/80" style={{ width: `${Math.min(100, row.share * 100)}%` }} />
            </div>
          </div>
        ))}
        <div>
          <p className="text-[11px] uppercase tracking-wide text-muted-foreground">What should we do?</p>
          <p className="mt-1 text-sm leading-relaxed">{causal.recommendation}</p>
        </div>
      </CardContent>
    </Card>
  );
}

export function PredictionAccuracy({ accuracy, completed }: { accuracy: AccuracyView; completed: boolean }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>AI prediction accuracy</CardTitle>
        <CardDescription>Measure closes the loop on the simulation projection</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="grid gap-2 sm:grid-cols-3">
          <Stat label="Predicted" value={formatInrCompact(accuracy.predictedPaise)} />
          <Stat label="Actual" value={completed ? formatInrCompact(accuracy.actualPaise) : "—"} />
          <Stat label="Accuracy" value={completed ? formatPercent(accuracy.accuracy) : "pending"} />
        </div>
        <div className="space-y-1 text-xs">
          {accuracy.byAction.map((row) => (
            <p key={row.action} className="flex justify-between gap-2">
              <span>{row.action.replaceAll("_", " ")}</span>
              <span className="tabular">
                {formatInrCompact(row.predictedPaise)}
                {completed ? ` → ${formatInrCompact(row.actualPaise)}` : ""}
              </span>
            </p>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

export function TwinLearning({
  learned,
  outcomes,
}: {
  learned: { action: string; before: number; after: number }[];
  outcomes: number;
}) {
  if (learned.length === 0) return null;
  return (
    <Card>
      <CardHeader>
        <CardTitle>Twin updated</CardTitle>
        <CardDescription>{outcomes.toLocaleString("en-IN")} recovery outcomes ingested as new observations</CardDescription>
      </CardHeader>
      <CardContent className="space-y-1 text-sm">
        {learned.map((row) => (
          <p key={row.action} className="flex justify-between gap-2">
            <span>{row.action.replaceAll("_", " ")} success</span>
            <span className="tabular">
              {formatPercent(row.before)} → {formatPercent(row.after)}
            </span>
          </p>
        ))}
      </CardContent>
    </Card>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md border border-border px-3 py-2">
      <p className="text-[11px] uppercase text-muted-foreground">{label}</p>
      <p className="mt-1 font-display tabular">{value}</p>
    </div>
  );
}
