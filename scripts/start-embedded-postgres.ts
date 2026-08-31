import { existsSync } from "node:fs";
import { mkdirSync } from "node:fs";
import path from "node:path";
import EmbeddedPostgres from "embedded-postgres";

const dataDir = path.join(process.cwd(), ".pgdata");
mkdirSync(dataDir, { recursive: true });

const pg = new EmbeddedPostgres({
  databaseDir: dataDir,
  user: "postgres",
  password: "postgres",
  port: 5432,
  persistent: true,
  onLog: (message) => {
    const text = String(message).trim();
    if (text) process.stdout.write(`[postgres] ${text}\n`);
  },
});

async function main() {
  if (!existsSync(path.join(dataDir, "PG_VERSION"))) {
    await pg.initialise();
  }
  await pg.start();
  try {
    await pg.createDatabase("revenue_autopilot");
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (!/already exists/i.test(message)) {
      console.warn("createDatabase:", message);
    }
  }
  console.log("Embedded Postgres is listening on 5432 (db: revenue_autopilot).");
  await new Promise(() => {
    /* keep the cluster alive until the process is killed */
  });
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
