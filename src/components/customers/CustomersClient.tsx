"use client";

import { useCallback, useEffect, useState, Fragment } from "react";

import { api } from "@/lib/client/api";
import { formatINR } from "@/lib/utils/money";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/states";

interface Customer {
  id: string;
  name: string;
  email: string;
  phone: string;
  lifetimeValuePaise: number;
  successfulPayments: number;
  failedPayments: number;
  preferredPaymentMethod: string;
  riskLevel: string;
  segments?: string[];
  recoveryProbability?: number;
  nextBestAction?: string;
  nextBestReason?: string;
}

export function CustomersClient() {
  const [q, setQ] = useState("");
  const [items, setItems] = useState<Customer[]>([]);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ limit: "40" });
      if (q) params.set("q", q);
      const data = await api<{ items: Customer[]; total: number }>(`/api/customers?${params}`);
      setItems(data.items);
      setTotal(data.total);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load customers");
    } finally {
      setLoading(false);
    }
  }, [q]);

  useEffect(() => {
    const t = window.setTimeout(() => void load(), 200);
    return () => window.clearTimeout(t);
  }, [load]);

  return (
    <div className="space-y-4 p-6">
      <div className="flex items-center gap-2">
        <Input placeholder="Search name, email, phone" value={q} onChange={(e) => setQ(e.target.value)} className="max-w-xs" />
        <p className="ml-auto text-xs text-muted-foreground">{total.toLocaleString("en-IN")} customers</p>
      </div>
      {error ? <ErrorState message={error} onRetry={load} /> : null}
      {loading ? <Skeleton className="h-64" /> : null}
      {!loading && items.length === 0 ? <EmptyState title="No customers" detail="Seed the twin to populate customer history." /> : null}
      {!loading && items.length > 0 ? (
        <div className="overflow-x-auto rounded-xl border border-border">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead className="bg-secondary/50 text-[11px] uppercase tracking-wide text-muted-foreground">
              <tr>
                {["Customer", "Email", "LTV", "Success", "Failed", "Method", "Risk", "Next action"].map((h) => (
                  <th key={h} className="px-3 py-2 font-medium">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {items.map((row) => (
                <Fragment key={row.id}>
                <tr
                  className="cursor-pointer border-t border-border/70"
                  onClick={() => setOpen(open === row.id ? null : row.id)}
                >
                  <td className="px-3 py-2">{row.name}</td>
                  <td className="px-3 py-2 text-xs text-muted-foreground">{row.email}</td>
                  <td className="px-3 py-2 tabular">{formatINR(row.lifetimeValuePaise)}</td>
                  <td className="px-3 py-2 tabular">{row.successfulPayments}</td>
                  <td className="px-3 py-2 tabular">{row.failedPayments}</td>
                  <td className="px-3 py-2 text-xs">{row.preferredPaymentMethod}</td>
                  <td className="px-3 py-2"><Badge variant={row.riskLevel === "HIGH" ? "leak" : "muted"}>{row.riskLevel}</Badge></td>
                  <td className="px-3 py-2 text-xs">{row.nextBestAction?.replaceAll("_", " ") ?? "—"}</td>
                </tr>
                {open === row.id ? (
                  <tr className="border-t border-border/40 bg-secondary/30">
                    <td colSpan={8} className="px-3 py-3 text-sm">
                      <p className="text-[11px] uppercase tracking-wide text-muted-foreground">Next best action</p>
                      <p className="mt-1 font-medium">{row.nextBestAction?.replaceAll("_", " ") ?? "Score this customer on the live twin"}</p>
                      <p className="mt-1 text-muted-foreground">{row.nextBestReason ?? "Open a failed transaction to see payment-history reasoning."}</p>
                      {row.segments?.length ? (
                        <p className="mt-2 text-xs text-muted-foreground">Segment: {row.segments.join(", ")}</p>
                      ) : null}
                    </td>
                  </tr>
                ) : null}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </div>
  );
}
