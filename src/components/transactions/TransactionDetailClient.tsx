"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";

import { api } from "@/lib/client/api";
import { toast } from "@/components/ui/toaster";
import { formatINR, formatPercent } from "@/lib/utils/money";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ErrorState, Skeleton } from "@/components/ui/states";

interface Detail {
  transaction: {
    id: string;
    amountPaise: number;
    status: string;
    paymentMethod: string;
    failureReason: string | null;
    recoveryScore: number;
    recoveryProbability: number;
    estimatedRecoverableAmountPaise: number;
    recommendedAction: string | null;
    riskLevel: string;
    orderId: string;
    paymentId: string;
    createdAt: string;
    customer?: { name: string; email: string; phone: string; lifetimeValuePaise: number };
    attempts?: { attemptNumber: number; status: string; paymentMethod: string; timestamp: string; failureReason: string | null }[];
  };
  analysis?: {
    reasoning: string;
    factors: { factor: string; score: number; weight: number; note: string }[];
    recommendedAction: string;
    nextBestAction?: string;
    nextBestReason?: string;
  };
  policy?: { verdict: string; reason: string };
  actions?: { id: string; actionType: string; status: string; reason: string; recoveredAmountPaise: number; executedAt: string | null }[];
}

export function TransactionDetailClient() {
  const params = useParams<{ id: string }>();
  const [data, setData] = useState<Detail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      setData(await api<Detail>(`/api/transactions/${params.id}`));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Not found");
    }
  }, [params.id]);

  useEffect(() => {
    void load();
  }, [load]);

  async function act(kind: "retry" | "link") {
    if (!data) return;
    setBusy(true);
    try {
      const result = await api<{ disclaimer?: string }>(
        kind === "retry" ? `/api/payments/${data.transaction.id}/retry` : `/api/payments/${data.transaction.id}/payment-link`,
        { method: "POST" },
      );
      toast(result.disclaimer ?? (kind === "retry" ? "Retry executed" : "Payment link created"));
      await load();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed", "err");
    } finally {
      setBusy(false);
    }
  }

  if (error) return <div className="p-6"><ErrorState message={error} onRetry={load} /></div>;
  if (!data) return <div className="p-6"><Skeleton className="h-96" /></div>;
  const t = data.transaction;

  return (
    <div className="space-y-4 p-6">
      <p className="text-xs text-muted-foreground">
        <Link href="/transactions" className="hover:underline">Transactions</Link> / {t.id}
      </p>
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle>Transaction</CardTitle>
              <Badge variant={t.status === "SUCCESS" ? "default" : "leak"}>{t.status}</Badge>
            </div>
            <CardDescription>{t.paymentId} · {t.orderId}</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-2 text-sm">
            <Field label="Amount" value={formatINR(t.amountPaise)} />
            <Field label="Method" value={t.paymentMethod} />
            <Field label="Failure" value={t.failureReason ?? "—"} />
            <Field label="Risk" value={t.riskLevel} />
            <Field label="Recovery score" value={String(t.recoveryScore)} />
            <Field label="Probability" value={formatPercent(t.recoveryProbability)} />
            <Field label="Expected recovery" value={formatINR(t.estimatedRecoverableAmountPaise)} />
            <Field label="AI recommendation" value={t.recommendedAction?.replaceAll("_", " ") ?? "—"} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Customer</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <Field label="Name" value={t.customer?.name ?? "—"} />
            <Field label="Email" value={t.customer?.email ?? "—"} />
            <Field label="Phone" value={t.customer?.phone ?? "—"} />
            <Field label="LTV" value={formatINR(t.customer?.lifetimeValuePaise ?? 0)} />
            {data.analysis?.nextBestAction ? (
              <div className="rounded-md border border-primary/30 bg-primary/5 p-3 sm:col-span-2">
                <p className="text-[11px] uppercase tracking-wide text-primary">Next best action</p>
                <p className="mt-1 font-medium">{data.analysis.nextBestAction.replaceAll("_", " ")}</p>
                <p className="mt-1 text-xs text-muted-foreground">{data.analysis.nextBestReason}</p>
              </div>
            ) : null}
            <div className="flex gap-2 pt-2">
              <Button size="sm" disabled={busy} onClick={() => act("retry")}>Retry</Button>
              <Button size="sm" variant="outline" disabled={busy} onClick={() => act("link")}>Payment link</Button>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Why did AI choose this?</CardTitle>
          <CardDescription>Signals from the recovery engine</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-sm leading-relaxed">{data.analysis?.reasoning ?? "Score this payment to see reasoning."}</p>
          <div className="grid gap-2 md:grid-cols-2">
            {(data.analysis?.factors ?? []).map((factor) => (
              <div key={factor.factor} className="rounded-md border border-border px-3 py-2 text-sm">
                <div className="flex justify-between text-xs text-muted-foreground">
                  <span>{factor.factor.replaceAll("_", " ")}</span>
                  <span>w {Math.round(factor.weight * 100)}%</span>
                </div>
                <p className="mt-1 tabular">{factor.score}</p>
                <p className="text-xs text-muted-foreground">{factor.note}</p>
              </div>
            ))}
          </div>
          {data.policy ? (
            <p className="text-xs text-muted-foreground">
              Policy {data.policy.verdict}: {data.policy.reason}
            </p>
          ) : null}
        </CardContent>
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Payment timeline</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-sm">
            {(t.attempts ?? []).map((attempt) => (
              <div key={attempt.attemptNumber} className="flex justify-between border-b border-border/50 py-1.5 last:border-0">
                <span>#{attempt.attemptNumber} {attempt.status} · {attempt.paymentMethod}</span>
                <span className="text-xs text-muted-foreground">{new Date(attempt.timestamp).toLocaleString("en-IN")}</span>
              </div>
            ))}
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Action history</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-sm">
            {(data.actions ?? []).length === 0 ? <p className="text-muted-foreground">No AI actions yet.</p> : null}
            {(data.actions ?? []).map((action) => (
              <div key={action.id} className="border-b border-border/50 py-1.5 last:border-0">
                <div className="flex justify-between">
                  <span>{action.actionType.replaceAll("_", " ")}</span>
                  <Badge variant="muted">{action.status}</Badge>
                </div>
                <p className="text-xs text-muted-foreground">{action.reason}</p>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-[11px] uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="mt-0.5">{value}</p>
    </div>
  );
}
