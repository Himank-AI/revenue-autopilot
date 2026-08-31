import { AGENT_LOOP_STAGES } from "@/lib/types";
import { cn } from "@/lib/utils";

export function LoopStrip({ active }: { active?: string }) {
  return (
    <ol className="grid grid-cols-4 gap-1 md:grid-cols-8">
      {AGENT_LOOP_STAGES.map((stage, index) => (
        <li
          key={stage}
          className={cn(
            "rounded-md border border-border bg-secondary/40 px-2 py-2 text-center",
            active === stage && "border-primary bg-primary/10",
          )}
        >
          <span className="block font-mono text-[10px] text-muted-foreground">{index + 1}</span>
          <span className="block text-[11px] font-medium tracking-wide">{stage}</span>
        </li>
      ))}
    </ol>
  );
}
