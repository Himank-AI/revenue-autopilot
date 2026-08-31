"use client";

import { useState } from "react";

import { formatInrCompact, formatPercent } from "@/lib/utils/money";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { FailureSlice, TwinNode } from "@/lib/intelligence/types";

export function RevenueTwinGraph({
  detected,
  nodes,
  failures,
}: {
  detected: string;
  nodes: TwinNode[];
  failures: FailureSlice[];
}) {
  const [open, setOpen] = useState<string | null>(null);
  const byId = (id: string) => nodes.find((row) => row.id === id);
  const total = byId("total");
  const selected = open ? byId(open) : null;
  const paymentOpen = open === "payment" || open === "failed_payments";
  const failOpen = failures.find((row) => row.reason === open);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Digital Revenue Twin</CardTitle>
        <CardDescription>Click a node. Values are the same pool the rest of the desk reads.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="rounded-md border border-primary/30 bg-primary/5 px-3 py-2">
          <p className="text-[11px] uppercase tracking-wide text-primary">AI detected</p>
          <p className="mt-1 text-sm leading-relaxed">{detected}</p>
        </div>
        <div className="flex justify-center">
          <NodeButton node={total} active={open === "total"} onClick={() => setOpen("total")} />
        </div>
        <p className="text-center text-[10px] text-muted-foreground">▼</p>
        <div className="grid gap-2 sm:grid-cols-3">
          {(["checkout", "payment", "subscription"] as const).map((id) => (
            <NodeButton key={id} node={byId(id)} active={open === id} onClick={() => setOpen(id)} />
          ))}
        </div>
        <p className="text-center text-[10px] text-muted-foreground">▼ leak</p>
        <div className="grid gap-2 sm:grid-cols-3">
          {(["abandoned", "failed_payments", "failed_subs"] as const).map((id) => (
            <NodeButton key={id} node={byId(id)} active={open === id} onClick={() => setOpen(id)} leak />
          ))}
        </div>
        <p className="text-center text-[10px] text-muted-foreground">▼</p>
        <div className="grid gap-2 sm:grid-cols-3">
          <NodeButton node={byId("pool")} active={open === "pool"} onClick={() => setOpen("pool")} />
          <NodeButton node={byId("actions")} active={open === "actions"} onClick={() => setOpen("actions")} />
          <NodeButton node={byId("recovered")} active={open === "recovered"} onClick={() => setOpen("recovered")} recovered />
        </div>

        {selected ? (
          <div className="ra-fade rounded-lg border border-border bg-secondary/20 p-3 text-sm">
            <p className="font-medium">{selected.label}</p>
            <div className="mt-2 grid gap-2 sm:grid-cols-4 text-xs">
              <Stat label="Value" value={formatInrCompact(selected.amountPaise)} />
              <Stat label="Share" value={formatPercent(selected.share)} />
              <Stat label="Transactions" value={selected.count.toLocaleString("en-IN")} />
              <Stat label="Recoverable" value={formatInrCompact(selected.recoverablePaise)} />
            </div>
            {selected.trend !== 0 ? (
              <p className="mt-2 text-[11px] text-muted-foreground">
                Trend {selected.trend > 0 ? "+" : ""}
                {formatPercent(selected.trend)} vs prior window
              </p>
            ) : null}
          </div>
        ) : null}

        {paymentOpen ? (
          <div className="space-y-2">
            <p className="text-[11px] uppercase tracking-wide text-muted-foreground">Failed payment mix</p>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
              {failures.map((row) => (
                <button
                  key={row.reason}
                  type="button"
                  className={`rounded-md border px-3 py-2 text-left text-xs ${
                    open === row.reason ? "border-primary bg-primary/10" : "border-border"
                  }`}
                  onClick={() => setOpen(row.reason)}
                >
                  <p>{row.reason.replaceAll("_", " ")}</p>
                  <p className="mt-1 font-display text-lg tabular">{formatInrCompact(row.amountPaise)}</p>
                </button>
              ))}
            </div>
          </div>
        ) : null}

        {failOpen ? (
          <div className="ra-fade rounded-lg border border-accent/40 bg-accent/5 p-3 text-sm">
            <p className="font-medium">{failOpen.reason.replaceAll("_", " ")}</p>
            <div className="mt-2 grid gap-2 sm:grid-cols-4 text-xs">
              <Stat label="Transactions" value={failOpen.count.toLocaleString("en-IN")} />
              <Stat label="At risk" value={formatInrCompact(failOpen.amountPaise)} />
              <Stat label="Recovery probability" value={formatPercent(failOpen.probability)} />
              <Stat label="Best action" value={failOpen.action.replaceAll("_", " ")} />
            </div>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}

function NodeButton({
  node,
  active,
  onClick,
  leak,
  recovered,
}: {
  node?: TwinNode;
  active: boolean;
  onClick: () => void;
  leak?: boolean;
  recovered?: boolean;
}) {
  if (!node) return null;
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-lg border px-3 py-2 text-left transition-colors ${
        active ? "border-primary bg-primary/10" : "border-border bg-secondary/30 hover:border-primary/40"
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <p className="text-[11px] uppercase tracking-wide text-muted-foreground">{node.label}</p>
        {leak ? <Badge variant="leak">leak</Badge> : recovered ? <Badge>in</Badge> : null}
      </div>
      <p className="mt-1 font-display text-lg tabular">{formatInrCompact(node.amountPaise)}</p>
      <p className="text-[11px] text-muted-foreground">
        {node.count.toLocaleString("en-IN")} txns · {formatPercent(node.share)}
      </p>
    </button>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-muted-foreground">{label}</p>
      <p className="mt-0.5 tabular">{value}</p>
    </div>
  );
}
