"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";

import { api } from "@/lib/client/api";
import { toast } from "@/components/ui/toaster";
import { DEMO_COMMANDS } from "@/lib/demo/snapshot";
import { parseDemoIntent } from "@/lib/demo/intent";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

interface Answer {
  title: string;
  body: string;
  demoAction?: "simulate" | "recover" | "none";
  source?: string;
  disclaimer?: string;
}

export function CommandBar({ demo }: { demo: boolean }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const clear = () => {
      setQ("");
      setAnswer(null);
    };
    const onDemo = (event: Event) => {
      const action = (event as CustomEvent<{ action?: string }>).detail?.action;
      if (action === "reset") clear();
    };
    window.addEventListener("ra-command-reset", clear);
    window.addEventListener("ra-demo", onDemo);
    return () => {
      window.removeEventListener("ra-command-reset", clear);
      window.removeEventListener("ra-demo", onDemo);
    };
  }, []);

  const ask = useCallback(
    async (query: string) => {
      const text = query.trim();
      if (!text) return;
      setBusy(true);
      try {
        const data = await api<Answer>("/api/command", { method: "POST", body: JSON.stringify({ q: text }) });
        setAnswer(data);
        const intent = parseDemoIntent(text);
        if (data.demoAction === "simulate" || intent === "simulate_retry") {
          if (demo) {
            window.dispatchEvent(new CustomEvent("ra-demo", { detail: { action: "simulate" } }));
            if (!window.location.pathname.startsWith("/demo")) router.push("/demo");
          } else if (!window.location.pathname.startsWith("/analytics")) {
            router.push("/analytics");
          }
        }
        if (data.demoAction === "recover" || intent === "recover") {
          if (demo) {
            window.dispatchEvent(new CustomEvent("ra-demo", { detail: { action: "recover" } }));
            if (!window.location.pathname.startsWith("/demo")) router.push("/demo");
          } else if (!window.location.pathname.startsWith("/ai-agent")) {
            router.push("/ai-agent");
          }
        }
      } catch (err) {
        toast(err instanceof Error ? err.message : "Command failed", "err");
      } finally {
        setBusy(false);
      }
    },
    [demo, router],
  );

  return (
    <div className="border-b border-border bg-ink/40 px-4 py-3 md:px-6">
      <form
        className="flex flex-col gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void ask(q);
        }}
      >
        <div className="flex gap-2">
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Ask Revenue Autopilot..."
            className="bg-card"
          />
          <Button type="submit" disabled={busy}>
            {busy ? "…" : "Ask"}
          </Button>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {DEMO_COMMANDS.map((item) => (
            <button
              key={item}
              type="button"
              className="rounded-full border border-border px-2.5 py-0.5 text-[11px] text-muted-foreground hover:border-primary/40 hover:text-foreground"
              onClick={() => {
                setQ(item);
                void ask(item);
              }}
            >
              {item}
            </button>
          ))}
        </div>
      </form>
      {answer ? (
        <div className="ra-fade mt-3 rounded-lg border border-border bg-card px-3 py-2 text-sm">
          <p className="text-[11px] uppercase tracking-wide text-muted-foreground">
            {answer.title}
            {answer.source ? ` · ${answer.source}` : ""}
          </p>
          <p className="mt-1 leading-relaxed">{answer.body}</p>
          {answer.disclaimer ? <p className="mt-1 text-[11px] text-gold">{answer.disclaimer}</p> : null}
        </div>
      ) : null}
    </div>
  );
}
