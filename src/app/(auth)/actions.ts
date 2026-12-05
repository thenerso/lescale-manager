"use server";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import bcrypt from "bcryptjs";
import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { users, companies, establishments } from "@/db/schema";
import { SESSION_COOKIE, signSession } from "@/lib/session";
import { seed } from "@/db/seed";

const attempts = new Map<string, { n: number; until: number }>();

async function openSession(u: typeof users.$inferSelect) {
  const [est] = await db.select().from(establishments).where(eq(establishments.companyId, u.companyId)).limit(1);
  const token = await signSession({ uid: u.id, cid: u.companyId, eid: est.id, role: u.role, name: u.name });
  (await cookies()).set(SESSION_COOKIE, token, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production" && process.env.COOKIE_SECURE !== "false", path: "/", maxAge: 60 * 60 * 24 * 7 });
}

export async function login(_: unknown, form: FormData) {
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const password = String(form.get("password") ?? "");
  const ip = (await headers()).get("x-forwarded-for") ?? "local";
  const k = `${ip}:${email}`;
  const a = attempts.get(k);
  if (a && a.n >= 5 && a.until > Date.now()) return { error: "Trop de tentatives. Réessayez dans quelques minutes." };
  const [u] = await db.select().from(users).where(eq(users.email, email));
  if (!u || !u.active || !(await bcrypt.compare(password, u.passwordHash))) {
    attempts.set(k, { n: (a?.n ?? 0) + 1, until: Date.now() + 5 * 60_000 });
    return { error: "Email ou mot de passe incorrect." };
  }
  attempts.delete(k);
  await openSession(u);
  redirect(u.role === "staff" ? "/stocks" : "/");
}

export async function logout() {
  (await cookies()).delete(SESSION_COOKIE);
  redirect("/login");
}

/** Premier lancement uniquement : crée le compte gérant. Refusé dès qu'un utilisateur existe. */
export async function setupOwner(_: unknown, form: FormData) {
  const [{ n }] = (await db.execute(sql`select count(*)::int as n from users`)) as unknown as { n: number }[];
  if (n > 0) return { error: "L'application est déjà configurée." };
  const name = String(form.get("name") ?? "").trim();
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const password = String(form.get("password") ?? "");
  if (!name || !email.includes("@")) return { error: "Nom et email valides requis." };
  if (password.length < 10) return { error: "Mot de passe : 10 caractères minimum." };
  let [co] = await db.select().from(companies).limit(1);
  if (!co) { await seed(); [co] = await db.select().from(companies).limit(1); }
  const [u] = await db.insert(users).values({ companyId: co.id, email, name, passwordHash: await bcrypt.hash(password, 12), role: "owner" }).returning();
  await openSession(u);
  redirect("/");
}
