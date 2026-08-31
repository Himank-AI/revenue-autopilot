import { TopBar } from "@/components/layout/TopBar";
import { CustomersClient } from "@/components/customers/CustomersClient";

export const metadata = { title: "Customers" };

export default function CustomersPage() {
  return (
    <>
      <TopBar title="Customers" subtitle="Lifetime value, failure history, and risk from the Digital Revenue Twin." />
      <CustomersClient />
    </>
  );
}
