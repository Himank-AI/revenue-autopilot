"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";

import { api } from "@/lib/client/api";
import { formatINR } from "@/lib/utils/money";
import { Input, Select } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/states";

interface Txn {
  id: string;
  amountPaise: number;
  status: string;
  paymentMethod: string;
  failureReason: string | null;
  recoveryScore: number;
  recoveryProbability: number;
  estimatedRecoverableAmountPaise: number;
  customer?: { name: string };
  createdAt: string;
}

export function TransactionsClient() {
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [items, setItems] = useState<Txn[]>([]);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ limit: "40" });
      if (q) params.set("q", q);
      if (status) params.set("status", status);
      const data = await api<{ items: Txn[]; total: number }>(`/api/transactions?${params}`);
      setItems(data.items);
      setTotal(data.total);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load transactions");
    } finally {
      setLoading(false);
    }
  }, [q, status]);

  useEffect(() => {
    const t = window.setTimeout(() => void load(), 200);
    return () => window.clearTimeout(t);
  }, [load]);

  return (
    <div className="space-y-4 p-6">
      <div className="flex flex-wrap gap-2">
        <Input placeholder="Search id, order, customer" value={q} onChange={(e) => setQ(e.target.value)} className="max-w-xs" />
        <Select value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All statuses</option>
          <option value="FAILED">Failed</option>
          <option value="ABANDONED">Abandoned</option>
          <option value="SUCCESS">Success</option>
          <option value="PENDING">Pending</option>
          <option value="REFUNDED">Refunded</option>
        </Select>
        <p className="ml-auto text-xs text-muted-foreground">{total.toLocaleString("en-IN")} payments</p>
      </div>
      {error ? <ErrorState message={error} onRetry={load} /> : null}
      {loading ? <Skeleton className="h-64" /> : null}
      {!loading && items.length === 0 ? <EmptyState title="No transactions" detail="Ingest payments or seed the twin." /> : null}
      {!loading && items.length > 0 ? (
        <div className="overflow-x-auto rounded-xl border border-border">
          <table className="w-full min-w-[800px] text-left text-sm">
            <thead className="bg-secondary/50 text-[11px] uppercase tracking-wide text-muted-foreground">
              <tr>
                {["Id", "Customer", "Amount", "Status", "Method", "Failure", "Score", "When"].map((h) => (
                  <th key={h} className="px-3 py-2 font-medium">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {items.map((row) => (
                <tr key={row.id} className="border-t border-border/70">
                  <td className="px-3 py-2 font-mono text-xs">
                    <Link href={`/transactions/${row.id}`} className="hover:underline">{row.id}</Link>
                  </td>
                  <td className="px-3 py-2">{row.customer?.name ?? "—"}</td>
                  <td className="px-3 py-2 tabular">{formatINR(row.amountPaise)}</td>
                  <td className="px-3 py-2"><Badge variant={row.status === "SUCCESS" ? "default" : row.status === "FAILED" ? "leak" : "muted"}>{row.status}</Badge></td>
                  <td className="px-3 py-2 text-xs">{row.paymentMethod}</td>
                  <td className="px-3 py-2 text-xs">{row.failureReason ?? "—"}</td>
                  <td className="px-3 py-2 tabular">{row.recoveryScore}</td>
                  <td className="px-3 py-2 text-xs text-muted-foreground">{new Date(row.createdAt).toLocaleString("en-IN")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </div>
  );
}
