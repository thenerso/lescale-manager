import { sql, eq, and, asc } from "drizzle-orm";
import type { DbOrTx } from "@/db";
import { ingredients, recipes, recipeLines, settings } from "@/db/schema";
import { buildCatalog, type CatIngredient, type CatRecipe, type CostParams, type Catalog } from "@/lib/engine";
import type { Ctx } from "./context";

/** Dernier prix connu par ingrédient. */
export async function loadIngredients(db: DbOrTx, companyId: string, includeArchived = false): Promise<(CatIngredient & Record<string, unknown>)[]> {
  const rows = await db.execute(sql`
    select i.*, p.unit_cost_ht as current_unit_cost, p.vat_rate as current_vat, p.price_ht as current_price_ht,
           p.purchase_qty as current_purchase_qty, p.purchase_unit as current_purchase_unit, p.effective_at as price_at,
           s.name as supplier_name
    from ingredients i
    left join lateral (select * from ingredient_prices ip where ip.ingredient_id = i.id order by effective_at desc, id desc limit 1) p on true
    left join suppliers s on s.id = i.main_supplier_id
    where i.company_id = ${companyId} ${includeArchived ? sql`` : sql`and i.archived = false`}
    order by i.category, i.name`);
  return (rows as unknown as Record<string, unknown>[]).map((r) => ({
    ...r,
    id: r.id as string, name: r.name as string, baseUnit: r.base_unit as CatIngredient["baseUnit"], category: r.category as string,
    isPackaging: r.is_packaging as boolean, isPreparation: r.is_preparation as boolean,
    yieldRatio: String(r.yield_ratio), lossRatio: String(r.loss_ratio),
    unitCostHt: r.current_unit_cost === null ? null : String(r.current_unit_cost),
    vatRate: r.current_vat === null ? null : String(r.current_vat),
  }));
}

export async function loadRecipes(db: DbOrTx, companyId: string): Promise<CatRecipe[]> {
  const rs = await db.select().from(recipes).where(eq(recipes.companyId, companyId)).orderBy(asc(recipes.name));
  const ls = await db.select({ l: recipeLines }).from(recipeLines).innerJoin(recipes, eq(recipes.id, recipeLines.recipeId)).where(eq(recipes.companyId, companyId)).orderBy(asc(recipeLines.position));
  const byRecipe = new Map<string, CatRecipe["lines"]>();
  for (const { l } of ls) {
    const arr = byRecipe.get(l.recipeId) ?? [];
    arr.push({ ingredientId: l.ingredientId, quantity: l.quantity, note: l.note });
    byRecipe.set(l.recipeId, arr);
  }
  return rs.map((r) => ({
    id: r.id, kind: r.kind, name: r.name, category: r.category, salePriceTtc: r.salePriceTtc, saleVatRate: r.saleVatRate,
    batchYieldQty: r.batchYieldQty, outputIngredientId: r.outputIngredientId, extraVariableCost: r.extraVariableCost,
    lines: byRecipe.get(r.id) ?? [],
  }));
}

export async function loadCatalog(db: DbOrTx, companyId: string): Promise<Catalog> {
  const [i, r] = await Promise.all([loadIngredients(db, companyId, true), loadRecipes(db, companyId)]);
  return buildCatalog(i, r);
}

export async function loadSettings(db: DbOrTx, ctx: Pick<Ctx, "establishmentId">) {
  const [s] = await db.select().from(settings).where(eq(settings.establishmentId, ctx.establishmentId));
  if (!s) throw new Error("Paramètres de l'établissement introuvables.");
  return s;
}

export function costParams(s: Awaited<ReturnType<typeof loadSettings>>): CostParams {
  return { vatRegime: s.vatRegime, paymentCommissionPct: s.paymentCommissionPct, targetFoodCostPct: s.targetFoodCostPct, defaultSaleVatRate: s.defaultSaleVatRate, monthlyFixedCosts: s.monthlyFixedCosts };
}

export { and };
