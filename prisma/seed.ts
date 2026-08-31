import { PrismaClient, type Prisma } from "@prisma/client";

import { generateWorld } from "./seed/generate";

const prisma = new PrismaClient();
const BATCH = 500;

async function main() {
  const world = generateWorld();

  console.log("Seeding Revenue Autopilot world…");
  console.log(`  customers:            ${world.customers.length}`);
  console.log(`  transactions:         ${world.transactions.length}`);
  console.log(`  payment attempts:     ${world.attempts.length}`);
  console.log(`  checkout events:      ${world.checkoutEvents.length}`);
  console.log(`  subscriptions:        ${world.subscriptions.length}`);
  console.log(`  recovery opportunities:${world.opportunities.length}`);
  console.log(`  AI actions:           ${world.actions.length}`);
  console.log(`  recovery results:     ${world.results.length}`);
  console.log(`  agent events:         ${world.events.length}`);

  await prisma.agentEvent.deleteMany();
  await prisma.recoveryResult.deleteMany();
  await prisma.aIAction.deleteMany();
  await prisma.agentDecision.deleteMany();
  await prisma.simulationRun.deleteMany();
  await prisma.recoveryOpportunity.deleteMany();
  await prisma.paymentAttempt.deleteMany();
  await prisma.checkoutEvent.deleteMany();
  await prisma.subscription.deleteMany();
  await prisma.transaction.deleteMany();
  await prisma.recoveryRule.deleteMany();
  await prisma.customer.deleteMany();
  await prisma.merchant.deleteMany();

  await prisma.merchant.create({ data: world.merchant });
  await prisma.recoveryRule.create({ data: world.rule });

  await insertBatches("customers", world.customers.map(stripCluster), (data) =>
    prisma.customer.createMany({ data }),
  );
  await insertBatches("subscriptions", world.subscriptions, (data) =>
    prisma.subscription.createMany({ data }),
  );
  await insertBatches("transactions", world.transactions, (data) =>
    prisma.transaction.createMany({ data }),
  );
  await insertBatches("payment attempts", world.attempts, (data) =>
    prisma.paymentAttempt.createMany({ data }),
  );
  await insertBatches("checkout events", world.checkoutEvents, (data) =>
    prisma.checkoutEvent.createMany({ data }),
  );
  await insertBatches("opportunities", world.opportunities, (data) =>
    prisma.recoveryOpportunity.createMany({ data }),
  );
  await insertBatches("AI actions", world.actions, (data) => prisma.aIAction.createMany({ data }));
  await insertBatches("recovery results", world.results, (data) =>
    prisma.recoveryResult.createMany({ data }),
  );
  await insertBatches(
    "agent events",
    world.events.map((e) => ({ ...e, metadata: e.metadata as Prisma.InputJsonValue })),
    (data) => prisma.agentEvent.createMany({ data }),
  );

  const failed = await prisma.transaction.count({ where: { status: "FAILED" } });
  const abandoned = await prisma.transaction.count({ where: { status: "ABANDONED" } });
  const openOps = await prisma.recoveryOpportunity.count({ where: { status: "OPEN" } });

  console.log("Seed complete.");
  console.log(`  failed transactions: ${failed}`);
  console.log(`  abandoned:           ${abandoned}`);
  console.log(`  open opportunities:  ${openOps}`);
}

function stripCluster<T extends { cluster?: unknown }>(row: T): Omit<T, "cluster"> {
  const { cluster: _cluster, ...rest } = row;
  return rest;
}

async function insertBatches<T>(
  label: string,
  rows: T[],
  insert: (chunk: T[]) => Promise<unknown>,
) {
  for (let i = 0; i < rows.length; i += BATCH) {
    const chunk = rows.slice(i, i + BATCH);
    await insert(chunk);
    process.stdout.write(`  ${label}: ${Math.min(i + BATCH, rows.length)}/${rows.length}\r`);
  }
  console.log(`  ${label}: ${rows.length}/${rows.length}`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
