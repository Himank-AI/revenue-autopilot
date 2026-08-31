import { TopBar } from "@/components/layout/TopBar";
import { SettingsClient } from "@/components/settings/SettingsClient";

export const metadata = { title: "Settings" };

export default function SettingsPage() {
  return (
    <>
      <TopBar title="Settings" subtitle="Merchant policy. The agent cannot bypass these bounds." />
      <SettingsClient />
    </>
  );
}
