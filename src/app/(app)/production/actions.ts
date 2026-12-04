"use server";
import { revalidatePath } from "next/cache";
import { actionCtx } from "@/server/auth";
import { computePlan, savePlan, reservePlan, releasePlan, producePreparation } from "@/server/operations";
import { safe } from "@/server/safe";
import { BusinessError } from "@/server/context";

export type PlanView = {
  requirements: { ingredientId: string; name: string; baseUnit: string; isPreparation: boolean; isPackaging: boolean; category: string; netQty: string; grossQty: string; available: string; missing: string; cost: string | null; unknown: string[] }[];
  toProduce: { recipeId: string; name: string; quantity: string; batches: string | null; baseUnit: string }[];
  totalCost: string; costComplete: boolean; revenueTtc: string; revenueHt: string; margin: string; warnings: string[];
};

export async function computePlanAction(demand: { recipeId: string; quantity: number }[], planId?: string): Promise<{ plan?: PlanView; error?: string }> {
  try {
    const ctx = await actionCtx("production.view");
    const { plan } = await computePlan(ctx, demand, undefined, planId);
    return { plan: {
      requirements: plan.requirements.map((r) => ({ ingredientId: r.ingredientId, name: r.name, baseUnit: r.baseUnit, isPreparation: r.isPreparation, isPackaging: r.isPackaging, category: r.category, netQty: r.netQty.toString(), grossQty: r.grossQty.toString(), available: r.available.toString(), missing: r.missing.toString(), cost: r.cost?.toString() ?? null, unknown: r.unknownQtyIn })),
      toProduce: plan.toProduce.map((t) => ({ recipeId: t.recipeId, name: t.name, quantity: t.quantity.toString(), batches: t.batches?.toString() ?? null, baseUnit: t.baseUnit })),
      totalCost: plan.totalCost.toString(), costComplete: plan.costComplete, revenueTtc: plan.revenueTtc.toString(), revenueHt: plan.revenueHt.toString(), margin: plan.margin.toString(), warnings: plan.warnings,
    } };
  } catch (e) { return { error: e instanceof Error ? e.message : "Erreur de calcul." }; }
}

export async function savePlanAction(input: { id?: string; name: string; serviceDate?: string | null; lines: { recipeId: string; quantity: number }[]; reserve?: boolean }) {
  let id: string | undefined;
  const r = await safe(async () => {
    const ctx = await actionCtx("production.produce");
    if (!input.name.trim()) throw new BusinessError("Donnez un nom au service (ex. Marché de samedi).");
    id = await savePlan(ctx, input);
    if (input.reserve) { const res = await reservePlan(ctx, id); return `Plan enregistré et stock réservé (${res.reserved} article(s)).${res.shortages ? ` ${res.shortages} article(s) manquant(s) à acheter.` : ""}`; }
    return "Plan enregistré.";
  });
  revalidatePath("/production"); revalidatePath("/stocks");
  return { ...r, id };
}

export async function releasePlanAction(id: string) {
  const r = await safe(async () => { const ctx = await actionCtx("production.produce"); await releasePlan(ctx, id); return "Réservations libérées."; });
  revalidatePath("/production"); revalidatePath("/stocks"); return r;
}

export async function produceAction(input: { clientId: string; recipeId: string; batches: string; expiryDate?: string }) {
  const r = await safe(async () => {
    const ctx = await actionCtx("production.produce");
    const res = await producePreparation(ctx, { clientId: input.clientId, recipeId: input.recipeId, batches: input.batches.replace(",", "."), expiryDate: input.expiryDate || null });
    return res.duplicate ? "Production déjà enregistrée." : `Lot produit : ${res.outputQty?.toString()} unités en stock, coût réel ${res.totalCost?.toDecimalPlaces(2).toString()} € HT.`;
  });
  revalidatePath("/production"); revalidatePath("/stocks"); return r;
}
