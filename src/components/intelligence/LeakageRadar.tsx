"use client";

import Link from "next/link";

import { formatInrCompact, formatPercent } from "@/lib/utils/money";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { RadarItem } from "@/lib/intelligence/types";

export function LeakageRadar({ items }: { items: RadarItem[] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Revenue leakage radar</CardTitle>
        <CardDescription>Highest-leverage pools in the current twin — tap to open the queue</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-3 md:grid-cols-3">
        {items.map((row) => (
          <Link
            key={row.id}
            href={row.href}
            className="rounded-lg border border-border p-3 transition-colors hover:border-primary/40"
          >
            <Badge variant={row.tone === "HIGH" ? "leak" : row.tone === "GROWING" ? "gold" : "muted"}>{row.tone}</Badge>
            <p className="mt-2 text-sm font-medium">{row.title}</p>
            <p className="mt-1 font-display text-xl tabular">{formatInrCompact(row.atRiskPaise)} at risk</p>
            <p className="text-xs text-muted-foreground">{formatInrCompact(row.recoverablePaise)} recoverable</p>
            {row.probability != null ? (
              <p className="mt-1 text-xs">Recovery probability {formatPercent(row.probability)}</p>
            ) : null}
            {row.trend != null ? (
              <p className="text-xs text-muted-foreground">
                {row.trend >= 0 ? "+" : ""}
                {formatPercent(row.trend)} vs last window
              </p>
            ) : null}
          </Link>
        ))}
      </CardContent>
    </Card>
  );
}
