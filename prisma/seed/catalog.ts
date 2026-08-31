import type { FailureReason, PaymentMethod } from "@/lib/types";

export const MERCHANT_ID = "merch_meadowbox";

export const FIRST_NAMES = [
  "Aisha", "Arjun", "Diya", "Kabir", "Meera", "Rohan", "Ananya", "Vikram",
  "Isha", "Aditya", "Sneha", "Karthik", "Priya", "Rahul", "Nisha", "Aman",
  "Kavya", "Nikhil", "Pooja", "Siddharth", "Riya", "Harsh", "Tanvi", "Dev",
  "Anjali", "Varun", "Shreya", "Karan", "Neha", "Yash", "Fatima", "Imran",
  "Lakshmi", "Suresh", "Ayesha", "Farhan", "Gayatri", "Manoj", "Zara", "Vivek",
] as const;

export const LAST_NAMES = [
  "Sharma", "Patel", "Reddy", "Iyer", "Khan", "Nair", "Gupta", "Mehta",
  "Joshi", "Rao", "Singh", "Das", "Banerjee", "Pillai", "Kulkarni", "Desai",
  "Menon", "Kapoor", "Malhotra", "Agarwal", "Bose", "Naidu", "Shetty", "Verma",
  "Choudhary", "Bhat", "Saxena", "Iqbal", "Fernandes", "Trivedi",
] as const;

export const CATALOG_PAISE = [
  19_900, 29_900, 49_900, 79_900, 99_900, 1_49_900, 1_99_900, 2_49_900, 3_99_900,
] as const;

export const HIGH_VALUE_PAISE = [
  8_99_900, 12_99_900, 18_99_900, 24_99_900, 34_99_900, 49_99_900,
] as const;

export const SUBSCRIPTION_PAISE = [19_900, 29_900, 49_900, 79_900, 99_900] as const;

export const EMAIL_DOMAINS = ["gmail.com", "yahoo.co.in", "outlook.com", "icloud.com"] as const;

export type CustomerCluster =
  | "reliable"
  | "repeat_fail"
  | "high_value"
  | "subscriber"
  | "upi_native"
  | "card_user"
  | "bank_blip"
  | "abandoner";

export const CLUSTER_PLAN: { cluster: CustomerCluster; count: number }[] = [
  { cluster: "reliable", count: 700 },
  { cluster: "repeat_fail", count: 250 },
  { cluster: "high_value", count: 80 },
  { cluster: "subscriber", count: 350 },
  { cluster: "upi_native", count: 220 },
  { cluster: "card_user", count: 150 },
  { cluster: "bank_blip", count: 80 },
  { cluster: "abandoner", count: 170 },
];

export function methodForCluster(cluster: CustomerCluster, fallback: PaymentMethod): PaymentMethod {
  if (cluster === "upi_native") return "UPI";
  if (cluster === "card_user") return "CARD";
  return fallback;
}

export function typicalFailure(cluster: CustomerCluster, method: PaymentMethod): FailureReason {
  switch (cluster) {
    case "repeat_fail":
      return method === "UPI" ? "UPI_FAILURE" : "INSUFFICIENT_FUNDS";
    case "bank_blip":
      return "BANK_DECLINE";
    case "abandoner":
      return "CHECKOUT_ABANDONED";
    case "subscriber":
      return "SUBSCRIPTION_FAILURE";
    case "card_user":
      return method === "CARD" ? "CARD_EXPIRED" : "AUTHENTICATION_FAILURE";
    case "upi_native":
      return "UPI_FAILURE";
    case "high_value":
      return "BANK_DECLINE";
    default:
      return method === "UPI" ? "NETWORK_FAILURE" : "GATEWAY_TIMEOUT";
  }
}
