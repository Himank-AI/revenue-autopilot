"use client";

import { useCallback, useEffect, useState } from "react";

import { api } from "@/lib/client/api";
import { toast } from "@/components/ui/toaster";
import { formatINR, formatPercent } from "@/lib/utils/money";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { LoopStrip } from "@/components/dashboard/LoopStrip";
import { MetricCard } from "@/components/dashboard/MetricCard";
import { ErrorState, Skeleton } from "@/components/ui/states";
import { Select } from "@/components/ui/input";
import { AIDecisionCard } from "@/components/intelligence/AIDecisionCard";
import { AgentPolicyPanel } from "@/components/intelligence/AgentPolicyPanel";
import type { IntelligencePayload } from "@/lib/intelligence/types";
import type { AutopilotRunMode } from "@/lib/types";

interface Desk {
  demo?: boolean;
  merchant: { autopilotStatus: string; name: string };
  stats: { analyzed: number; opportunities: number; actions: number; recoveredPaise: number };
  current: { task: string; reasoning: string; at: string | null };
  activity: { type: string; message: string; timestamp: string }[];
  policy: { autopilotMode: string };
  intelligence?: IntelligencePayload;
}

export function AgentClient() {
  const [desk, setDesk] = useState<Desk | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<AutopilotRunMode>("FULL_AUTOPILOT");
  const [busy, setBusy] = useState(false);
  const [steps, setSteps] = useState<{ stage: string; summary: string }[]>([]);

  const load = useCallback(async () => {
    try {
      setDesk(await api<Desk>("/api/agent"));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load agent");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function tick(runMode: AutopilotRunMode = mode) {
    setBusy(true);
    try {
      const data = await api<{
        tick: { steps: { stage: string; summary: string }[]; recoveredPaise: number; reason: string };
        disclaimer?: string;
      }>("/api/agent", { method: "POST", body: JSON.stringify({ mode: runMode, limit: 3 }) });
      setSteps(data.tick.steps);
      toast(data.disclaimer ?? `Tick complete. Recovered ${formatINR(data.tick.recoveredPaise)}`);
      await load();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Tick failed", "err");
    } finally {
      setBusy(false);
    }
  }

  async function setApproval(status: "APPROVED" | "REJECTED") {
    setBusy(true);
    try {
      if (desk?.demo) {
        await api("/api/agent", { method: "POST", body: JSON.stringify({ approval: status }) });
      } else {
        const id = desk?.intelligence?.approval.transactionId;
        await api("/api/agent", {
          method: "POST",
          body: JSON.stringify({
            mode: status === "APPROVED" ? "FULL_AUTOPILOT" : "ANALYSIS_ONLY",
            limit: 1,
            transactionIds: id && id !== "—" ? [id] : undefined,
          }),
        });
      }
      toast(status === "APPROVED" ? "High-value ticket approved" : "High-value ticket rejected");
      await load();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Approval failed", "err");
    } finally {
      setBusy(false);
    }
  }

  async function toggleAutopilot(status: "OFF" | "FULL" | "APPROVAL" | "ANALYSIS") {
    try {
      if (desk?.demo) {
        if (status === "FULL" || status === "APPROVAL") await tick("FULL_AUTOPILOT");
        return;
      }
      await api("/api/settings", { method: "PATCH", body: JSON.stringify({ autopilotStatus: status }) });
      toast("Autopilot updated");
      await load();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Update failed", "err");
    }
  }

  if (error) return <div className="p-6"><ErrorState message={error} onRetry={load} /></div>;
  if (!desk) return <div className="p-6"><Skeleton className="h-64" /></div>;

  const active = desk.merchant.autopilotStatus !== "OFF";
  const intelligence = desk.intelligence;
  const stream = steps.length > 0 ? steps : intelligence?.reasoning ?? [];

  return (
    <div className="space-y-6 p-6">
      <LoopStrip active={stream.at(-1)?.stage} />
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="font-display text-xl">Revenue Autopilot Agent</h1>
        <Badge variant={active ? "default" : "muted"}>{active ? "Online" : "Paused"}</Badge>
        {desk.demo ? <Badge variant="gold">Demo</Badge> : null}
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <MetricCard label="Agent status" value={active ? "Online" : "Paused"} hint={desk.merchant.autopilotStatus} />
        <MetricCard label="Analyzed" value={desk.stats.analyzed.toLocaleString("en-IN")} />
        <MetricCard label="Opportunities" value={desk.stats.opportunities.toLocaleString("en-IN")} />
        <MetricCard label="Actions executed" value={desk.stats.actions.toLocaleString("en-IN")} />
        <MetricCard label="Revenue recovered" value={formatINR(desk.stats.recoveredPaise)} />
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Reasoning console</CardTitle>
            <CardDescription>Current task: {desk.current.reasoning}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex items-center gap-2">
              <Badge>{desk.current.task}</Badge>
              {desk.current.at ? (
                <span className="text-xs text-muted-foreground">{new Date(desk.current.at).toLocaleString("en-IN")}</span>
              ) : null}
            </div>
            <ol className="space-y-2 font-mono text-xs">
              {stream.map((step) => (
                <li key={step.stage} className="border-b border-border/40 pb-1.5 last:border-0">
                  <span className="text-primary">{step.stage}</span>
                  <span className="ml-2 text-foreground">{step.summary}</span>
                </li>
              ))}
            </ol>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Autopilot</CardTitle>
            <CardDescription>Executes detect → policy → act on the live workflow</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <Select value={mode} onChange={(e) => setMode(e.target.value as AutopilotRunMode)}>
              <option value="ANALYSIS_ONLY">Analysis only</option>
              <option value="APPROVAL_REQUIRED">Approval required</option>
              <option value="FULL_AUTOPILOT">Full autopilot</option>
            </Select>
            <Button className="w-full" disabled={busy} onClick={() => void tick("FULL_AUTOPILOT")}>
              {busy ? "Running loop…" : "Enable Autopilot"}
            </Button>
            <Button className="w-full" variant="outline" disabled={busy} onClick={() => void tick()}>
              Run agent tick
            </Button>
            <div className="flex gap-2">
              <Button size="sm" variant={active ? "default" : "outline"} onClick={() => toggleAutopilot(active ? "OFF" : "APPROVAL")}>
                {active ? "On" : "Off"}
              </Button>
              <Button size="sm" variant="ghost" onClick={() => toggleAutopilot("FULL")}>Full</Button>
            </div>
            <p className="text-[11px] text-muted-foreground">
              Allowed actions execute through the payment provider. High-value tickets wait here.
            </p>
          </CardContent>
        </Card>
      </div>

      {intelligence ? (
        <AIDecisionCard
          decision={intelligence.decision}
          onApprove={() => void tick("FULL_AUTOPILOT")}
          onReject={() => void setApproval("REJECTED")}
          busy={busy}
        />
      ) : null}

      {intelligence ? (
        <AgentPolicyPanel
          policy={intelligence.policy}
          approval={intelligence.approval}
          onApprove={() => void setApproval("APPROVED")}
          onReject={() => void setApproval("REJECTED")}
          busy={busy}
        />
      ) : null}

      {intelligence && desk.stats.recoveredPaise > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>Predicted vs actual</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-2 sm:grid-cols-3 text-sm">
            <p>Predicted {formatINR(intelligence.accuracy.predictedPaise)}</p>
            <p>Actual {formatINR(intelligence.accuracy.actualPaise)}</p>
            <p>Accuracy {formatPercent(intelligence.accuracy.accuracy)}</p>
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader><CardTitle>Agent activity</CardTitle></CardHeader>
        <CardContent className="space-y-2 text-sm">
          {desk.activity.map((row) => (
            <div key={row.timestamp + row.message} className="flex justify-between gap-3 border-b border-border/50 py-1.5 last:border-0">
              <span>{row.message}</span>
              <span className="shrink-0 text-xs text-muted-foreground">{new Date(row.timestamp).toLocaleTimeString("en-IN")}</span>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
