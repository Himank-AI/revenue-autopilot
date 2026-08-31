"use client";

import { useCallback, useEffect, useState } from "react";

import { api } from "@/lib/client/api";
import { toast } from "@/components/ui/toaster";
import { formatINR, formatPercent } from "@/lib/utils/money";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ErrorState, Skeleton } from "@/components/ui/states";
import { AIDecisionCard } from "@/components/intelligence/AIDecisionCard";
import type { SimulationStrategy } from "@/lib/types";

interface Sim {
  strategy: string;
  transactionsAffected: number;
  revenueAtRiskPaise: number;
  expectedRecoveryPaise: number;
  expectedRecoveryRate: number;
  estimatedCostPaise: number;
  riskImpact: number;
  netRevenueImpactPaise: number;
  confidence: number;
}

interface Compare {
  results: Sim[];
  winner: Sim;
  why?: string;
}

const STRATEGIES: { id: SimulationStrategy; label: string }[] = [
  { id: "NO_ACTION", label: "Do nothing" },
  { id: "SMART_RETRY", label: "Smart Retry" },
  { id: "PAYMENT_LINK", label: "Payment Link" },
  { id: "PAYMENT_REMINDER", label: "Reminder" },
  { id: "ALTERNATE_PAYMENT_METHOD", label: "Alternate Method" },
  { id: "COMBINED_RECOVERY", label: "Combined" },
];

export function AnalyticsClient() {
  const [strategy, setStrategy] = useState<SimulationStrategy>("COMBINED_RECOVERY");
  const [segment, setSegment] = useState<"all" | "high">("all");
  const [threshold, setThreshold] = useState("0.35");
  const [retryShare, setRetryShare] = useState("742");
  const [linkShare, setLinkShare] = useState("218");
  const [alternateShare, setAlternateShare] = useState("103");
  const [reminderShare, setReminderShare] = useState("42");
  const [maxRetries, setMaxRetries] = useState("2");
  const [approval, setApproval] = useState("50000");
  const [single, setSingle] = useState<Sim | null>(null);
  const [compare, setCompare] = useState<Compare | null>(null);
  const [why, setWhy] = useState<string>("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const payload = useCallback(
    (extra: Record<string, unknown>) => ({
      minProbability: Number(threshold),
      highValueOnly: segment === "high",
      retryShare: Number(retryShare),
      linkShare: Number(linkShare),
      reminderShare: Number(reminderShare),
      alternateShare: Number(alternateShare),
      maxRetries: Number(maxRetries),
      approvalThresholdPaise: Math.round(Number(approval) * 100),
      ...extra,
    }),
    [threshold, segment, retryShare, linkShare, reminderShare, alternateShare, maxRetries, approval],
  );

  const runCompare = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      const data = await api<{ result: Compare; why?: string }>("/api/simulate", {
        method: "POST",
        body: JSON.stringify(payload({ compare: true })),
      });
      setCompare(data.result);
      setWhy(data.result.why ?? data.why ?? "");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Simulation failed");
    } finally {
      setBusy(false);
    }
  }, [payload]);

  useEffect(() => {
    void runCompare();
  }, [runCompare]);

  async function simulateOne() {
    setBusy(true);
    setError(null);
    try {
      const data = await api<{ result: Sim; why?: string }>("/api/simulate", {
        method: "POST",
        body: JSON.stringify(payload({ strategy })),
      });
      setSingle(data.result);
      if (data.why) setWhy(data.why);
      toast("Simulation complete");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Simulation failed");
      toast("Simulation failed", "err");
    } finally {
      setBusy(false);
    }
  }

  const winner = compare?.winner;

  return (
    <div className="space-y-6 p-6">
      <Card>
        <CardHeader>
          <CardTitle>Revenue Simulator</CardTitle>
          <CardDescription>
            What-if on the same failed inventory. Changing the threshold or mix recalculates expected recovery — not a random draw.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap gap-2">
            <Select value={strategy} onChange={(e) => setStrategy(e.target.value as SimulationStrategy)}>
              {STRATEGIES.map((row) => (
                <option key={row.id} value={row.id}>{row.label}</option>
              ))}
            </Select>
            <Select value={segment} onChange={(e) => setSegment(e.target.value as "all" | "high")}>
              <option value="all">All recoverable</option>
              <option value="high">High-value only</option>
            </Select>
            <Select value={threshold} onChange={(e) => setThreshold(e.target.value)}>
              <option value="0.2">Threshold 20%</option>
              <option value="0.35">Threshold 35%</option>
              <option value="0.5">Threshold 50%</option>
              <option value="0.7">Threshold 70%</option>
              <option value="0.8">Threshold 80%</option>
            </Select>
            <Button onClick={() => void simulateOne()} disabled={busy}>
              {busy ? "Simulating…" : "Simulate"}
            </Button>
            <Button variant="outline" onClick={() => void runCompare()} disabled={busy}>
              Recalculate all
            </Button>
          </div>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 text-xs">
            <MixField label="Retry share" value={retryShare} onChange={setRetryShare} />
            <MixField label="Payment link share" value={linkShare} onChange={setLinkShare} />
            <MixField label="Alternate share" value={alternateShare} onChange={setAlternateShare} />
            <MixField label="Reminder share" value={reminderShare} onChange={setReminderShare} />
            <MixField label="Max retries" value={maxRetries} onChange={setMaxRetries} />
            <MixField label="Approval threshold ₹" value={approval} onChange={setApproval} />
          </div>
          {error ? <ErrorState message={error} onRetry={runCompare} /> : null}
          {single ? <SimStats sim={single} /> : busy && !compare ? <Skeleton className="h-28" /> : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Strategy comparison</CardTitle>
          <CardDescription>Highest expected net revenue after cost and risk</CardDescription>
        </CardHeader>
        <CardContent>
          {!compare ? <Skeleton className="h-40" /> : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[860px] text-left text-sm">
                <thead className="text-[11px] uppercase tracking-wide text-muted-foreground">
                  <tr>
                    {["Strategy", "Txns", "Exposed", "Expected", "Cost", "Risk", "Net", "Confidence"].map((h) => (
                      <th key={h} className="px-2 py-2 font-medium">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {compare.results.map((row) => {
                    const win = row.strategy === compare.winner.strategy;
                    return (
                      <tr key={row.strategy} className={win ? "bg-primary/5" : ""}>
                        <td className="px-2 py-2">
                          {row.strategy.replaceAll("_", " ")}
                          {win ? <Badge className="ml-2">Best</Badge> : null}
                        </td>
                        <td className="px-2 py-2 tabular">{row.transactionsAffected.toLocaleString("en-IN")}</td>
                        <td className="px-2 py-2 tabular">{formatINR(row.revenueAtRiskPaise)}</td>
                        <td className="px-2 py-2 tabular">{formatINR(row.expectedRecoveryPaise)}</td>
                        <td className="px-2 py-2 tabular">{formatINR(row.estimatedCostPaise)}</td>
                        <td className="px-2 py-2 tabular">{row.riskImpact.toFixed(2)}</td>
                        <td className="px-2 py-2 tabular font-medium">{formatINR(row.netRevenueImpactPaise)}</td>
                        <td className="px-2 py-2 tabular">{formatPercent(row.confidence)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {winner && why ? (
        <AIDecisionCard
          decision={{
            strategy: winner.strategy,
            transactions: winner.transactionsAffected,
            revenueExposedPaise: winner.revenueAtRiskPaise,
            expectedRecoveryPaise: winner.expectedRecoveryPaise,
            costPaise: winner.estimatedCostPaise,
            netPaise: winner.netRevenueImpactPaise,
            confidence: winner.confidence,
            risk: winner.riskImpact > 0.12 ? "HIGH" : winner.riskImpact > 0.07 ? "MEDIUM" : "LOW",
            why,
            signals: [
              { ok: true, text: `Expected recovery ${formatINR(winner.expectedRecoveryPaise)} on ${winner.transactionsAffected.toLocaleString("en-IN")} tickets.` },
              { ok: true, text: `Estimated intervention cost ${formatINR(winner.estimatedCostPaise)}.` },
              { ok: true, text: `Net ${formatINR(winner.netRevenueImpactPaise)} after cost.` },
            ],
            guardrails: [
              { ok: true, text: `Probability floor ${formatPercent(Number(threshold))} applied to the eligible pool.` },
              { ok: true, text: `Retry cap ${maxRetries}.` },
              { ok: true, text: `High-value approval at ₹${Number(approval).toLocaleString("en-IN")}.` },
            ],
          }}
        />
      ) : null}
    </div>
  );
}

function MixField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className="block">
      <span className="text-[11px] uppercase tracking-wide text-muted-foreground">{label}</span>
      <Input className="mt-1" value={value} onChange={(e) => onChange(e.target.value)} inputMode="numeric" />
    </label>
  );
}

function SimStats({ sim }: { sim: Sim }) {
  return (
    <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6 text-sm">
      <Stat label="Eligible txns" value={sim.transactionsAffected.toLocaleString("en-IN")} />
      <Stat label="Expected recovery" value={formatINR(sim.expectedRecoveryPaise)} />
      <Stat label="Cost" value={formatINR(sim.estimatedCostPaise)} />
      <Stat label="Risk" value={sim.riskImpact.toFixed(2)} />
      <Stat label="Net impact" value={formatINR(sim.netRevenueImpactPaise)} />
      <Stat label="Confidence" value={formatPercent(sim.confidence)} />
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md border border-border px-3 py-2">
      <p className="text-[11px] uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="mt-1 tabular">{value}</p>
    </div>
  );
}
