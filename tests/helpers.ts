import { sql, eq } from "drizzle-orm";
import { db } from "@/db";
import * as t from "@/db/schema";
import { runMigrations } from "@/db/migrate";
import { seed } from "@/db/seed";
import type { Ctx } from "@/server/context";

export async function resetDb(): Promise<Ctx> {
  await db.execute(sql`drop schema if exists public cascade; drop schema if exists drizzle cascade; create schema public;`);
  await runMigrations(process.env.DATABASE_URL);
  await seed(process.env.DATABASE_URL);
  const [co] = await db.select().from(t.companies);
  const [est] = await db.select().from(t.establishments);
  const [u] = await db.insert(t.users).values({ companyId: co.id, email: "test@lescale.be", name: "Test", passwordHash: "x", role: "owner" }).returning();
  return { companyId: co.id, establishmentId: est.id, userId: u.id, role: "owner" };
}

export async function ingId(name: string) {
  const [r] = await db.select().from(t.ingredients).where(eq(t.ingredients.name, name));
  if (!r) throw new Error("ingrédient " + name);
  return r.id;
}
export async function recipeId(name: string) {
  const [r] = await db.select().from(t.recipes).where(eq(t.recipes.name, name));
  if (!r) throw new Error("recette " + name);
  return r.id;
}
