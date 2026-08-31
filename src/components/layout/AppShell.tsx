"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import {
  Activity,
  Bot,
  LayoutDashboard,
  LineChart,
  Menu,
  Play,
  Settings,
  Users,
  Wallet,
  X,
  Zap,
} from "lucide-react";

import { cn } from "@/lib/utils";
import { api } from "@/lib/client/api";
import { Logo } from "./Logo";
import { Badge } from "@/components/ui/badge";
import { Toaster } from "@/components/ui/toaster";
import { CommandBar } from "@/components/demo/CommandBar";
import { ModeBanner } from "@/components/demo/ModeBanner";

const NAV = [
  { href: "/demo", label: "Demo" },
  { href: "/dashboard", label: "Overview" },
  { href: "/recovery", label: "Recovery Opportunities" },
  { href: "/transactions", label: "Transactions" },
  { href: "/customers", label: "Customers" },
  { href: "/analytics", label: "Analytics" },
  { href: "/ai-agent", label: "AI Agent" },
  { href: "/ai-activity", label: "AI Activity" },
  { href: "/settings", label: "Settings" },
] as const;

const ICONS = [Play, LayoutDashboard, Zap, Wallet, Users, LineChart, Bot, Activity, Settings];

function cookieDemo() {
  return typeof document !== "undefined" && document.cookie.split(";").some((part) => part.trim().startsWith("ra_demo=1"));
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const [demo, setDemo] = useState(false);
  const pathname = usePathname();

  useEffect(() => {
    const sync = () => setDemo(cookieDemo());
    sync();
    window.addEventListener("ra-mode", sync);
    return () => window.removeEventListener("ra-mode", sync);
  }, [pathname]);

  return (
    <div className="flex min-h-screen">
      <div className="hidden md:block">
        <Sidebar demo={demo} />
      </div>
      {open ? (
        <div className="fixed inset-0 z-40 md:hidden">
          <button className="absolute inset-0 bg-ink/70" onClick={() => setOpen(false)} aria-label="Close menu" />
          <div className="relative z-10 h-full w-64">
            <Sidebar demo={demo} onNavigate={() => setOpen(false)} />
          </div>
        </div>
      ) : null}
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-center gap-2 border-b border-border px-4 py-3 md:hidden">
          <button type="button" onClick={() => setOpen(true)} className="rounded-md border border-border p-1.5">
            {open ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
          <Logo />
        </div>
        <ModeBanner />
        <CommandBar demo={demo} />
        {children}
      </div>
      <Toaster />
    </div>
  );
}

function Sidebar({ onNavigate, demo }: { onNavigate?: () => void; demo: boolean }) {
  const pathname = usePathname();
  const [autopilot, setAutopilot] = useState<string>("APPROVAL");

  useEffect(() => {
    api<{ merchant?: { autopilotStatus?: string } }>("/api/agent")
      .then((row) => setAutopilot(row.merchant?.autopilotStatus ?? "APPROVAL"))
      .catch(() => undefined);
  }, [pathname, demo]);

  const activeLabel = autopilot === "FULL" || autopilot === "APPROVAL" || autopilot === "ANALYSIS";

  return (
    <aside className="flex h-full w-60 shrink-0 flex-col border-r border-border bg-ink/80">
      <div className="px-4 py-5">
        <Logo />
      </div>
      <nav className="flex flex-1 flex-col gap-0.5 px-2">
        {NAV.map((item, index) => {
          const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
          const Icon = ICONS[index]!;
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={onNavigate}
              className={cn(
                "flex items-center gap-2.5 rounded-md px-3 py-2 text-sm transition-colors",
                active
                  ? "bg-secondary text-foreground"
                  : "text-muted-foreground hover:bg-secondary/60 hover:text-foreground",
              )}
            >
              <Icon className="h-4 w-4" />
              {item.label}
            </Link>
          );
        })}
      </nav>
      <div className="space-y-2 border-t border-border p-4">
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span>Operating mode</span>
          <Badge variant={demo ? "gold" : "outline"}>{demo ? "DEMO" : "LIVE"}</Badge>
        </div>
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span>Autopilot status</span>
          <Badge variant={activeLabel ? "default" : "muted"}>
            <span
              className={cn(
                "mr-1.5 inline-block h-1.5 w-1.5 rounded-full",
                activeLabel ? "bg-primary" : "bg-muted-foreground",
              )}
            />
            {autopilot === "OFF" ? "Paused" : "Active"}
          </Badge>
        </div>
        <p className="text-[11px] capitalize text-muted-foreground">{autopilot.toLowerCase().replace("_", " ")} mode</p>
      </div>
    </aside>
  );
}
