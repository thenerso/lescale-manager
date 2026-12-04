"use server";
import { revalidatePath } from "next/cache";
import bcrypt from "bcryptjs";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { settings, users } from "@/db/schema";
import { actionCtx } from "@/server/auth";
import { audit, BusinessError } from "@/server/context";
import { safe, str, optNum } from "@/server/safe";
import type { ActionResult } from "@/components/ActionForm";

export async function saveSettings(_: ActionResult, f: FormData): Promise<ActionResult> {
  const r = await safe(async () => {
    const ctx = await actionCtx("settings.edit");
    const req = (k: string) => { const v = optNum(f, k); if (v === null) throw new BusinessError("Tous les champs numériques sont obligatoires."); return v; };
    const v = {
      monthlyRevenueTarget: req("monthlyRevenueTarget"), averageTicketTarget: req("averageTicketTarget"), dailyProductionTarget: Number(req("dailyProductionTarget")),
      startingCash: req("startingCash"), vatRegime: str(f, "vatRegime") as "assujetti" | "franchise", defaultSaleVatRate: req("defaultSaleVatRate"),
      foodCostAlertPct: req("foodCostAlertPct"), targetFoodCostPct: req("targetFoodCostPct"), paymentCommissionPct: req("paymentCommissionPct"),
      monthlyFixedCosts: req("monthlyFixedCosts"), expiryAlertDays: Number(req("expiryAlertDays")), updatedAt: new Date(),
    };
    await db.transaction(async (tx) => {
      const [old] = await tx.select().from(settings).where(eq(settings.establishmentId, ctx.establishmentId));
      await tx.update(settings).set(v).where(eq(settings.establishmentId, ctx.establishmentId));
      await audit(tx, ctx, "settings", old.id, "update", old, v);
    });
    return "Paramètres enregistrés. Tous les calculs utilisent les nouvelles valeurs.";
  });
  revalidatePath("/", "layout"); return r;
}

export async function createUser(_: ActionResult, f: FormData): Promise<ActionResult> {
  const r = await safe(async () => {
    const ctx = await actionCtx("users.manage");
    const email = str(f, "email").toLowerCase(); const password = str(f, "password"); const role = str(f, "role") as "manager" | "staff";
    if (!email.includes("@") || !str(f, "name")) throw new BusinessError("Nom et email valides requis.");
    if (password.length < 10) throw new BusinessError("Mot de passe : 10 caractères minimum.");
    if (!["manager", "staff"].includes(role)) throw new BusinessError("Rôle invalide.");
    await db.transaction(async (tx) => {
      const [u] = await tx.insert(users).values({ companyId: ctx.companyId, email, name: str(f, "name"), role, passwordHash: await bcrypt.hash(password, 12) }).returning();
      await audit(tx, ctx, "user", u.id, "create", undefined, { email, role });
    });
    return "Compte créé. Communiquez le mot de passe en main propre.";
  });
  revalidatePath("/parametres"); return r;
}

export async function toggleUser(id: string) {
  const ctx = await actionCtx("users.manage");
  if (id === ctx.userId) throw new Error("Vous ne pouvez pas désactiver votre propre compte.");
  await db.transaction(async (tx) => {
    const [u] = await tx.select().from(users).where(and(eq(users.id, id), eq(users.companyId, ctx.companyId)));
    if (!u) return;
    await tx.update(users).set({ active: !u.active }).where(eq(users.id, id));
    await audit(tx, ctx, "user", id, u.active ? "deactivate" : "activate");
  });
  revalidatePath("/parametres");
}
