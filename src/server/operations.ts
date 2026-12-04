/**
 * Opérations métier transactionnelles : production de préparations, ventes, annulations,
 * planification avec réservation, sauvegarde de recettes versionnées.
 */
import { eq, and, sql, asc } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { db as defaultDb } from "@/db";
import { productions, recipes, recipeLines, recipeVersions, lots, stockMovements, sales, saleLines, productionPlans, productionPlanLines, ingredients } from "@/db/schema";
import { D, Decimal, s } from "@/lib/decimal";
import { costRecipe, productEconomics, planProduction } from "@/lib/engine";
import { loadCatalog, loadSettings, costParams } from "./catalog";
import { consumeFefo, defaultLocation, reserve, releaseReservations, stockSummary, StockShortageError } from "./stock";
import { audit, BusinessError, type Ctx } from "./context";

type DB = typeof defaultDb;

/* ---------------- Production d'une préparation ---------------- */
export async function producePreparation(ctx: Ctx, input: { clientId?: string; recipeId: string; batches: Decimal.Value; expiryDate?: string | null; lotNumber?: string | null }, db: DB = defaultDb) {
  const clientId = input.clientId ?? randomUUID();
  return db.transaction(async (tx) => {
    const [dup] = await tx.select().from(productions).where(eq(productions.clientId, clientId));
    if (dup) return { productionId: dup.id, duplicate: true };
    const [recipe] = await tx.select().from(recipes).where(and(eq(recipes.id, input.recipeId), eq(recipes.companyId, ctx.companyId)));
    if (!recipe || recipe.kind !== "preparation" || !recipe.outputIngredientId) throw new BusinessError("Cette recette n'est pas une préparation stockable.");
    if (!recipe.batchYieldQty || D(recipe.batchYieldQty).lte(0)) throw new BusinessError(`Rendement du lot de « ${recipe.name} » non renseigné : mesurez-le avant de produire.`);
    const batches = D(input.batches);
    if (batches.lte(0)) throw new BusinessError("Le nombre de lots doit être positif.");
    const lines = await tx.select().from(recipeLines).where(eq(recipeLines.recipeId, recipe.id));
    if (lines.some((l) => l.quantity === null)) throw new BusinessError("Des quantités de la recette sont à compléter.");
    const ings = new Map((await tx.select().from(ingredients).where(eq(ingredients.companyId, ctx.companyId))).map((i) => [i.id, i]));
    const items = lines.filter((l) => l.ingredientId).map((l) => {
      const ing = ings.get(l.ingredientId!)!;
      const net = D(l.quantity!).mul(batches);
      const gross = ing.isPreparation ? net : net.div(ing.yieldRatio).div(D(1).minus(ing.lossRatio));
      return { ingredientId: ing.id, quantity: gross };
    });
    const [prod] = await tx.insert(productions).values({ clientId, establishmentId: ctx.establishmentId, recipeId: recipe.id, batches: s(batches), outputQty: "0", totalCostHt: "0", userId: ctx.userId }).returning();
    const { totalCost } = await consumeFefo(tx, ctx, items, { type: "production_out", refType: "production", refId: prod.id, reason: `Production ${recipe.name}` });
    const outQty = batches.mul(recipe.batchYieldQty);
    const uc = totalCost.div(outQty);
    const locationId = await defaultLocation(tx, ctx.establishmentId);
    const [lot] = await tx.insert(lots).values({ ingredientId: recipe.outputIngredientId, locationId, lotNumber: input.lotNumber || `PROD-${new Date().toISOString().slice(0, 10)}`, expiryDate: input.expiryDate || null, unitCostHt: s(uc), productionId: prod.id }).returning();
    await tx.insert(stockMovements).values({ clientId: randomUUID(), establishmentId: ctx.establishmentId, lotId: lot.id, ingredientId: recipe.outputIngredientId, type: "production_in", quantity: s(outQty), unitCostHt: s(uc), refType: "production", refId: prod.id, reason: `Production ${recipe.name}`, userId: ctx.userId });
    await tx.update(productions).set({ outputQty: s(outQty), totalCostHt: s(totalCost) }).where(eq(productions.id, prod.id));
    await audit(tx, ctx, "production", prod.id, "produce", undefined, { recipe: recipe.name, batches: batches.toString(), outQty: outQty.toString(), cost: totalCost.toString() });
    return { productionId: prod.id, duplicate: false, outputQty: outQty, totalCost };
  });
}

/* ---------------- Ventes ---------------- */
export type SaleInput = { clientId: string; lines: { recipeId: string; quantity: number; unitPriceTtc?: string }[]; paymentMethod: "carte" | "especes" | "autre"; locationLabel?: string; soldAt?: Date };

/**
 * Enregistre une vente validée (paiement confirmé hors application — aucune simulation de paiement).
 * - Idempotente via `clientId` : une vente rejouée depuis le mode hors ligne n'est jamais dupliquée.
 * - Coût de revient figé à la date de vente.
 * - Déduit UNIQUEMENT les composants directs du produit (ingrédients d'assemblage et préparations
 *   déjà produites). Les matières des préparations ont été déduites à la production → pas de double déduction.
 * - Si le stock enregistré est insuffisant, la vente n'est pas bloquée : le manquant est tracé comme écart à régulariser.
 */
export async function recordSale(ctx: Ctx, input: SaleInput, db: DB = defaultDb) {
  if (!input.lines.length) throw new BusinessError("La commande est vide.");
  return db.transaction(async (tx) => {
    const [dup] = await tx.select().from(sales).where(eq(sales.clientId, input.clientId));
    if (dup) return { saleId: dup.id, duplicate: true, discrepancies: [] };
    const cat = await loadCatalog(tx, ctx.companyId);
    const params = costParams(await loadSettings(tx, ctx));
    let totalTtc = D(0), totalHt = D(0), costSnap = D(0);
    const consumption: { ingredientId: string; quantity: Decimal }[] = [];
    const lineRows: (typeof saleLines.$inferInsert)[] = [];
    for (const l of input.lines) {
      const r = cat.recipes.get(l.recipeId);
      if (!r || r.kind !== "product") throw new BusinessError("Produit inconnu.");
      const price = l.unitPriceTtc ?? r.salePriceTtc;
      if (price === null || price === undefined) throw new BusinessError(`Prix de vente de « ${r.name} » non défini.`);
      const cost = costRecipe(cat, r.id, params);
      const eco = productEconomics(cost, r, params, { priceTtc: price });
      totalTtc = totalTtc.plus(D(price).mul(l.quantity));
      totalHt = totalHt.plus(eco.priceHt!.mul(l.quantity));
      const unitCost = cost.totalCost.plus(eco.commission).plus(eco.variableCost);
      costSnap = costSnap.plus(unitCost.mul(l.quantity));
      lineRows.push({ saleId: "", recipeId: r.id, quantity: l.quantity, unitPriceTtc: s(price), vatRate: s(eco.vatRate), unitCostHt: s(unitCost) });
      for (const cl of r.lines) {
        if (!cl.ingredientId || cl.quantity === null) continue;
        const ing = cat.ingredients.get(cl.ingredientId)!;
        const net = D(cl.quantity).mul(l.quantity);
        consumption.push({ ingredientId: ing.id, quantity: ing.isPreparation ? net : net.div(ing.yieldRatio).div(D(1).minus(ing.lossRatio)) });
      }
    }
    const [{ next }] = (await tx.execute(sql`select coalesce(max(order_number),0)+1 as next from sales where establishment_id = ${ctx.establishmentId} and sold_at::date = now()::date`)) as unknown as { next: number }[];
    const [sale] = await tx.insert(sales).values({ clientId: input.clientId, establishmentId: ctx.establishmentId, orderNumber: Number(next), totalTtc: s(totalTtc), totalHt: s(totalHt), costSnapshotHt: s(costSnap), paymentMethod: input.paymentMethod, locationLabel: input.locationLabel ?? null, userId: ctx.userId, soldAt: input.soldAt ?? new Date() }).returning();
    await tx.insert(saleLines).values(lineRows.map((r) => ({ ...r, saleId: sale.id })));
    const { missing } = await consumeFefo(tx, ctx, consumption, { type: "sale", refType: "sale", refId: sale.id, reason: `Vente n°${sale.orderNumber}`, partial: true });
    if (missing.length) await audit(tx, ctx, "stock_discrepancy", sale.id, "sale_shortage", undefined, missing.map((m) => ({ ingredientId: m.ingredientId, quantity: m.quantity.toString() })));
    await audit(tx, ctx, "sale", sale.id, "create", undefined, { total: totalTtc.toString(), lines: input.lines });
    return { saleId: sale.id, duplicate: false, discrepancies: missing };
  });
}

/** Annulation tracée : la vente reste en base (statut annulé) et les sorties de stock sont contre-passées. */
export async function cancelSale(ctx: Ctx, saleId: string, reason: string, db: DB = defaultDb) {
  if (!reason?.trim()) throw new BusinessError("Le motif d'annulation est obligatoire.");
  return db.transaction(async (tx) => {
    const [sale] = await tx.select().from(sales).where(and(eq(sales.id, saleId), eq(sales.establishmentId, ctx.establishmentId))).for("update");
    if (!sale) throw new BusinessError("Vente introuvable.");
    if (sale.status === "cancelled") return { already: true };
    const mvts = await tx.select().from(stockMovements).where(and(eq(stockMovements.refType, "sale"), eq(stockMovements.refId, saleId), eq(stockMovements.type, "sale")));
    for (const m of mvts) {
      await tx.insert(stockMovements).values({ clientId: `cancel:${m.id}`, establishmentId: m.establishmentId, lotId: m.lotId, ingredientId: m.ingredientId, type: "sale_cancel", quantity: D(m.quantity).neg().toString(), unitCostHt: m.unitCostHt, refType: "sale", refId: saleId, reason, userId: ctx.userId });
    }
    await tx.update(sales).set({ status: "cancelled", cancelReason: reason }).where(eq(sales.id, saleId));
    await audit(tx, ctx, "sale", saleId, "cancel", { status: sale.status }, { status: "cancelled", reason });
    return { already: false, reversed: mvts.length };
  });
}

/* ---------------- Planification ---------------- */
export async function computePlan(ctx: Ctx, demand: { recipeId: string; quantity: number }[], db: DB = defaultDb, excludeReservationOf?: string) {
  const cat = await loadCatalog(db, ctx.companyId);
  const params = costParams(await loadSettings(db, ctx));
  const stock = await stockSummary(db, ctx.establishmentId);
  let own = new Map<string, Decimal>();
  if (excludeReservationOf) {
    const rows = (await db.execute(sql`select ingredient_id, sum(quantity) q from stock_reservations where ref_type='plan' and ref_id=${excludeReservationOf} and status='active' group by ingredient_id`)) as unknown as { ingredient_id: string; q: string }[];
    own = new Map(rows.map((r) => [r.ingredient_id, D(r.q)]));
  }
  const available = new Map([...stock].map(([k, v]) => [k, v.usable.plus(own.get(k) ?? 0)]));
  return { plan: planProduction(cat, demand, available, params), catalog: cat };
}

export async function savePlan(ctx: Ctx, input: { id?: string; name: string; serviceDate?: string | null; lines: { recipeId: string; quantity: number }[] }, db: DB = defaultDb) {
  return db.transaction(async (tx) => {
    let id = input.id;
    if (id) {
      await tx.update(productionPlans).set({ name: input.name, serviceDate: input.serviceDate || null }).where(and(eq(productionPlans.id, id), eq(productionPlans.establishmentId, ctx.establishmentId)));
      await tx.delete(productionPlanLines).where(eq(productionPlanLines.planId, id));
    } else {
      const [p] = await tx.insert(productionPlans).values({ establishmentId: ctx.establishmentId, name: input.name, serviceDate: input.serviceDate || null }).returning();
      id = p.id;
    }
    const rows = input.lines.filter((l) => l.quantity > 0).map((l) => ({ planId: id!, recipeId: l.recipeId, quantity: Math.round(l.quantity) }));
    if (rows.length) await tx.insert(productionPlanLines).values(rows);
    await audit(tx, ctx, "plan", id!, input.id ? "update" : "create", undefined, input);
    return id!;
  });
}

/** Réserve le stock disponible nécessaire à un service planifié (n'empêche pas d'autres réservations de voir le reste). */
export async function reservePlan(ctx: Ctx, planId: string, db: DB = defaultDb) {
  const lines = await db.select().from(productionPlanLines).where(eq(productionPlanLines.planId, planId));
  const [p] = await db.select().from(productionPlans).where(eq(productionPlans.id, planId));
  const { plan } = await computePlan(ctx, lines, db, planId);
  return db.transaction(async (tx) => {
    const items = plan.requirements.map((r) => ({ ingredientId: r.ingredientId, quantity: Decimal.min(r.grossQty, r.available) }));
    await reserve(tx, ctx, "plan", planId, items, p.name, p.serviceDate);
    await tx.update(productionPlans).set({ status: "reserved" }).where(eq(productionPlans.id, planId));
    return { reserved: items.filter((i) => i.quantity.gt(0)).length, shortages: plan.shopping.length };
  });
}

export async function releasePlan(ctx: Ctx, planId: string, db: DB = defaultDb) {
  return db.transaction(async (tx) => {
    await releaseReservations(tx, ctx, "plan", planId);
    await tx.update(productionPlans).set({ status: "draft" }).where(eq(productionPlans.id, planId));
  });
}

/* ---------------- Recettes versionnées ---------------- */
export type RecipeInput = {
  id?: string; kind: "product" | "preparation"; name: string; category?: string | null; description?: string | null;
  salePriceTtc?: string | null; saleVatRate?: string | null; batchYieldQty?: string | null; outputBaseUnit?: "g" | "ml" | "pc";
  steps?: string | null; prepTimeMin?: number | null; cookTimeMin?: number | null; platingInstructions?: string | null; storageInstructions?: string | null;
  extraVariableCost?: string | null; todo?: string[]; photoUrl?: string | null;
  lines: { ingredientId: string; quantity: string | null; note?: string | null }[];
};

const clean = (v?: string | null) => (v === undefined || v === null || String(v).trim() === "" ? null : String(v).replace(",", ".").trim());

export async function saveRecipe(ctx: Ctx, input: RecipeInput, db: DB = defaultDb) {
  if (!input.name.trim()) throw new BusinessError("Le nom est obligatoire.");
  return db.transaction(async (tx) => {
    const values = {
      companyId: ctx.companyId, kind: input.kind, name: input.name.trim(), category: (input.category as never) ?? null, description: input.description ?? null,
      salePriceTtc: clean(input.salePriceTtc), saleVatRate: clean(input.saleVatRate), batchYieldQty: clean(input.batchYieldQty),
      steps: input.steps ?? null, prepTimeMin: input.prepTimeMin ?? null, cookTimeMin: input.cookTimeMin ?? null,
      platingInstructions: input.platingInstructions ?? null, storageInstructions: input.storageInstructions ?? null,
      extraVariableCost: clean(input.extraVariableCost) ?? "0", todo: input.todo ?? [], photoUrl: input.photoUrl ?? null, updatedAt: new Date(),
    };
    let id = input.id;
    let before: unknown;
    if (id) {
      const [old] = await tx.select().from(recipes).where(and(eq(recipes.id, id), eq(recipes.companyId, ctx.companyId))).for("update");
      if (!old) throw new BusinessError("Recette introuvable.");
      const oldLines = await tx.select().from(recipeLines).where(eq(recipeLines.recipeId, id)).orderBy(asc(recipeLines.position));
      before = { ...old, lines: oldLines };
      await tx.insert(recipeVersions).values({ recipeId: id, version: old.version, snapshot: JSON.parse(JSON.stringify(before)), userId: ctx.userId });
      await tx.update(recipes).set({ ...values, version: old.version + 1 }).where(eq(recipes.id, id));
      await tx.delete(recipeLines).where(eq(recipeLines.recipeId, id));
      if (old.outputIngredientId) await tx.update(ingredients).set({ name: values.name, updatedAt: new Date() }).where(eq(ingredients.id, old.outputIngredientId));
    } else {
      let outputIngredientId: string | null = null;
      if (input.kind === "preparation") {
        const [oi] = await tx.insert(ingredients).values({ companyId: ctx.companyId, name: values.name, category: "Préparations maison", isPreparation: true, baseUnit: input.outputBaseUnit ?? "g", recipeUnit: input.outputBaseUnit ?? "g" }).returning();
        outputIngredientId = oi.id;
      }
      const [r] = await tx.insert(recipes).values({ ...values, outputIngredientId }).returning();
      id = r.id;
    }
    if (input.lines.length) {
      await tx.insert(recipeLines).values(input.lines.map((l, i) => ({ recipeId: id!, ingredientId: l.ingredientId, quantity: clean(l.quantity), note: l.note ?? null, position: i })));
    }
    // Contrôle anti-boucle : le calcul lève une erreur si une préparation se contient elle-même.
    const cat = await loadCatalog(tx, ctx.companyId);
    costRecipe(cat, id!, { vatRegime: "assujetti" });
    await audit(tx, ctx, "recipe", id!, input.id ? "update" : "create", before, input);
    return id!;
  });
}

export { StockShortageError };
