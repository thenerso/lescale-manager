import "dotenv/config";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import { makeDb } from "./index";

export async function runMigrations(url?: string) {
  const { client, db } = makeDb(url);
  await migrate(db, { migrationsFolder: "./drizzle" });
  await client.end();
}

if (process.argv[1]?.endsWith("migrate.ts")) {
  runMigrations().then(() => { console.log("Migrations appliquées."); process.exit(0); })
    .catch((e) => { console.error(e); process.exit(1); });
}
