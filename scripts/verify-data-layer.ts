import { PrismaClient } from "@prisma/client";

import { executeRetry } from "../src/lib/payment-provider/operations";

const prisma = new PrismaClient();

async function main() {
  const merchants = await prisma.merchant.count();
  const customers = await prisma.customer.count();
  const transactions = await prisma.transaction.count();
  const attempts = await prisma.paymentAttempt.count();
  const checkouts = await prisma.checkoutEvent.count();
  const subscriptions = await prisma.subscription.count();
  const opportunities = await prisma.recoveryOpportunity.count();
  const actions = await prisma.aIAction.count();
  const results = await prisma.recoveryResult.count();
  const events = await prisma.agentEvent.count();
  const rules = await prisma.recoveryRule.count();

  const byStatus = await prisma.transaction.groupBy({
    by: ["status"],
    _count: { _all: true },
  });
  const byFailure = await prisma.transaction.groupBy({
    by: ["failureReason"],
    _count: { _all: true },
    where: { failureReason: { not: null } },
  });
  const highValue = await prisma.customer.count({
    where: { lifetimeValuePaise: { gte: 10_000_00 } },
  });
  const subscribers = await prisma.subscription.count();

  console.log("=== Layer 2 query check ===");
  console.log({
    merchants,
    customers,
    transactions,
    attempts,
    checkouts,
    subscriptions,
    opportunities,
    actions,
    results,
    events,
    rules,
    highValueCustomers: highValue,
    subscriberRecords: subscribers,
    byStatus,
    byFailure,
  });

  if (merchants !== 1) throw new Error(`Expected 1 merchant, got ${merchants}`);
  if (customers !== 2000) throw new Error(`Expected 2000 customers, got ${customers}`);
  if (transactions !== 10_000) throw new Error(`Expected 10000 transactions, got ${transactions}`);
  if (attempts < 10_000) throw new Error("Expected at least one attempt per transaction");
  if (opportunities < 1) throw new Error("Expected recovery opportunities");
  if (rules !== 1) throw new Error("Expected one recovery rule");

  const sample = await prisma.transaction.findFirst({
    where: { status: "FAILED" },
    include: { attempts: true, customer: true, opportunity: true },
    orderBy: { recoveryScore: "desc" },
  });
  if (!sample) throw new Error("No FAILED transaction to retry");

  console.log("=== Layer 3 retry check ===");
  console.log("target", {
    id: sample.id,
    status: sample.status,
    failureReason: sample.failureReason,
    attempts: sample.attempts.length,
    score: sample.recoveryScore,
  });

  const beforeAttempts = sample.attempts.length;
  const retry = await executeRetry(prisma, sample.id);

  const after = await prisma.transaction.findUniqueOrThrow({
    where: { id: sample.id },
    include: { attempts: true },
  });
  const action = await prisma.aIAction.findUniqueOrThrow({ where: { id: retry.action.id } });
  const recoveryResult = await prisma.recoveryResult.findUniqueOrThrow({
    where: { actionId: retry.action.id },
  });
  const event = await prisma.agentEvent.findUniqueOrThrow({ where: { id: retry.event.id } });

  if (after.attempts.length !== beforeAttempts + 1) {
    throw new Error("Retry did not create a payment attempt");
  }
  if (after.status !== retry.transaction.status) {
    throw new Error("Transaction status did not match retry result");
  }
  if (!recoveryResult) throw new Error("Missing recovery result");
  if (!event) throw new Error("Missing agent event");

  console.log({
    success: retry.success,
    probability: retry.probability,
    newStatus: after.status,
    attempts: after.attempts.length,
    actionStatus: action.status,
    recoveredPaise: recoveryResult.recoveredAmountPaise,
    eventType: event.type,
  });

  console.log("Verification passed.");
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
