"use client";

import { useEffect, useState } from "react";

import { api } from "@/lib/client/api";
import { Badge } from "@/components/ui/badge";

export function OperatingModeBadge() {
  const [label, setLabel] = useState("LIVE / MOCK");
  const [demo, setDemo] = useState(false);

  useEffect(() => {
    const load = () => {
      void api<{ operatingMode?: string; demoMode?: boolean }>("/api/status")
        .then((row) => {
          const isDemo = Boolean(row.demoMode);
          setDemo(isDemo);
          setLabel(
            isDemo
              ? "DEMO MODE"
              : row.operatingMode === "LIVE_RAZORPAY"
                ? "LIVE / RAZORPAY MODE"
                : "LIVE / MOCK MODE",
          );
        })
        .catch(() => undefined);
    };
    load();
    window.addEventListener("ra-mode", load);
    return () => window.removeEventListener("ra-mode", load);
  }, []);

  return <Badge variant={demo ? "gold" : "outline"}>{label}</Badge>;
}
