import { TopBar } from "@/components/layout/TopBar";
import { DashboardClient } from "@/components/dashboard/DashboardClient";

export const metadata = { title: "Overview" };

export default function DashboardPage() {
  return (
    <>
      <TopBar title="Overview" subtitle="How much is at risk, what can come back, and what the agent is doing." />
      <DashboardClient />
    </>
  );
}
