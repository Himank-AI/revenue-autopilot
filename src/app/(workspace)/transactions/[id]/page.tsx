import { TopBar } from "@/components/layout/TopBar";
import { TransactionDetailClient } from "@/components/transactions/TransactionDetailClient";

export const metadata = { title: "Transaction" };

export default function TransactionDetailPage() {
  return (
    <>
      <TopBar title="Transaction detail" subtitle="Score, probability, policy, and why the agent chose the action." />
      <TransactionDetailClient />
    </>
  );
}
