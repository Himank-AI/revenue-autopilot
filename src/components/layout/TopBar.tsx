import { getPublicRuntimeStatus } from "@/lib/env";
import { Badge } from "@/components/ui/badge";
import { OperatingModeBadge } from "@/components/demo/OperatingModeBadge";

export function TopBar({ title, subtitle }: { title: string; subtitle?: string }) {
  const status = getPublicRuntimeStatus();

  return (
    <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-6 py-4">
      <div>
        <h1 className="font-display text-xl tracking-tight">{title}</h1>
        {subtitle ? <p className="mt-0.5 text-sm text-muted-foreground">{subtitle}</p> : null}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <OperatingModeBadge />
        <Badge variant="outline">Provider · {status.providerMode}</Badge>
        {status.fallbackReason ? <Badge variant="leak">Mock fallback</Badge> : null}
        {status.requestedProviderMode === "razorpay" && status.razorpayConfigured ? (
          <Badge variant="default">Razorpay live</Badge>
        ) : (
          <Badge variant="muted">Keys server-side</Badge>
        )}
      </div>
    </header>
  );
}
