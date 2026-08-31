import Link from "next/link";

export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <Link href="/" className="flex items-center gap-2.5 text-foreground">
      <span className="flex h-8 w-8 items-center justify-center rounded-md bg-primary text-primary-foreground font-mono text-xs font-semibold">
        RA
      </span>
      {compact ? null : (
        <span className="leading-tight">
          <span className="block font-display text-[15px]">Revenue Autopilot</span>
          <span className="block text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
            Recover lost revenue
          </span>
        </span>
      )}
    </Link>
  );
}
