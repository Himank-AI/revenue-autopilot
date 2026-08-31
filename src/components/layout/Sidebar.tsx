"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  Bot,
  LayoutDashboard,
  LineChart,
  Play,
  Settings,
  Users,
  Wallet,
  Zap,
} from "lucide-react";

import { cn } from "@/lib/utils";
import { Logo } from "./Logo";
import { Badge } from "@/components/ui/badge";

const NAV = [
  { href: "/demo", label: "Demo", icon: Play },
  { href: "/dashboard", label: "Command", icon: LayoutDashboard },
  { href: "/recovery", label: "Recovery", icon: Zap },
  { href: "/transactions", label: "Payments", icon: Wallet },
  { href: "/customers", label: "Customers", icon: Users },
  { href: "/analytics", label: "Measure", icon: LineChart },
  { href: "/ai-agent", label: "AI Employee", icon: Bot },
  { href: "/ai-activity", label: "Activity", icon: Activity },
  { href: "/settings", label: "Policy", icon: Settings },
] as const;

export function Sidebar() {
  const pathname = usePathname();

  return (
    <aside className="flex h-full w-60 shrink-0 flex-col border-r border-border bg-ink/80">
      <div className="px-4 py-5">
        <Logo />
      </div>
      <nav className="flex flex-1 flex-col gap-0.5 px-2">
        {NAV.map((item) => {
          const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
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
          <span>Mode</span>
          <Badge variant="gold">See banner</Badge>
        </div>
        <p className="text-[11px] leading-relaxed text-muted-foreground">
          Demo mode uses a controlled dataset. Live mode uses the Digital Revenue Twin.
        </p>
      </div>
    </aside>
  );
}
