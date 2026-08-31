import { TopBar } from "@/components/layout/TopBar";
import { ActivityClient } from "@/components/ai/ActivityClient";

export const metadata = { title: "AI Activity" };

export default function AiActivityPage() {
  return (
    <>
      <TopBar title="AI activity" subtitle="Audit trail of every agent step on the live twin." />
      <ActivityClient />
    </>
  );
}
