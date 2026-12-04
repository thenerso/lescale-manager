"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { ingredients, ingredientPrices } from "@/db/schema";
import { actionCtx } from "@/server/auth";
import { audit, BusinessError } from "@/server/context";
import { safe, str, optNum } from "@/server/safe";
import { unitCost, baseOf, type AnyUnit, type BaseUnit } from "@/lib/units";
import { D } from "@/lib/decimal";
import type { ActionResult } from "@/components/ActionForm";

function readFields(f: FormData) {
  const pctToRatio = (k: string, def: string) => { const v = optNum(f, k); return v === null ? def : D(v).div(100).toString(); };
  const yieldPct = optNum(f, "yieldPct");
  if (yieldPct !== null && (D(yieldPct).lte(0) || D(yieldPct).gt(100))) throw new BusinessError("Le rendement doit être compris entre 1 et 100 %.");
  const lossPct = optNum(f, "lossPct");
  if (lossPct !== null && (D(lossPct).lt(0) || D(lossPct).gte(100))) throw new BusinessError("La perte doit être comprise entre 0 et 99 %.");
  return {
    name: str(f, "name"), category: str(f, "category") || "Épicerie", isPackaging: f.get("isPackaging") === "on",
    yieldRatio: pctToRatio("yieldPct", "1"), lossRatio: pctToRatio("lossPct", "0"),
    allergens: str(f, "allergens").split(",").map((a) => a.trim()).filter(Boolean),
    halalCertified: f.get("halal") === "yes" ? true : f.get("halal") === "no" ? false : null,
    storageConditions: str(f, "storage") || null, shelfLifeDays: optNum(f, "shelfLife") ? Number(optNum(f, "shelfLife")) : null,
    minStock: optNum(f, "minStock") ?? "0", mainSupplierId: str(f, "supplierId") || null, notes: str(f, "notes") || null,
  };
}

export async function createIngredient(_: ActionResult, f: FormData): Promise<ActionResult> {
  let id = "";
  const r = await safe(async () => {
    const ctx = await actionCtx("ingredients.edit");
    const base = str(f, "baseUnit") as BaseUnit;
    const v = readFields(f);
    if (!v.name) throw new BusinessError("Le nom est obligatoire.");
    await db.transaction(async (tx) => {
      const [row] = await tx.insert(ingredients).values({ ...v, companyId: ctx.companyId, baseUnit: base, recipeUnit: base }).returning();
      id = row.id;
      const price = optNum(f, "priceHt");
      if (price) {
        const unit = str(f, "purchaseUnit") as AnyUnit; const q = optNum(f, "purchaseQty") ?? "1";
        await tx.insert(ingredientPrices).values({ ingredientId: row.id, supplierId: v.mainSupplierId, priceHt: price, vatRate: optNum(f, "vatRate") ?? "6", purchaseQty: q, purchaseUnit: unit, unitCostHt: unitCost(price, q, unit, base).toString(), createdBy: ctx.userId });
      }
      await audit(tx, ctx, "ingredient", row.id, "create", undefined, v);
    });
  });
  if (r.error) return r;
  revalidatePath("/ingredients");
  redirect(`/ingredients/${id}`);
}

export async function updateIngredient(id: string, _: ActionResult, f: FormData): Promise<ActionResult> {
  const r = await safe(async () => {
    const ctx = await actionCtx("ingredients.edit");
    const v = readFields(f);
    if (!v.name) throw new BusinessError("Le nom est obligatoire.");
    await db.transaction(async (tx) => {
      const [old] = await tx.select().from(ingredients).where(and(eq(ingredients.id, id), eq(ingredients.companyId, ctx.companyId)));
      if (!old) throw new BusinessError("Ingrédient introuvable.");
      await tx.update(ingredients).set({ ...v, updatedAt: new Date() }).where(eq(ingredients.id, id));
      await audit(tx, ctx, "ingredient", id, "update", old, v);
    });
    return "Fiche mise à jour. Les coûts des recettes sont recalculés.";
  });
  revalidatePath(`/ingredients/${id}`);
  return r;
}

/** Nouveau prix : ajouté à l'historique, jamais d'écrasement. Les ventes passées gardent leur coût figé. */
export async function addPrice(id: string, _: ActionResult, f: FormData): Promise<ActionResult> {
  const r = await safe(async () => {
    const ctx = await actionCtx("ingredients.edit");
    const [ing] = await db.select().from(ingredients).where(and(eq(ingredients.id, id), eq(ingredients.companyId, ctx.companyId)));
    if (!ing) throw new BusinessError("Ingrédient introuvable.");
    const price = optNum(f, "priceHt"); const q = optNum(f, "purchaseQty"); const unit = str(f, "purchaseUnit") as AnyUnit;
    if (!price || !q) throw new BusinessError("Prix et quantité achetée obligatoires.");
    if (baseOf(unit) !== ing.baseUnit) throw new BusinessError(`Unité incompatible : cet ingrédient se mesure en ${ing.baseUnit}.`);
    const uc = unitCost(price, q, unit, ing.baseUnit as BaseUnit);
    await db.transaction(async (tx) => {
      await tx.insert(ingredientPrices).values({ ingredientId: id, supplierId: str(f, "supplierId") || null, priceHt: price, vatRate: optNum(f, "vatRate") ?? "6", purchaseQty: q, purchaseUnit: unit, unitCostHt: uc.toString(), createdBy: ctx.userId });
      await audit(tx, ctx, "ingredient_price", id, "create", undefined, { price, q, unit });
    });
    return "Nouveau prix enregistré. Food cost actualisé.";
  });
  revalidatePath(`/ingredients/${id}`); revalidatePath("/food-cost"); revalidatePath("/recettes");
  return r;
}

export async function archiveIngredient(id: string) {
  const ctx = await actionCtx("ingredients.edit");
  await db.transaction(async (tx) => {
    await tx.update(ingredients).set({ archived: true }).where(and(eq(ingredients.id, id), eq(ingredients.companyId, ctx.companyId)));
    await audit(tx, ctx, "ingredient", id, "archive");
  });
  redirect("/ingredients");
}
