import { TopBar } from "@/components/layout/TopBar";
import { AgentClient } from "@/components/ai/AgentClient";

export const metadata = { title: "AI Agent" };

export default function AiAgentPage() {
  return (
    <>
      <TopBar title="AI agent" subtitle="DETECT → PREDICT → SIMULATE → DECIDE → POLICY → ACT → MEASURE → LEARN" />
      <AgentClient />
    </>
  );
}
