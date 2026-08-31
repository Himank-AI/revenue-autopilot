"use client";

import { useCallback, useEffect, useState } from "react";

import { api } from "@/lib/client/api";
import { toast } from "@/components/ui/toaster";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ErrorState, Skeleton } from "@/components/ui/states";
import { RECOVERY_ACTIONS, type RecoveryAction } from "@/lib/types";

interface SettingsPayload {
  policy: {
    minRecoveryProbability: number;
    maxRetryAttempts: number;
    highValueApprovalPaise: number;
    maxRemindersPerCustomer: number;
    maxTransactionAmountPaise: number;
    allowedActions: RecoveryAction[];
    autopilotMode: string;
  };
  merchant: { autopilotStatus: string; name: string };
  runtime: {
    providerMode: string;
    requestedProviderMode: string;
    razorpayConfigured: boolean;
    webhookConfigured: boolean;
    fallbackReason: string | null;
  };
}

export function SettingsClient() {
  const [data, setData] = useState<SettingsPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setData(await api<SettingsPayload>("/api/settings"));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load settings");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function save(patch: Record<string, unknown>) {
    setBusy(true);
    try {
      const next = await api<SettingsPayload>("/api/settings", { method: "PATCH", body: JSON.stringify(patch) });
      setData((prev) => (prev ? { ...prev, ...next } : next));
      toast("Policy saved");
      await load();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Save failed", "err");
    } finally {
      setBusy(false);
    }
  }

  if (error) return <div className="p-6"><ErrorState message={error} onRetry={load} /></div>;
  if (!data) return <div className="p-6"><Skeleton className="h-64" /></div>;
  const p = data.policy;

  return (
    <div className="grid gap-4 p-6 lg:grid-cols-2">
      <Card className="lg:col-span-2">
        <CardHeader>
          <CardTitle>Demo vs live</CardTitle>
          <CardDescription>
            Demo mode uses a controlled dataset and simulated rupees. It never settles through Razorpay.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            disabled={busy}
            onClick={() => {
              void api("/api/demo", { method: "POST", body: JSON.stringify({ action: "enable" }) })
                .then(() => {
                  window.dispatchEvent(new Event("ra-mode"));
                  toast("Demo mode on — simulated rupees only");
                })
                .catch((err: unknown) => toast(err instanceof Error ? err.message : "Failed", "err"));
            }}
          >
            Enable demo mode
          </Button>
          <Button
            variant="outline"
            disabled={busy}
            onClick={() => {
              void api("/api/demo", { method: "POST", body: JSON.stringify({ action: "reset" }) })
                .then(() => {
                  window.dispatchEvent(new Event("ra-mode"));
                  window.dispatchEvent(new CustomEvent("ra-demo", { detail: { action: "reset" } }));
                  toast("Demo reset");
                })
                .catch((err: unknown) => toast(err instanceof Error ? err.message : "Failed", "err"));
            }}
          >
            Reset demo
          </Button>
          <Button
            variant="ghost"
            disabled={busy}
            onClick={() => {
              void api("/api/demo", { method: "POST", body: JSON.stringify({ action: "disable" }) })
                .then(() => {
                  window.dispatchEvent(new Event("ra-mode"));
                  toast("Live twin restored");
                })
                .catch((err: unknown) => toast(err instanceof Error ? err.message : "Failed", "err"));
            }}
          >
            Exit demo / live mode
          </Button>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Autopilot mode</CardTitle>
          <CardDescription>Merchant-level switch. The LLM never executes payments.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <Select
            value={data.merchant.autopilotStatus}
            disabled={busy}
            onChange={(e) => void save({ autopilotStatus: e.target.value })}
          >
            <option value="OFF">Off</option>
            <option value="ANALYSIS">Analysis only</option>
            <option value="APPROVAL">Approval required</option>
            <option value="FULL">Full autopilot</option>
          </Select>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Provider mode</CardTitle>
          <CardDescription>Controlled by PAYMENT_PROVIDER_MODE. Secrets stay on the server.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          <Row label="Effective" value={data.runtime.providerMode} />
          <Row label="Requested" value={data.runtime.requestedProviderMode} />
          <Row label="Razorpay keys" value={data.runtime.razorpayConfigured ? "present" : "missing"} />
          <Row label="Webhook secret" value={data.runtime.webhookConfigured ? "present" : "missing"} />
          {data.runtime.fallbackReason ? <Badge variant="leak">{data.runtime.fallbackReason}</Badge> : null}
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Recovery threshold</CardTitle>
        </CardHeader>
        <CardContent className="flex gap-2">
          <Input
            type="number"
            step="0.05"
            min={0}
            max={1}
            defaultValue={p.minRecoveryProbability}
            onBlur={(e) => void save({ minimumRecoveryProbability: Number(e.target.value) })}
          />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Retry limits</CardTitle>
        </CardHeader>
        <CardContent>
          <Input
            type="number"
            min={0}
            max={8}
            defaultValue={p.maxRetryAttempts}
            onBlur={(e) => void save({ maximumRetryAttempts: Number(e.target.value) })}
          />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Approval threshold (paise)</CardTitle>
        </CardHeader>
        <CardContent>
          <Input
            type="number"
            defaultValue={p.highValueApprovalPaise}
            onBlur={(e) => void save({ requireApprovalAboveAmount: Number(e.target.value) })}
          />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Reminder limits</CardTitle>
        </CardHeader>
        <CardContent>
          <Input
            type="number"
            min={0}
            max={10}
            defaultValue={p.maxRemindersPerCustomer}
            onBlur={(e) => void save({ maximumCustomerReminders: Number(e.target.value) })}
          />
        </CardContent>
      </Card>
      <Card className="lg:col-span-2">
        <CardHeader>
          <CardTitle>Allowed actions</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          {RECOVERY_ACTIONS.map((action) => {
            const on = p.allowedActions.includes(action);
            return (
              <Button
                key={action}
                size="sm"
                variant={on ? "default" : "outline"}
                disabled={busy}
                onClick={() => {
                  const next = on ? p.allowedActions.filter((a) => a !== action) : [...p.allowedActions, action];
                  void save({ allowedActions: next });
                }}
              >
                {action.replaceAll("_", " ")}
              </Button>
            );
          })}
        </CardContent>
      </Card>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between border-b border-border/50 py-1.5 last:border-0">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-mono text-xs">{value}</span>
    </div>
  );
}
