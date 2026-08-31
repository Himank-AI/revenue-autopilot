import { TopBar } from "@/components/layout/TopBar";
import { RecoveryClient } from "@/components/recovery/RecoveryClient";

export const metadata = { title: "Recovery Opportunities" };

export default function RecoveryPage() {
  return (
    <>
      <TopBar title="Recovery opportunities" subtitle="Ranked by expected recoverable rupees from the live twin." />
      <RecoveryClient />
    </>
  );
}
