"use client";

import { useCallback, useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";

import { api } from "@/lib/client/api";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { DEMO } from "@/lib/demo/snapshot";
import { toast } from "@/components/ui/toaster";

interface Status {
  demoMode: boolean;
  operatingMode: "DEMO" | "LIVE_RAZORPAY" | "LIVE_MOCK";
  provider: { effective: string };
}

function cookieDemo() {
  return typeof document !== "undefined" && document.cookie.split(";").some((part) => part.trim().startsWith("ra_demo=1"));
}

export function ModeBanner() {
  const pathname = usePathname();
  const router = useRouter();
  const [status, setStatus] = useState<Status | null>(null);

  const load = useCallback(async () => {
    try {
      const data = await api<Status>("/api/status");
      setStatus({ ...data, demoMode: data.demoMode || cookieDemo() });
    } catch {
      setStatus({
        demoMode: cookieDemo(),
        operatingMode: cookieDemo() ? "DEMO" : "LIVE_MOCK",
        provider: { effective: "mock" },
      });
    }
  }, []);

  useEffect(() => {
    void load();
    const onMode = () => void load();
    window.addEventListener("ra-mode", onMode);
    return () => window.removeEventListener("ra-mode", onMode);
  }, [load, pathname]);

  const demo = status?.demoMode ?? false;
  const liveLabel =
    status?.operatingMode === "LIVE_RAZORPAY" ? "LIVE / RAZORPAY MODE" : "LIVE / MOCK MODE";

  async function setDemo(enabled: boolean) {
    await api("/api/demo", { method: "POST", body: JSON.stringify({ action: enabled ? "enable" : "disable" }) });
    window.dispatchEvent(new Event("ra-mode"));
    toast(enabled ? "Demo mode on — simulated rupees only" : "Switched to live twin");
    await load();
    if (enabled && !pathname.startsWith("/demo")) router.push("/demo");
    else router.refresh();
  }

  async function resetDemo() {
    await api("/api/demo", { method: "POST", body: JSON.stringify({ action: "reset" }) });
    window.dispatchEvent(new Event("ra-mode"));
    window.dispatchEvent(new CustomEvent("ra-demo", { detail: { action: "reset" } }));
    toast("Demo reset to deterministic start");
    await load();
    if (!pathname.startsWith("/demo")) router.push("/demo");
  }

  return (
    <div className={`flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2 md:px-6 ${demo ? "border-accent/40 bg-accent/10" : "border-border bg-secondary/30"}`}>
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant={demo ? "gold" : "outline"} className={demo ? "px-3 py-1 text-[12px] tracking-[0.14em]" : ""}>
          {demo ? "DEMO MODE" : liveLabel}
        </Badge>
        <p className={`text-[11px] ${demo ? "text-gold" : "text-muted-foreground"}`}>
          {demo ? DEMO.disclaimer : "Live Digital Revenue Twin. Recovery uses the configured payment provider."}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        {demo ? (
          <>
            <Button size="sm" variant="outline" onClick={() => void resetDemo()}>
              Reset Demo
            </Button>
            <Button size="sm" variant="ghost" onClick={() => void setDemo(false)}>
              Exit to live
            </Button>
          </>
        ) : (
          <Button size="sm" variant="outline" onClick={() => void setDemo(true)}>
            Enter demo mode
          </Button>
        )}
      </div>
    </div>
  );
}
