"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { api } from "@/lib/client/api";
import { formatInrCompact, formatPercent } from "@/lib/utils/money";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  DEMO,
  DEMO_BUSINESS_LINE,
  DEMO_COMPARISON,
  DEMO_LEARNED,
  DEMO_POLICY_NOTE,
  DEMO_RATIONALE,
  DEMO_WHY,
} from "@/lib/demo/snapshot";
import { toast } from "@/components/ui/toaster";

const LOOP = ["Detecting...", "Scoring...", "Simulating...", "Applying policies...", "Executing...", "Measuring..."] as const;

const ACTION_TICKS = [
  { key: "retry", text: `✓ ${DEMO.actions.SMART_RETRY} smart retries` },
  { key: "link", text: `✓ ${DEMO.actions.PAYMENT_LINK} payment links` },
  { key: "alt", text: `✓ ${DEMO.actions.ALTERNATE_PAYMENT_METHOD} alternate methods` },
  { key: "remind", text: `✓ ${DEMO.actions.PAYMENT_REMINDER} reminders` },
  { key: "esc", text: `✓ ${DEMO.actions.ESCALATE} escalations` },
] as const;

const SCANS = [
  { label: "Checkout leakage", amount: DEMO.leakage.checkoutPaise },
  { label: "Payment failures", amount: DEMO.leakage.paymentPaise },
  { label: "Subscription failures", amount: DEMO.leakage.subscriptionPaise },
  { label: "Customer leakage", amount: DEMO.leakage.customerPaise },
] as const;

const RAMP_GAPS = [0, 420, 480, 580, 820, 1100] as const;

const WHY_ROWS = [
  ["Smart Retry", DEMO.actions.SMART_RETRY, DEMO_WHY.SMART_RETRY],
  ["Payment Links", DEMO.actions.PAYMENT_LINK, DEMO_WHY.PAYMENT_LINK],
  ["Alternate Payment", DEMO.actions.ALTERNATE_PAYMENT_METHOD, DEMO_WHY.ALTERNATE_PAYMENT_METHOD],
  ["Reminders", DEMO.actions.PAYMENT_REMINDER, DEMO_WHY.PAYMENT_REMINDER],
  ["Escalations", DEMO.actions.ESCALATE, DEMO_WHY.ESCALATE],
] as const;

export function DemoTheater() {
  const [step, setStep] = useState(0);
  const [recovered, setRecovered] = useState(0);
  const [loopLine, setLoopLine] = useState<string | null>(null);
  const [policyNote, setPolicyNote] = useState<string | null>(null);
  const [ticks, setTicks] = useState<string[]>([]);
  const [scanCount, setScanCount] = useState(0);
  const [showRecoverable, setShowRecoverable] = useState(false);
  const [busy, setBusy] = useState(false);
  const [paused, setPaused] = useState(false);
  const [beatKey, setBeatKey] = useState(0);
  const pausedRef = useRef(false);
  const genRef = useRef(0);
  const stepRef = useRef(0);

  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);

  useEffect(() => {
    stepRef.current = step;
  }, [step]);

  const sleep = useCallback(async (ms: number, gen: number) => {
    let left = ms;
    while (left > 0) {
      if (genRef.current !== gen) return false;
      while (pausedRef.current) {
        await new Promise((resolve) => window.setTimeout(resolve, 80));
        if (genRef.current !== gen) return false;
      }
      const slice = Math.min(80, left);
      await new Promise((resolve) => window.setTimeout(resolve, slice));
      left -= slice;
    }
    return genRef.current === gen;
  }, []);

  const cancelRuns = useCallback(() => {
    genRef.current += 1;
    setBusy(false);
  }, []);

  const reset = useCallback(async () => {
    cancelRuns();
    setStep(0);
    setRecovered(0);
    setLoopLine(null);
    setPolicyNote(null);
    setTicks([]);
    setScanCount(0);
    setShowRecoverable(false);
    setPaused(false);
    pausedRef.current = false;
    setBeatKey((n) => n + 1);
    await api("/api/demo", { method: "POST", body: JSON.stringify({ action: "reset" }) });
    window.dispatchEvent(new Event("ra-command-reset"));
    toast("Demo reset to deterministic start");
  }, [cancelRuns]);

  useEffect(() => {
    void api("/api/demo", { method: "POST", body: JSON.stringify({ action: "enable" }) });
  }, []);

  const playStep1 = useCallback(
    async (advance: boolean) => {
      const gen = ++genRef.current;
      setStep(1);
      setScanCount(0);
      setShowRecoverable(false);
      for (let i = 1; i <= SCANS.length; i += 1) {
        if (!(await sleep(720, gen))) return;
        setScanCount(i);
      }
      if (!advance) return;
      if (!(await sleep(900, gen))) return;
      setStep(2);
      setShowRecoverable(false);
      if (!(await sleep(1100, gen))) return;
      setShowRecoverable(true);
      if (!(await sleep(1400, gen))) return;
      setStep(3);
    },
    [sleep],
  );

  const playStep2 = useCallback(
    async (advance: boolean) => {
      const gen = ++genRef.current;
      setStep(2);
      setShowRecoverable(false);
      if (!(await sleep(1100, gen))) return;
      setShowRecoverable(true);
      if (!advance) return;
      if (!(await sleep(1400, gen))) return;
      setStep(3);
    },
    [sleep],
  );

  const runSimulate = useCallback(async () => {
    const gen = ++genRef.current;
    setBusy(true);
    setStep(4);
    try {
      await api("/api/simulate", { method: "POST", body: JSON.stringify({ compare: true }) });
      if (genRef.current !== gen) return;
      setStep(5);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Simulate failed", "err");
      if (genRef.current === gen) setStep(3);
    } finally {
      if (genRef.current === gen) setBusy(false);
    }
  }, []);

  const runAutopilot = useCallback(
    async (from: 6 | 7 | 8 | 9, only: boolean) => {
      const gen = ++genRef.current;
      setBusy(true);
      try {
        if (from <= 6) {
          setStep(6);
          setLoopLine(null);
          setPolicyNote(null);
          for (const line of LOOP) {
            setLoopLine(line);
            if (line === "Applying policies...") {
              setPolicyNote(DEMO_POLICY_NOTE);
              if (!(await sleep(1600, gen))) return;
            } else if (!(await sleep(720, gen))) return;
          }
          if (only) return;
        }
        if (from <= 7) {
          setStep(7);
          const shown: string[] = [];
          setTicks([]);
          for (const tick of ACTION_TICKS) {
            shown.push(tick.text);
            setTicks([...shown]);
            if (!(await sleep(620, gen))) return;
          }
          if (only) return;
        }
        if (from <= 8) {
          setStep(8);
          setRecovered(0);
          for (let i = 0; i < DEMO.rampPaise.length; i += 1) {
            if (!(await sleep(RAMP_GAPS[i] ?? 420, gen))) return;
            setRecovered(DEMO.rampPaise[i]!);
          }
          await api("/api/agent", { method: "POST", body: JSON.stringify({ mode: "FULL_AUTOPILOT" }) });
          await api("/api/demo", { method: "POST", body: JSON.stringify({ action: "complete" }) });
          if (genRef.current !== gen) return;
          if (only) return;
        }
        if (from <= 9) {
          setStep(9);
          if (!(await sleep(1600, gen))) return;
          setStep(10);
        }
      } catch (err) {
        toast(err instanceof Error ? err.message : "Autopilot failed", "err");
      } finally {
        if (genRef.current === gen) setBusy(false);
      }
    },
    [sleep],
  );

  const skipToSummary = useCallback(async () => {
    cancelRuns();
    setPaused(false);
    pausedRef.current = false;
    setScanCount(SCANS.length);
    setShowRecoverable(true);
    setTicks(ACTION_TICKS.map((row) => row.text));
    setLoopLine("Measuring...");
    setPolicyNote(DEMO_POLICY_NOTE);
    setRecovered(DEMO.recoveredFinalPaise);
    setStep(10);
    setBeatKey((n) => n + 1);
    await api("/api/agent", { method: "POST", body: JSON.stringify({ mode: "FULL_AUTOPILOT" }) });
    await api("/api/demo", { method: "POST", body: JSON.stringify({ action: "complete" }) });
    toast("Jumped to summary — simulated recovery, not Razorpay");
  }, [cancelRuns]);

  const replayStep = useCallback(() => {
    const current = stepRef.current;
    setBeatKey((n) => n + 1);
    if (current <= 0) return;
    if (current === 1) void playStep1(false);
    else if (current === 2) void playStep2(false);
    else if (current === 3 || current === 4) void runSimulate();
    else if (current === 5) setStep(5);
    else if (current === 6) void runAutopilot(6, true);
    else if (current === 7) void runAutopilot(7, true);
    else if (current === 8) void runAutopilot(8, true);
    else if (current === 9) {
      setStep(9);
      const gen = ++genRef.current;
      void (async () => {
        if (await sleep(1200, gen)) setStep(10);
      })();
    } else setStep(10);
  }, [playStep1, playStep2, runSimulate, runAutopilot, sleep]);

  useEffect(() => {
    const onCmd = (event: Event) => {
      const action = (event as CustomEvent<{ action?: string }>).detail?.action;
      if (action === "simulate") void runSimulate();
      if (action === "recover") void runAutopilot(6, false);
      if (action === "reset") void reset();
      if (action === "pause") {
        setPaused(true);
        pausedRef.current = true;
      }
      if (action === "resume") {
        setPaused(false);
        pausedRef.current = false;
      }
    };
    window.addEventListener("ra-demo", onCmd);
    return () => window.removeEventListener("ra-demo", onCmd);
  }, [runSimulate, runAutopilot, reset]);

  return (
    <div className="space-y-5 p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-display text-lg tracking-wide text-gold">DEMO MODE</p>
          <p className="mt-1 text-[11px] text-gold">{DEMO.disclaimer}</p>
        </div>
        <JudgeBar
          paused={paused}
          onPause={() => {
            setPaused(true);
            pausedRef.current = true;
          }}
          onResume={() => {
            setPaused(false);
            pausedRef.current = false;
          }}
          onReplay={replayStep}
          onSkip={() => void skipToSummary()}
          onReset={() => void reset()}
        />
      </div>

      {paused ? (
        <p className="rounded-md border border-accent/40 bg-accent/10 px-3 py-2 text-[11px] text-gold">
          Paused — story state is held. Resume, replay this beat, or skip to summary.
        </p>
      ) : null}

      <ol className="grid grid-cols-5 gap-1 md:grid-cols-10">
        {Array.from({ length: 10 }, (_, i) => (
          <li
            key={i}
            className={`rounded-md border px-1 py-1 text-center font-mono text-[10px] ${
              step === i + 1 ? "border-primary bg-primary/10" : "border-border text-muted-foreground"
            }`}
          >
            {i + 1}
          </li>
        ))}
      </ol>

      {step === 0 ? <StartScreen onStart={() => void playStep1(true)} /> : null}
      {step === 1 ? <Analyzing key={beatKey} scanCount={scanCount} /> : null}
      {step === 2 ? <Leakage key={beatKey} showRecoverable={showRecoverable} /> : null}
      {step >= 3 && step < 5 ? (
        <Opportunities onSimulate={() => void runSimulate()} busy={busy} showButton={step === 3 || step === 4} />
      ) : null}
      {step === 5 ? <Recommendation key={beatKey} onAutopilot={() => void runAutopilot(6, false)} busy={busy} /> : null}
      {step === 6 ? (
        <Card>
          <CardHeader>
            <CardTitle>ENABLE AUTOPILOT</CardTitle>
            <CardDescription>Policy-gated loop — simulated captures, not Razorpay settlement</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="font-display text-2xl">{loopLine ?? "Starting…"}</p>
            {policyNote ? (
              <p className="ra-fade rounded-md border border-accent/40 bg-accent/10 px-3 py-2 text-sm text-gold">
                {policyNote}
              </p>
            ) : null}
          </CardContent>
        </Card>
      ) : null}
      {step === 7 ? (
        <Card>
          <CardHeader>
            <CardTitle>Agent activity</CardTitle>
            <CardDescription>Live feed of policy-approved actions</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 font-mono text-sm">
            {ticks.map((row) => (
              <p key={row} className="ra-fade text-primary">
                {row}
              </p>
            ))}
          </CardContent>
        </Card>
      ) : null}
      {step >= 8 ? (
        <Card>
          <CardHeader>
            <CardTitle>{recovered >= DEMO.recoveredFinalPaise ? `${formatInrCompact(DEMO.recoveredFinalPaise)} RECOVERED` : "Recovered"}</CardTitle>
            <CardDescription>Deterministic ramp that tapers near the end — not live Razorpay money</CardDescription>
          </CardHeader>
          <CardContent>
            <p className="font-display text-5xl tabular text-primary">{formatInrCompact(recovered)} recovered</p>
            <div className="mt-3 flex flex-wrap gap-2 text-xs text-muted-foreground">
              {DEMO.rampPaise.map((paise) => (
                <span key={paise} className={recovered >= paise ? "text-primary" : ""}>
                  {formatInrCompact(paise)}
                </span>
              ))}
            </div>
          </CardContent>
        </Card>
      ) : null}
      {step >= 9 ? <Accuracy key={`acc-${beatKey}`} /> : null}
      {step >= 10 ? <TwinUpdated key={`twin-${beatKey}`} /> : null}
      {step >= 10 ? <Finale /> : null}
    </div>
  );
}

function JudgeBar({
  paused,
  onPause,
  onResume,
  onReplay,
  onSkip,
  onReset,
}: {
  paused: boolean;
  onPause: () => void;
  onResume: () => void;
  onReplay: () => void;
  onSkip: () => void;
  onReset: () => void;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {paused ? (
        <Button variant="default" size="sm" onClick={onResume}>
          Resume
        </Button>
      ) : (
        <Button variant="outline" size="sm" onClick={onPause}>
          Pause
        </Button>
      )}
      <Button variant="outline" size="sm" onClick={onReplay}>
        Replay Step
      </Button>
      <Button variant="outline" size="sm" onClick={onSkip}>
        Skip to Summary
      </Button>
      <Button variant="ghost" size="sm" onClick={onReset}>
        Reset Demo
      </Button>
    </div>
  );
}

function StartScreen({ onStart }: { onStart: () => void }) {
  return (
    <div className="ra-fade space-y-6">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Kpi label="Transactions" value={DEMO.transactions.toLocaleString("en-IN")} />
        <Kpi label="Revenue processed" value={formatInrCompact(DEMO.processedPaise)} />
        <Kpi label="Revenue at risk" value={formatInrCompact(DEMO.atRiskPaise)} />
        <Kpi label="Recoverable" value={formatInrCompact(DEMO.recoverablePaise)} />
        <Kpi label="Recovered" value="₹0" />
      </div>
      <Button size="lg" onClick={onStart}>
        Begin analysis
      </Button>
    </div>
  );
}

function Analyzing({ scanCount }: { scanCount: number }) {
  return (
    <Card className="overflow-hidden">
      <CardHeader>
        <CardTitle>Analyzing your revenue...</CardTitle>
        <CardDescription>Digital Revenue Twin reading {DEMO.transactions.toLocaleString("en-IN")} transactions</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="relative h-1.5 overflow-hidden rounded-full bg-secondary">
          <div className="ra-scan-bar absolute inset-y-0 w-1/3 bg-primary" />
        </div>
        <div className="grid gap-2 sm:grid-cols-4 text-sm">
          {SCANS.map((row, index) => (
            <div
              key={row.label}
              className={`rounded-md border px-3 py-2 transition-opacity ${
                index < scanCount ? "border-primary/40 bg-primary/5 opacity-100" : "border-border/80 opacity-30"
              }`}
            >
              <p className="text-muted-foreground">{row.label}</p>
              {index < scanCount ? (
                <p className="mt-1 font-display tabular text-destructive">{formatInrCompact(row.amount)}</p>
              ) : (
                <p className="mt-1 text-[11px] text-muted-foreground">Scanning…</p>
              )}
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

function Leakage({ showRecoverable }: { showRecoverable: boolean }) {
  const recoverShare = DEMO.recoverablePaise / DEMO.atRiskPaise;
  return (
    <Card className="ra-fade">
      <CardHeader>
        <CardTitle>Revenue leakage detected — {formatInrCompact(DEMO.atRiskPaise)} at risk.</CardTitle>
        <CardDescription>{DEMO.disclaimer}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="font-display text-4xl tabular text-destructive">{formatInrCompact(DEMO.atRiskPaise)} at risk</p>
        <div className="h-3 overflow-hidden rounded-full bg-destructive/20">
          <div className="h-full bg-gold" style={{ width: `${Math.round(recoverShare * 1000) / 10}%` }} />
        </div>
        {showRecoverable ? (
          <div className="ra-fade space-y-1">
            <p className="font-display text-3xl tabular text-gold">
              {formatInrCompact(DEMO.recoverablePaise)} is realistically recoverable.
            </p>
            <p className="text-sm text-muted-foreground">
              The AI is not alarmed by the full {formatInrCompact(DEMO.atRiskPaise)} — it already triaged what can actually come back.
            </p>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">Scoring which rupees are actually recoverable…</p>
        )}
      </CardContent>
    </Card>
  );
}

function Opportunities({ onSimulate, busy, showButton }: { onSimulate: () => void; busy: boolean; showButton: boolean }) {
  return (
    <Card className="ra-fade">
      <CardHeader>
        <CardTitle>AI Recovery Opportunities</CardTitle>
        <CardDescription>
          {DEMO.opportunities.toLocaleString("en-IN")} opportunities — decisions already made, not a raw count. Hover a
          category for why.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-2 sm:grid-cols-5">
          {WHY_ROWS.map(([label, n, why]) => (
            <div key={label} tabIndex={0} className="group relative rounded-lg border border-border px-3 py-2">
              <p className="text-[11px] uppercase tracking-wide text-muted-foreground">{label}</p>
              <p className="mt-1 font-display text-2xl tabular">{n}</p>
              <p className="mt-1 text-[11px] text-primary">Why?</p>
              <p className="pointer-events-none absolute left-0 top-full z-20 mt-1 hidden w-56 rounded-md border border-border bg-card p-2 text-[11px] leading-relaxed text-muted-foreground shadow-lg group-hover:block group-focus-within:block">
                {n} {label} — {why}
              </p>
            </div>
          ))}
        </div>
        {showButton ? (
          <Button size="lg" disabled={busy} onClick={onSimulate}>
            {busy ? "Simulating…" : "Simulate Recovery"}
          </Button>
        ) : null}
      </CardContent>
    </Card>
  );
}

function Recommendation({ onAutopilot, busy }: { onAutopilot: () => void; busy: boolean }) {
  return (
    <div className="ra-fade space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>Strategy comparison</CardTitle>
          <CardDescription>In-memory Digital Twin simulation — expected recovery vs cost/friction, no Razorpay calls</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-2 md:grid-cols-5">
          {DEMO_COMPARISON.map((row) => (
            <div
              key={row.strategy}
              className={`rounded-lg border p-3 ${row.recommended ? "border-primary bg-primary/10" : "border-border"}`}
            >
              <p className="text-xs">{row.label}</p>
              <p className="mt-1 font-display text-xl tabular">{formatInrCompact(row.expectedRecoveryPaise)}</p>
              <p className="text-[11px] text-muted-foreground">cost {formatInrCompact(row.estimatedCostPaise)}</p>
              <p className="text-[11px] text-muted-foreground">net {formatInrCompact(row.netRevenueImpactPaise)}</p>
              <p className="mt-2 text-[11px] leading-snug text-muted-foreground">{row.friction}</p>
              {row.recommended ? <Badge className="mt-2">Recommended</Badge> : null}
            </div>
          ))}
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>AI recommendation</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-lg leading-relaxed">
            Combined recovery strategy has the highest expected net revenue.
          </p>
          <p className="text-sm text-muted-foreground">{DEMO_RATIONALE}</p>
          <p>
            Projected recovery <span className="font-display text-2xl tabular">{formatInrCompact(DEMO.projectedPaise)}</span>
            <span className="ml-3 text-sm text-muted-foreground">Confidence {formatPercent(DEMO.confidence)}</span>
          </p>
          <Button size="lg" disabled={busy} onClick={onAutopilot}>
            Enable Autopilot
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}

function Accuracy() {
  return (
    <Card className="ra-fade">
      <CardHeader>
        <CardTitle>Measure — predicted vs actual</CardTitle>
        <CardDescription>
          Closing the loop on the Step 5 projection of {formatInrCompact(DEMO.projectedPaise)}
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4 sm:grid-cols-3">
        <Kpi label="Predicted (Step 5)" value={formatInrCompact(DEMO.projectedPaise)} />
        <Kpi label="Actual recovered" value={formatInrCompact(DEMO.recoveredFinalPaise)} />
        <Kpi label="Prediction accuracy" value={formatPercent(DEMO.predictionAccuracy)} />
      </CardContent>
    </Card>
  );
}

function TwinUpdated() {
  return (
    <Card className="ra-fade">
      <CardHeader>
        <CardTitle>Digital Revenue Twin Updated</CardTitle>
        <CardDescription>
          The AI has learned from {DEMO.opportunities.toLocaleString("en-IN")} recovery outcomes.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4 md:grid-cols-2 lg:grid-cols-4 text-sm">
        <div>
          <p className="text-[11px] uppercase text-muted-foreground">Recovery probabilities</p>
          {DEMO_LEARNED.probabilities.map((row) => (
            <p key={row.label} className="mt-1 flex justify-between gap-2">
              <span>{row.label}</span>
              <span className="tabular">
                <span className="text-muted-foreground">{formatPercent(row.before)}</span>
                {" → "}
                {formatPercent(row.probability)}
              </span>
            </p>
          ))}
        </div>
        <div>
          <p className="text-[11px] uppercase text-muted-foreground">Action success rates</p>
          {DEMO_LEARNED.byAction.map((row) => (
            <p key={row.action} className="mt-1 flex justify-between gap-2">
              <span>{row.action.replaceAll("_", " ")}</span>
              <span className="tabular">
                <span className="text-muted-foreground">{formatPercent(row.before)}</span>
                {" → "}
                {formatPercent(row.successRate)}
              </span>
            </p>
          ))}
        </div>
        <div>
          <p className="text-[11px] uppercase text-muted-foreground">Failure patterns</p>
          {DEMO_LEARNED.byFailure.map((row) => (
            <p key={row.failureReason} className="mt-1 flex justify-between gap-2">
              <span>{row.failureReason.replaceAll("_", " ")}</span>
              <span className="tabular">
                <span className="text-muted-foreground">{formatPercent(row.before)}</span>
                {" → "}
                {formatPercent(row.successRate)}
              </span>
            </p>
          ))}
        </div>
        <div>
          <p className="text-[11px] uppercase text-muted-foreground">Customer segments</p>
          {DEMO_LEARNED.segments.map((row) => (
            <p key={row.segment} className="mt-1 flex justify-between gap-2">
              <span>{row.segment.replaceAll("_", " ")}</span>
              <span className="tabular">{row.customers}</span>
            </p>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

function Finale() {
  return (
    <Card className="ra-fade border-primary/40">
      <CardHeader>
        <CardTitle className="font-display text-3xl">Revenue Autopilot</CardTitle>
        <CardDescription>{DEMO.disclaimer}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <Kpi label="Revenue at risk" value={formatInrCompact(DEMO.atRiskPaise)} />
          <Kpi label="Recoverable" value={formatInrCompact(DEMO.recoverablePaise)} />
          <Kpi label="Recovered" value={formatInrCompact(DEMO.recoveredFinalPaise)} />
          <Kpi label="Recovery rate" value={formatPercent(DEMO.recoveryRate)} />
          <Kpi label="AI actions" value={DEMO.opportunities.toLocaleString("en-IN")} />
        </div>
        <p className="font-display text-2xl">Revenue recovered without manual triage.</p>
        <p className="text-sm text-muted-foreground">{DEMO_BUSINESS_LINE}</p>
      </CardContent>
    </Card>
  );
}

function Kpi({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-border bg-card px-3 py-3">
      <p className="text-[11px] uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="mt-1 font-display text-xl tabular">{value}</p>
    </div>
  );
}
