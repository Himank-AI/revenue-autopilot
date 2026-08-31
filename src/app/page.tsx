import Link from "next/link";

import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { LoopStrip } from "@/components/dashboard/LoopStrip";
import { AGENT_LOOP_STAGES } from "@/lib/types";
import { StartDemoButton } from "@/components/demo/StartDemoButton";
import { Toaster } from "@/components/ui/toaster";

export default function LandingPage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-5xl flex-col justify-center px-6 py-16">
      <Toaster />
      <Badge variant="gold" className="w-fit">
        Razorpay hackathon · 2-minute demo
      </Badge>
      <p className="mt-6 text-xs uppercase tracking-[0.28em] text-muted-foreground">
        Digital Revenue Twin + Autonomous AI Agent
      </p>
      <h1 className="mt-3 font-display text-5xl leading-tight tracking-tight md:text-6xl">
        Recover lost revenue.
        <br />
        Automatically.
      </h1>
      <p className="mt-5 max-w-xl text-base leading-relaxed text-muted-foreground">
        Revenue Autopilot is an AI employee for merchants. It finds leakage in failed payments,
        predicts which rupees are actually recoverable, simulates the intervention, then acts
        inside policy — and learns from what came back.
      </p>
      <div className="mt-8 flex flex-wrap gap-3">
        <StartDemoButton />
        <Button asChild size="lg" variant="outline">
          <Link href="/dashboard">Open the command desk</Link>
        </Button>
        <Button asChild size="lg" variant="ghost">
          <Link href="/ai-agent">Meet the employee</Link>
        </Button>
      </div>
      <p className="mt-4 max-w-xl text-[11px] text-muted-foreground">
        Demo mode uses a controlled dataset and simulated rupees. It is not a Razorpay settlement.
        Live / Razorpay mode stays on the command desk.
      </p>
      <div className="mt-14">
        <LoopStrip />
        <p className="mt-3 font-mono text-[11px] text-muted-foreground">
          {AGENT_LOOP_STAGES.join(" → ")}
        </p>
      </div>
    </main>
  );
}
