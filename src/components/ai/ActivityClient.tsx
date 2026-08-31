"use client";

import { useCallback, useEffect, useState } from "react";

import { api } from "@/lib/client/api";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/states";

interface EventRow {
  type: string;
  message: string;
  timestamp: string;
}

export function ActivityClient() {
  const [items, setItems] = useState<EventRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api<{ items: EventRow[] }>("/api/activity?limit=80");
      setItems(data.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load activity");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    const id = window.setInterval(() => void load(), 15000);
    return () => window.clearInterval(id);
  }, [load]);

  return (
    <div className="space-y-4 p-6">
      {error ? <ErrorState message={error} onRetry={load} /> : null}
      {loading && items.length === 0 ? <Skeleton className="h-64" /> : null}
      {!loading && items.length === 0 ? (
        <EmptyState title="No agent events" detail="Run a tick from the AI Agent page to populate this feed." />
      ) : null}
      <ol className="space-y-2">
        {items.map((row, index) => (
          <li key={`${row.timestamp}-${index}`} className="flex gap-3 rounded-lg border border-border bg-card px-4 py-3 text-sm">
            <span className="mt-0.5 text-primary">✓</span>
            <div className="min-w-0 flex-1">
              <p>{row.message}</p>
              <p className="mt-0.5 text-[11px] uppercase tracking-wide text-muted-foreground">{row.type}</p>
            </div>
            <span className="shrink-0 text-xs text-muted-foreground">
              {new Date(row.timestamp).toLocaleString("en-IN")}
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}
