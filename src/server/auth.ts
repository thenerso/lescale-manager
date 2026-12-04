import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { SESSION_COOKIE, verifySession } from "@/lib/session";
import { can, type Permission } from "@/lib/permissions";
import type { Ctx } from "./context";

export async function getSession() {
  const store = await cookies();
  const s = await verifySession(store.get(SESSION_COOKIE)?.value);
  if (!s) return null;
  // Un compte désactivé perd l'accès immédiatement.
  const [u] = await db.select({ active: users.active, role: users.role }).from(users).where(and(eq(users.id, s.uid), eq(users.active, true)));
  if (!u) return null;
  return { ...s, role: u.role };
}

/** À appeler en tête de chaque page/action protégée. */
export async function requireCtx(permission?: Permission): Promise<Ctx & { name: string }> {
  const s = await getSession();
  if (!s) redirect("/login");
  if (permission && !can(s.role, permission)) redirect("/acces-refuse");
  return { companyId: s.cid, establishmentId: s.eid, userId: s.uid, role: s.role, name: s.name };
}

/** Variante pour les actions serveur : lève une erreur au lieu de rediriger. */
export async function actionCtx(permission?: Permission): Promise<Ctx> {
  const s = await getSession();
  if (!s) throw new Error("Session expirée : reconnectez-vous.");
  if (permission && !can(s.role, permission)) throw new Error("Vous n'avez pas l'autorisation d'effectuer cette action.");
  return { companyId: s.cid, establishmentId: s.eid, userId: s.uid, role: s.role };
}
