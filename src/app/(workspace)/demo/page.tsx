import { TopBar } from "@/components/layout/TopBar";
import { DemoTheater } from "@/components/demo/DemoTheater";

export const metadata = { title: "Demo" };

export default function DemoPage() {
  return (
    <>
      <TopBar
        title="Hackathon demo"
        subtitle="Deterministic story you can pause. Simulated rupees — not a Razorpay settlement."
      />
      <DemoTheater />
    </>
  );
}
