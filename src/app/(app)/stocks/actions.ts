"use server";
import { revalidatePath } from "next/cache";
import { actionCtx } from "@/server/auth";
import { receive, recordLoss, adjustToCount } from "@/server/stock";
import { db } from "@/db";
import { ingredients } from "@/db/schema";
import { eq, and, inArray } from "drizzle-orm";
import { safe, str, optNum } from "@/server/safe";
import { BusinessError } from "@/server/context";
import { toBase, type AnyUnit, type BaseUnit } from "@/lib/units";
import type { ActionResult } from "@/components/ActionForm";

const refresh = () => { revalidatePath("/stocks"); revalidatePath("/"); revalidatePath("/production"); };

export async function receiveAction(_: ActionResult, f: FormData): Promise<ActionResult> {
  const r = await safe(async () => {
    const ctx = await actionCtx("stock.receive");
    const ingredientId = str(f, "ingredientId"); const quantity = optNum(f, "quantity");
    if (!ingredientId || !quantity) throw new BusinessError("Ingrédient et quantité obligatoires.");
    const res = await receive(ctx, { clientId: str(f, "clientId") || undefined, ingredientId, quantity, unit: str(f, "unit") as AnyUnit, priceHt: optNum(f, "priceHt"), vatRate: optNum(f, "vatRate"), supplierId: str(f, "supplierId") || null, locationId: str(f, "locationId") || null, lotNumber: str(f, "lotNumber") || null, expiryDate: str(f, "expiryDate") || null });
    return res.duplicate ? "Cette réception était déjà enregistrée (aucun doublon créé)." : "Réception enregistrée : le lot est en stock.";
  });
  refresh(); return r;
}

export async function lossAction(_: ActionResult, f: FormData): Promise<ActionResult> {
  const r = await safe(async () => {
    const ctx = await actionCtx("stock.loss");
    const quantity = optNum(f, "quantity");
    if (!quantity) throw new BusinessError("Quantité obligatoire.");
    await recordLoss(ctx, { ingredientId: str(f, "ingredientId"), quantity, unit: str(f, "unit") as AnyUnit, reason: str(f, "reason"), lotId: str(f, "lotId") || null });
    return "Perte enregistrée.";
  });
  refresh(); return r;
}

/** Inventaire rapide : chaque écart devient un mouvement d'ajustement tracé, le tout de façon atomique. */
export async function inventoryAction(counts: { ingredientId: string; counted: string; unit: AnyUnit }[]): Promise<{ ok?: string; error?: string }> {
  const r = await safe(async () => {
    const ctx = await actionCtx("stock.count");
    const filled = counts.filter((c) => c.counted.trim() !== "");
    if (!filled.length) throw new BusinessError("Aucune quantité saisie.");
    const ings = await db.select().from(ingredients).where(and(eq(ingredients.companyId, ctx.companyId), inArray(ingredients.id, filled.map((c) => c.ingredientId))));
    const byId = new Map(ings.map((i) => [i.id, i]));
    const reason = `Inventaire du ${new Date().toLocaleDateString("fr-BE")}`;
    let changed = 0;
    await db.transaction(async (tx) => {
      for (const c of filled) {
        const ing = byId.get(c.ingredientId); if (!ing) continue;
        const d = await adjustToCount(tx, ctx, ing.id, toBase(c.counted.replace(",", "."), c.unit, ing.baseUnit as BaseUnit), reason);
        if (!d.isZero()) changed++;
      }
    });
    return `Inventaire validé : ${filled.length} article(s) compté(s), ${changed} écart(s) corrigé(s).`;
  });
  refresh(); return r;
}
