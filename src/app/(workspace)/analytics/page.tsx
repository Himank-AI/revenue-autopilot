import { TopBar } from "@/components/layout/TopBar";
import { AnalyticsClient } from "@/components/analytics/AnalyticsClient";

export const metadata = { title: "Analytics" };

export default function AnalyticsPage() {
  return (
    <>
      <TopBar title="Analytics" subtitle="Simulate recovery strategies against live failed inventory." />
      <AnalyticsClient />
    </>
  );
}
