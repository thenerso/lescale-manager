/** Scénarios obligatoires du cahier des charges (§28) exécutés sur une vraie base PostgreSQL. */
import { describe, it, expect, beforeAll } from "vitest";
import { eq, and, sql } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { db } from "@/db";
import * as t from "@/db/schema";
import { D } from "@/lib/decimal";
import { costRecipe, productEconomics } from "@/lib/engine";
import { receive, stockSummary, recordLoss, StockShortageError, adjustToCount } from "@/server/stock";
import { loadCatalog, loadSettings, costParams } from "@/server/catalog";
import { producePreparation, recordSale, cancelSale, computePlan, savePlan, reservePlan, saveRecipe } from "@/server/operations";
import type { Ctx } from "@/server/context";
import { resetDb, ingId, recipeId } from "./helpers";

let ctx: Ctx;
const physical = async (name: string) => (await stockSummary(db, ctx.establishmentId)).get(await ingId(name))?.physical.toString() ?? "0";
const econ = async (name: string) => {
  const cat = await loadCatalog(db, ctx.companyId);
  const p = costParams(await loadSettings(db, ctx));
  const id = await recipeId(name);
  const c = costRecipe(cat, id, p);
  return { c, e: productEconomics(c, cat.recipes.get(id)!, p) };
};

/** Complète les recettes nécessaires aux tests (comme le ferait l'utilisateur). */
async function completeBangkok() {
  const r = async (name: string) => (await db.select().from(t.recipes).where(eq(t.recipes.name, name)))[0];
  const lines = async (id: string) => db.select().from(t.recipeLines).where(eq(t.recipeLines.recipeId, id));
  for (const [name, yieldQty, qtys] of [["Poulet pané", "800", { "Aiguillettes de poulet halal": "1000" }], ["Poivrons cuits", "700", { Poivrons: "1000" }]] as const) {
    const rec = await r(name);
    const ls = await lines(rec.id);
    await saveRecipe(ctx, { id: rec.id, kind: "preparation", name, batchYieldQty: yieldQty, lines: await Promise.all(ls.map(async (l) => ({ ingredientId: l.ingredientId!, quantity: (qtys as Record<string, string>)[(await db.select().from(t.ingredients).where(eq(t.ingredients.id, l.ingredientId!)))[0].name] ?? l.quantity }))) });
  }
  const pate = await r("Pâte à galettes");
  await saveRecipe(ctx, { id: pate.id, kind: "preparation", name: "Pâte à galettes", batchYieldQty: "15", lines: [{ ingredientId: await ingId("Farine de sarrasin bio"), quantity: "1000" }, { ingredientId: await ingId("Œufs"), quantity: "2" }] });
  const bkk = await r("Bangkok");
  const bl = await lines(bkk.id);
  await saveRecipe(ctx, { id: bkk.id, kind: "product", name: "Bangkok", category: "salee", salePriceTtc: "12.50", saleVatRate: "6", lines: bl.map((l) => ({ ingredientId: l.ingredientId!, quantity: l.quantity ?? "10" })) });
  for (const [n, price, qty, unit] of [["Oignons rouges", "2", "1", "kg"], ["Poivrons", "3", "1", "kg"], ["Fromage râpé", "9", "1", "kg"], ["Coriandre", "1.5", "100", "g"]] as const) {
    await db.insert(t.ingredientPrices).values({ ingredientId: await ingId(n), priceHt: price, vatRate: "6", purchaseQty: qty, purchaseUnit: unit, unitCostHt: D(price).div(unit === "kg" ? D(qty).mul(1000) : qty).toString() });
  }
  await db.insert(t.ingredientPrices).values({ ingredientId: await ingId("Sauce sweet chili"), priceHt: "4", vatRate: "6", purchaseQty: "1", purchaseUnit: "l", unitCostHt: "0.004" });
}

beforeAll(async () => { ctx = await resetDb(); await completeBangkok(); });

describe("Scénarios §28", () => {
  it("1. Acheter un ingrédient → entrée en stock", async () => {
    await receive(ctx, { ingredientId: await ingId("Emmental (bloc 3 kg)"), quantity: 6, unit: "kg", priceHt: "41.32", expiryDate: "2027-01-10", lotNumber: "EM-1" });
    expect(await physical("Emmental (bloc 3 kg)")).toBe("6000");
    const mv = await db.select().from(t.stockMovements).where(eq(t.stockMovements.type, "reception"));
    expect(mv.length).toBe(1);
  });

  it("2. Modifier le prix → nouveau food cost", async () => {
    const before = (await econ("Bangkok")).c.foodCost;
    await receive(ctx, { ingredientId: await ingId("Aiguillettes de poulet halal"), quantity: 5, unit: "kg", priceHt: "55", expiryDate: "2026-12-10" }); // 11 €/kg au lieu de 9,42
    const after = (await econ("Bangkok")).c.foodCost;
    // 70 g de poulet pané cuit ← 87,5 g cru : +1,58 €/kg × 0,0875 kg = +0,13825 €
    expect(after.minus(before).toDecimalPlaces(5).toString()).toBe("0.13825");
  });

  it("3. Recette utilisant plusieurs sous-recettes", async () => {
    const { c, e } = await econ("Bangkok");
    expect(c.complete).toBe(true);
    expect(c.lines.filter((l) => l.isPreparation).length).toBe(3);
    expect(e.foodCostPct!.gt(0)).toBe(true);
  });

  it("4. Planifier 50 Bangkok → quantités attendues", async () => {
    const { plan } = await computePlan(ctx, [{ recipeId: await recipeId("Bangkok"), quantity: 50 }]);
    const q = (n: string) => plan.requirements.find((r) => r.name === n)!.netQty.toString();
    expect(q("Poulet pané")).toBe("3500");
    expect(q("Oignons rouges")).toBe("1000");
    expect(q("Fromage râpé")).toBe("2500");
    expect(q("Poivrons cuits")).toBe("2000");
    // Conversion cuit → cru avec rendements mesurés (800 g cuits / kg ; 700 g / kg)
    expect(plan.requirements.find((r) => r.name === "Aiguillettes de poulet halal")!.grossQty.toString()).toBe("4375");
    expect(plan.requirements.find((r) => r.name === "Poivrons")!.grossQty.toDecimalPlaces(2).toString()).toBe("2857.14");
    expect(plan.shopping.length).toBeGreaterThan(0);
  });

  it("5. Produire un lot → mouvements de stock", async () => {
    const pouletAvant = D(await physical("Aiguillettes de poulet halal"));
    const res = await producePreparation(ctx, { recipeId: await recipeId("Poulet pané"), batches: 2, expiryDate: "2026-12-08" });
    expect(D(await physical("Poulet pané")).toString()).toBe("1600");
    expect(pouletAvant.minus(await physical("Aiguillettes de poulet halal")).toString()).toBe("2000");
    // FEFO : le lot (11 €/kg) est le seul → coût 22 € pour 1,6 kg
    expect(res.totalCost!.toString()).toBe("22");
    await expect(producePreparation(ctx, { recipeId: await recipeId("Poulet pané"), batches: 10 })).rejects.toBeInstanceOf(StockShortageError);
  });

  it("6. Vendre sans double déduction", async () => {
    await receive(ctx, { ingredientId: await ingId("Farine de sarrasin bio"), quantity: 2, unit: "kg", priceHt: "6.48" });
    await receive(ctx, { ingredientId: await ingId("Œufs"), quantity: 30, unit: "pc", priceHt: "8.10" });
    await producePreparation(ctx, { recipeId: await recipeId("Pâte à galettes"), batches: 1 });
    const farineAvant = await physical("Farine de sarrasin bio");
    const pouletCruAvant = await physical("Aiguillettes de poulet halal");
    const r = await recordSale(ctx, { clientId: "vente-1", paymentMethod: "carte", lines: [{ recipeId: await recipeId("Bangkok"), quantity: 2 }] });
    expect(await physical("Poulet pané")).toBe("1460"); // 1600 − 2×70
    expect(await physical("Pâte à galettes")).toBe("13");
    expect(await physical("Emmental (bloc 3 kg)")).toBe("6000"); // pas dans Bangkok
    // matières premières déjà déduites à la production : inchangées
    expect(await physical("Farine de sarrasin bio")).toBe(farineAvant);
    expect(await physical("Aiguillettes de poulet halal")).toBe(pouletCruAvant);
    // fromage râpé non reçu → vente non bloquée mais écart tracé
    expect(r.discrepancies.some((d) => d.ingredientId)).toBe(true);
    const disc = await db.select().from(t.auditLog).where(eq(t.auditLog.entity, "stock_discrepancy"));
    expect(disc.length).toBe(1);
  });

  it("7. Annuler une vente → corrections", async () => {
    const [sale] = await db.select().from(t.sales).where(eq(t.sales.clientId, "vente-1"));
    await cancelSale(ctx, sale.id, "Erreur de saisie");
    expect(await physical("Poulet pané")).toBe("1600");
    expect(await physical("Pâte à galettes")).toBe("15");
    const [after] = await db.select().from(t.sales).where(eq(t.sales.id, sale.id));
    expect(after.status).toBe("cancelled");
    expect((await cancelSale(ctx, sale.id, "bis")).already).toBe(true);
    await expect(cancelSale(ctx, sale.id, "")).rejects.toThrow(/motif/);
  });

  it("8. Enregistrer une perte (FEFO, motif obligatoire, pas de stock négatif)", async () => {
    await receive(ctx, { ingredientId: await ingId("Emmental (bloc 3 kg)"), quantity: 3, unit: "kg", priceHt: "21.50", expiryDate: "2026-12-20", lotNumber: "EM-2" });
    await recordLoss(ctx, { ingredientId: await ingId("Emmental (bloc 3 kg)"), quantity: 500, unit: "g", reason: "Moisissure" });
    const lots = (await stockSummary(db, ctx.establishmentId)).get(await ingId("Emmental (bloc 3 kg)"))!.lots;
    // le lot EM-2 (DLC 20/12) passe avant EM-1 (DLC 10/01) : FEFO
    expect(lots.find((l) => l.lotNumber === "EM-2")!.balance.toString()).toBe("2500");
    await expect(recordLoss(ctx, { ingredientId: await ingId("Emmental (bloc 3 kg)"), quantity: 1, unit: "kg", reason: "" })).rejects.toThrow(/motif/);
    await expect(recordLoss(ctx, { ingredientId: await ingId("Emmental (bloc 3 kg)"), quantity: 100, unit: "kg", reason: "x" })).rejects.toBeInstanceOf(StockShortageError);
  });

  it("10. Réserver les ingrédients d'un service planifié", async () => {
    const id = await savePlan(ctx, { name: "Marché samedi", serviceDate: "2026-12-12", lines: [{ recipeId: await recipeId("Bangkok"), quantity: 10 }] });
    await reservePlan(ctx, id);
    const s = (await stockSummary(db, ctx.establishmentId)).get(await ingId("Poulet pané"))!;
    expect(s.reserved.toString()).toBe("700");
    expect(s.usable.toString()).toBe("900");
    // re-réserver ne double pas
    await reservePlan(ctx, id);
    expect((await stockSummary(db, ctx.establishmentId)).get(await ingId("Poulet pané"))!.reserved.toString()).toBe("700");
  });

  it("14. Vente rejouée (hors ligne) → aucun doublon", async () => {
    const input = { clientId: randomUUID(), paymentMethod: "carte" as const, lines: [{ recipeId: await recipeId("Bangkok"), quantity: 1 }] };
    const a = await recordSale(ctx, input);
    const b = await recordSale(ctx, input);
    const [c, d] = await Promise.allSettled([recordSale(ctx, { ...input, clientId: "concurrent" }), recordSale(ctx, { ...input, clientId: "concurrent" })]);
    expect(b.duplicate).toBe(true);
    expect(b.saleId).toBe(a.saleId);
    const n = await db.select().from(t.sales).where(eq(t.sales.clientId, "concurrent"));
    expect(n.length).toBe(1);
    expect([c.status, d.status]).toContain("fulfilled");
    const rec = { clientId: "rec-1", ingredientId: await ingId("Oignons rouges"), quantity: 1, unit: "kg" as const, priceHt: "2" };
    await receive(ctx, rec); await receive(ctx, rec);
    expect(await physical("Oignons rouges")).toBe("1000");
  });

  it("18. Modifier prix/recette ne change pas l'historique", async () => {
    const [sale] = await db.select().from(t.sales).where(eq(t.sales.status, "paid")).limit(1);
    const snap = sale.costSnapshotHt;
    const rid = await recipeId("Bangkok");
    const bl = await db.select().from(t.recipeLines).where(eq(t.recipeLines.recipeId, rid));
    await saveRecipe(ctx, { id: rid, kind: "product", name: "Bangkok", category: "salee", salePriceTtc: "13.50", saleVatRate: "6", lines: bl.map((l) => ({ ingredientId: l.ingredientId!, quantity: l.ingredientId === bl[1].ingredientId ? "90" : l.quantity })) });
    await receive(ctx, { ingredientId: await ingId("Fromage râpé"), quantity: 1, unit: "kg", priceHt: "20" });
    const [again] = await db.select().from(t.sales).where(eq(t.sales.id, sale.id));
    expect(again.costSnapshotHt).toBe(snap);
    expect(again.totalTtc).toBe(sale.totalTtc);
    const versions = await db.select().from(t.recipeVersions).where(eq(t.recipeVersions.recipeId, rid));
    expect(versions.length).toBeGreaterThanOrEqual(2);
  });

  it("Inventaire : ajustement tracé, jamais négatif", async () => {
    const id = await ingId("Oignons rouges");
    await db.transaction((tx) => adjustToCount(tx, ctx, id, D(850), "Inventaire du soir"));
    expect(await physical("Oignons rouges")).toBe("850");
    await expect(db.transaction((tx) => adjustToCount(tx, ctx, id, D(-1), "x"))).rejects.toThrow(/négative/);
    const adj = await db.select().from(t.stockMovements).where(and(eq(t.stockMovements.ingredientId, id), eq(t.stockMovements.type, "inventory_adjust")));
    expect(adj[0].reason).toBe("Inventaire du soir");
  });

  it("Une préparation ne peut pas se contenir elle-même", async () => {
    const rid = await recipeId("Tzatziki");
    await expect(saveRecipe(ctx, { id: rid, kind: "preparation", name: "Tzatziki", batchYieldQty: "1000", lines: [{ ingredientId: await ingId("Tzatziki"), quantity: "10" }] })).rejects.toThrow(/Boucle/);
  });

  it("Aucun stock n'est négatif après tous les scénarios", async () => {
    const r = (await db.execute(sql`select lot_id, sum(quantity) s from stock_movements group by lot_id having sum(quantity) < 0`)) as unknown[];
    expect(r.length).toBe(0);
  });
});
