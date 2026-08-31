"use client";

import { useEffect, useState } from "react";

type ToastItem = { id: number; message: string; variant: "ok" | "err" };

const listeners = new Set<(items: ToastItem[]) => void>();
let items: ToastItem[] = [];
let seq = 0;

export function toast(message: string, variant: "ok" | "err" = "ok") {
  seq += 1;
  const next = [...items, { id: seq, message, variant }];
  items = next.slice(-4);
  listeners.forEach((fn) => fn(items));
  window.setTimeout(() => {
    items = items.filter((row) => row.id !== seq);
    listeners.forEach((fn) => fn(items));
  }, 4200);
}

export function Toaster() {
  const [queue, setQueue] = useState<ToastItem[]>([]);
  useEffect(() => {
    listeners.add(setQueue);
    return () => {
      listeners.delete(setQueue);
    };
  }, []);
  if (queue.length === 0) return null;
  return (
    <div className="pointer-events-none fixed right-4 bottom-4 z-50 flex w-80 flex-col gap-2">
      {queue.map((row) => (
        <div
          key={row.id}
          className={`pointer-events-auto rounded-md border px-3 py-2 text-sm shadow-lg ${
            row.variant === "err"
              ? "border-destructive/40 bg-card text-destructive"
              : "border-primary/30 bg-card text-foreground"
          }`}
        >
          {row.message}
        </div>
      ))}
    </div>
  );
}
