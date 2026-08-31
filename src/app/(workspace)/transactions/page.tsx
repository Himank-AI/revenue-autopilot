import { TopBar } from "@/components/layout/TopBar";
import { TransactionsClient } from "@/components/transactions/TransactionsClient";

export const metadata = { title: "Transactions" };

export default function TransactionsPage() {
  return (
    <>
      <TopBar title="Transactions" subtitle="Normalized through PaymentProvider. UI never talks to Razorpay." />
      <TransactionsClient />
    </>
  );
}
