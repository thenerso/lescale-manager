import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

const globalForDb = globalThis as unknown as { pg?: ReturnType<typeof postgres> };

export function makeDb(url = process.env.DATABASE_URL) {
  if (!url) throw new Error("DATABASE_URL manquant : configurez la base de données (voir Docs/DEPLOYMENT.md).");
  const local = /localhost|127\.0\.0\.1/.test(url);
  // prepare:false = compatible avec le pooler Supabase (mode transaction) ; SSL obligatoire hors local.
  const client = postgres(url, { max: Number(process.env.DB_POOL_MAX ?? 5), prepare: false, ssl: local ? false : "require", onnotice: () => {} });
  return { client, db: drizzle(client, { schema }) };
}

const conn = globalForDb.pg ?? makeDb().client;
if (process.env.NODE_ENV !== "production") globalForDb.pg = conn;

export const db = drizzle(conn, { schema });
export type DB = typeof db;
export type Tx = Parameters<Parameters<DB["transaction"]>[0]>[0];
export type DbOrTx = DB | Tx;
export { schema };
