"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";

import { api } from "@/lib/client/api";
import { toast } from "@/components/ui/toaster";
import { formatINR, formatPercent } from "@/lib/utils/money";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/states";

interface Row {
  id: string;
  transactionId: string;
  customer: string;
  amountPaise: number;
  failure: string | null;
  recoveryScore: number;
  probability: number;
  expectedRecoveryPaise: number;
  recommendedAction: string;
  risk: string;
  status: string;
}

export function RecoveryClient() {
  const [q, setQ] = useState("");
  const [sort, setSort] = useState("expected");
  const [risk, setRisk] = useState("");
  const [rows, setRows] = useState<Row[]>([]);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    const initial = new URLSearchParams(window.location.search).get("q");
    if (initial) setQ(initial);
  }, []);

  const query = useMemo(() => {
    const params = new URLSearchParams({ sort, limit: "40" });
    if (q) params.set("q", q);
    if (risk) params.set("risk", risk);
    return params.toString();
  }, [q, sort, risk]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api<{ items: Row[]; total: number }>(`/api/recovery?${query}`);
      setRows(data.items);
      setTotal(data.total);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load opportunities");
    } finally {
      setLoading(false);
    }
  }, [query]);

  useEffect(() => {
    void load();
  }, [load]);

  async function act(id: string, kind: "retry" | "link") {
    setBusy(id);
    try {
      const path = kind === "retry" ? `/api/payments/${id}/retry` : `/api/payments/${id}/payment-link`;
      const result = await api<{ disclaimer?: string }>(path, { method: "POST" });
      toast(result.disclaimer ?? (kind === "retry" ? "Retry submitted" : "Payment link issued"));
      await load();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Action failed", "err");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-4 p-6">
      <div className="flex flex-wrap items-center gap-2">
        <Input placeholder="Search customer or id" value={q} onChange={(e) => setQ(e.target.value)} className="max-w-xs" />
        <Select value={sort} onChange={(e) => setSort(e.target.value)}>
          <option value="expected">Expected recovery</option>
          <option value="score">Score</option>
          <option value="amount">Amount</option>
          <option value="probability">Probability</option>
        </Select>
        <Select value={risk} onChange={(e) => setRisk(e.target.value)}>
          <option value="">All risk</option>
          <option value="LOW">Low</option>
          <option value="MEDIUM">Medium</option>
          <option value="HIGH">High</option>
        </Select>
        <p className="ml-auto text-xs text-muted-foreground">{total.toLocaleString("en-IN")} open</p>
      </div>
      {error ? <ErrorState message={error} onRetry={load} /> : null}
      {loading ? <Skeleton className="h-64" /> : null}
      {!loading && !error && rows.length === 0 ? (
        <EmptyState title="No recovery opportunities" detail="Run the AI agent to score failed payments." />
      ) : null}
      {!loading && rows.length > 0 ? (
        <div className="overflow-x-auto rounded-xl border border-border">
          <table className="w-full min-w-[960px] text-left text-sm">
            <thead className="bg-secondary/50 text-[11px] uppercase tracking-wide text-muted-foreground">
              <tr>
                {["Customer", "Amount", "Failure", "Score", "Probability", "Expected", "Action", "Risk", "Status", "Actions"].map((h) => (
                  <th key={h} className="px-3 py-2 font-medium">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id} className="border-t border-border/70">
                  <td className="px-3 py-2">
                    <Link href={`/transactions/${row.transactionId}`} className="hover:underline">
                      {row.customer}
                    </Link>
                  </td>
                  <td className="px-3 py-2 tabular">{formatINR(row.amountPaise)}</td>
                  <td className="px-3 py-2 text-xs">{row.failure ?? "—"}</td>
                  <td className="px-3 py-2 tabular">{row.recoveryScore}</td>
                  <td className="px-3 py-2 tabular">{formatPercent(row.probability)}</td>
                  <td className="px-3 py-2 tabular">{formatINR(row.expectedRecoveryPaise)}</td>
                  <td className="px-3 py-2 text-xs">{row.recommendedAction.replaceAll("_", " ")}</td>
                  <td className="px-3 py-2"><Badge variant={row.risk === "HIGH" ? "leak" : row.risk === "MEDIUM" ? "gold" : "muted"}>{row.risk}</Badge></td>
                  <td className="px-3 py-2 text-xs">{row.status}</td>
                  <td className="px-3 py-2">
                    <div className="flex gap-1">
                      <Button size="sm" variant="outline" disabled={busy === row.transactionId} onClick={() => act(row.transactionId, "retry")}>
                        Retry
                      </Button>
                      <Button size="sm" variant="ghost" disabled={busy === row.transactionId} onClick={() => act(row.transactionId, "link")}>
                        Link
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </div>
  );
}
