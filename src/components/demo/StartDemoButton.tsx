"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

import { api } from "@/lib/client/api";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toaster";

export function StartDemoButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  return (
    <Button
      size="lg"
      disabled={busy}
      onClick={() => {
        setBusy(true);
        void api("/api/demo", { method: "POST", body: JSON.stringify({ action: "enable" }) })
          .then(() => router.push("/demo"))
          .catch((err: unknown) => {
            toast(err instanceof Error ? err.message : "Could not start demo", "err");
            setBusy(false);
          });
      }}
    >
      {busy ? "Opening…" : "Launch 2-minute demo"}
    </Button>
  );
}
