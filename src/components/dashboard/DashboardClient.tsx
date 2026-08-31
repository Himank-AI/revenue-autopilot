"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { api } from "@/lib/client/api";
import { formatINR, formatPercent } from "@/lib/utils/money";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { MetricCard } from "@/components/dashboard/MetricCard";
import { LoopStrip } from "@/components/dashboard/LoopStrip";
import { ErrorState, Skeleton } from "@/components/ui/states";
import { Badge } from "@/components/ui/badge";
import { RevenueTwinGraph } from "@/components/intelligence/RevenueTwinGraph";
import { LeakageRadar } from "@/components/intelligence/LeakageRadar";
import { AIDecisionCard } from "@/components/intelligence/AIDecisionCard";
import { CausalInsight, PredictionAccuracy, TwinLearning } from "@/components/intelligence/CausalInsight";
import type { IntelligencePayload } from "@/lib/intelligence/types";

type WindowKey = "24h" | "7d" | "30d" | "90d";

interface DashboardPayload {
  demo?: boolean;
  disclaimer?: string;
  hero: {
    revenueAtRiskPaise: number;
    recoverablePaise: number;
    recoveredPaise: number;
    recoveryRate: number;
    aiActions: number;
  };
  series: { t: string; atRisk: number; expected: number; recovered: number }[];
  insight: { headline: string; detail: string };
  flow: {
    checkoutPaise: number;
    paymentFailedPaise: number;
    subscriptionPaise: number;
    recoveryPaise: number;
    recoveredPaise: number;
    successfulPaise: number;
  };
  beforeAfter: {
    withoutAiAtRiskPaise: number;
    withoutAiRecoveredPaise: number;
    withAiRecoveredPaise: number;
    withAiRecoveryRate: number;
  };
  intelligence?: IntelligencePayload;
}

export function DashboardClient() {
  const [window, setWindow] = useState<WindowKey>("7d");
  const [data, setData] = useState<DashboardPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setData(await api<DashboardPayload>(`/api/dashboard?window=${window}`));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load dashboard");
    } finally {
      setLoading(false);
    }
  }, [window]);

  useEffect(() => {
    void load();
  }, [load]);

  if (error) return <div className="p-6"><ErrorState message={error} onRetry={load} /></div>;
  if (loading || !data) {
    return (
      <div className="space-y-4 p-6">
        <div className="grid gap-4 md:grid-cols-5">{Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-24" />)}</div>
        <Skeleton className="h-72" />
      </div>
    );
  }

  const { hero, series, insight, flow, beforeAfter, intelligence } = data;
  const chart = series.map((row) => ({
    t: row.t.slice(5),
    atRisk: row.atRisk / 100,
    expected: row.expected / 100,
    recovered: row.recovered / 100,
  }));

  return (
    <div className="space-y-6 p-6">
      {data.demo ? (
        <p className="rounded-md border border-accent/40 bg-accent/10 px-3 py-2 text-[11px] text-gold">
          {data.disclaimer ?? "DEMO MODE — simulated rupees. Not a Razorpay settlement."}
        </p>
      ) : null}
      <LoopStrip active="DETECT" />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <MetricCard label="Revenue at risk" value={formatINR(hero.revenueAtRiskPaise)} hint="Failed + abandoned still open" />
        <MetricCard label="Recoverable revenue" value={formatINR(hero.recoverablePaise)} hint="Expected from open opportunities" />
        <MetricCard label="Revenue recovered" value={formatINR(hero.recoveredPaise)} hint="Captured after intervention" />
        <MetricCard label="Recovery rate" value={formatPercent(hero.recoveryRate)} hint="Recovered / attempted recovery" />
        <MetricCard label="AI actions" value={hero.aiActions.toLocaleString("en-IN")} hint="Retries, links, reminders" />
      </div>

      <Card>
        <CardHeader className="flex flex-row items-start justify-between gap-4">
          <div>
            <CardTitle>Revenue Recovery Performance</CardTitle>
            <CardDescription>At risk vs expected vs actual recovered</CardDescription>
          </div>
          <div className="flex gap-1">
            {(["24h", "7d", "30d", "90d"] as const).map((key) => (
              <Button key={key} size="sm" variant={window === key ? "default" : "outline"} onClick={() => setWindow(key)}>
                {key.toUpperCase()}
              </Button>
            ))}
          </div>
        </CardHeader>
        <CardContent className="h-72">
          {chart.length === 0 ? (
            <p className="text-sm text-muted-foreground">No recovery movement in this window.</p>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chart}>
                <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" />
                <XAxis dataKey="t" tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} />
                <YAxis tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} />
                <Tooltip
                  contentStyle={{ background: "var(--card)", border: "1px solid var(--border)", fontSize: 12 }}
                  formatter={(value) => [`₹${Number(value).toLocaleString("en-IN")}`, ""]}
                />
                <Area type="monotone" dataKey="atRisk" name="At risk" stroke="#c45c3e" fill="#c45c3e22" />
                <Area type="monotone" dataKey="expected" name="Expected" stroke="#c9a227" fill="#c9a22722" />
                <Area type="monotone" dataKey="recovered" name="Recovered" stroke="#2f9e8a" fill="#2f9e8a33" />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </CardContent>
      </Card>

      {intelligence ? <LeakageRadar items={intelligence.radar} /> : null}

      {intelligence ? (
        <RevenueTwinGraph detected={intelligence.detected} nodes={intelligence.nodes} failures={intelligence.failures} />
      ) : (
      <Card>
        <CardHeader>
          <CardTitle>Digital Revenue Twin</CardTitle>
          <CardDescription>Where rupees stall — checkout, payment, subscription, recovery</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-2 md:grid-cols-5">
            <FlowNode label="Checkout" value={flow.checkoutPaise} leak />
            <FlowNode label="Payment" value={flow.paymentFailedPaise} leak />
            <FlowNode label="Subscription" value={flow.subscriptionPaise} leak />
            <FlowNode label="Recovery" value={flow.recoveryPaise} />
            <FlowNode label="Recovered" value={flow.recoveredPaise} recovered />
          </div>
          <p className="mt-3 text-xs text-muted-foreground">
            Successful capture this period: {formatINR(flow.successfulPaise)}. Leak nodes are still at risk until an action lands.
          </p>
        </CardContent>
      </Card>
      )}

      {intelligence ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <CausalInsight causal={intelligence.causal} />
          <PredictionAccuracy accuracy={intelligence.accuracy} completed={hero.recoveredPaise > 0} />
        </div>
      ) : null}

      {intelligence && hero.recoveredPaise > 0 ? (
        <TwinLearning learned={intelligence.learned} outcomes={intelligence.decision.transactions} />
      ) : null}

      {intelligence ? <AIDecisionCard decision={intelligence.decision} /> : null}

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>AI Insight</CardTitle>
            <CardDescription>
              {data.demo ? "Deterministic demo insight from the controlled dataset" : "Generated from the live twin, not a canned string"}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-base leading-relaxed">{intelligence?.detected ?? insight.headline}</p>
            <p className="text-sm text-muted-foreground">{insight.detail}</p>
            <div className="flex flex-wrap gap-2">
              <Button asChild>
                <Link href="/analytics">Simulate Recovery</Link>
              </Button>
              <Button asChild variant="outline">
                <Link href="/recovery">View Opportunities</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Before / After</CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-2 gap-3 text-sm">
            <div className="rounded-lg border border-border p-3">
              <p className="text-[11px] uppercase tracking-wide text-muted-foreground">Without AI</p>
              <p className="mt-2 text-xs text-muted-foreground">Revenue at risk</p>
              <p className="font-display text-xl tabular">{formatINR(beforeAfter.withoutAiAtRiskPaise)}</p>
              <p className="mt-2 text-xs text-muted-foreground">Recovered</p>
              <p className="tabular">{formatINR(beforeAfter.withoutAiRecoveredPaise)}</p>
            </div>
            <div className="rounded-lg border border-primary/30 bg-primary/5 p-3">
              <p className="text-[11px] uppercase tracking-wide text-primary">With Autopilot</p>
              <p className="mt-2 text-xs text-muted-foreground">Recovered</p>
              <p className="font-display text-xl tabular">{formatINR(beforeAfter.withAiRecoveredPaise)}</p>
              <p className="mt-2 text-xs text-muted-foreground">Recovery rate</p>
              <p className="tabular">{formatPercent(beforeAfter.withAiRecoveryRate)}</p>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function FlowNode({
  label,
  value,
  leak,
  recovered,
}: {
  label: string;
  value: number;
  leak?: boolean;
  recovered?: boolean;
}) {
  return (
    <div className="rounded-lg border border-border bg-secondary/30 p-3">
      <div className="flex items-center justify-between">
        <p className="text-[11px] uppercase tracking-wide text-muted-foreground">{label}</p>
        {leak ? <Badge variant="leak">leak</Badge> : recovered ? <Badge>in</Badge> : <Badge variant="gold">queue</Badge>}
      </div>
      <p className="mt-2 font-display text-lg tabular">{formatINR(value)}</p>
    </div>
  );
}
