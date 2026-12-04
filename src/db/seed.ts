/**
 * Données initiales RÉELLES de L'ESCALE (aucune donnée fictive, aucune vente inventée).
 * Les quantités et prix inconnus restent NULL et sont listés « à compléter ».
 * Idempotent : ne fait rien si l'entreprise existe déjà (aucun écrasement).
 */
import "dotenv/config";
import { eq } from "drizzle-orm";
import { makeDb } from "./index";
import * as t from "./schema";
import { unitCost, type AnyUnit } from "@/lib/units";

type Ing = { name: string; category: string; base: "g" | "ml" | "pc"; recipeUnit?: string; price?: { ht: string; qty: string; unit: AnyUnit; vat?: string; supplier?: string }; halal?: boolean; allergens?: string[]; packaging?: boolean; notes?: string };

const INGREDIENTS: Ing[] = [
  { name: "Farine de sarrasin bio", category: "Épicerie", base: "g", price: { ht: "3.24", qty: "1", unit: "kg" }, notes: "Prix communiqué : 3,24 €/kg (HT/TTC à confirmer)." },
  { name: "Farine de froment", category: "Épicerie", base: "g", allergens: ["Gluten"] },
  { name: "Œufs", category: "Frais", base: "pc", recipeUnit: "pc", price: { ht: "0.27", qty: "1", unit: "pc" }, allergens: ["Œufs"] },
  { name: "Aiguillettes de poulet halal", category: "Viandes", base: "g", halal: true, price: { ht: "9.42", qty: "1", unit: "kg", supplier: "Boucherie Orientale" } },
  { name: "Jambon de poulet halal", category: "Viandes", base: "g", halal: true },
  { name: "Emmental (bloc 3 kg)", category: "Crèmerie", base: "g", price: { ht: "20.66", qty: "3", unit: "kg" }, allergens: ["Lait"] },
  { name: "Fromage râpé", category: "Crèmerie", base: "g", allergens: ["Lait"] },
  { name: "Oignons rouges", category: "Fruits & légumes", base: "g" },
  { name: "Poivrons", category: "Fruits & légumes", base: "g" },
  { name: "Coriandre", category: "Fruits & légumes", base: "g" },
  { name: "Aubergines", category: "Fruits & légumes", base: "g" },
  { name: "Courgettes", category: "Fruits & légumes", base: "g" },
  { name: "Mâche", category: "Fruits & légumes", base: "g" },
  { name: "Sauce sweet chili", category: "Sauces", base: "ml", recipeUnit: "ml" },
  { name: "Nutella", category: "Épicerie sucrée", base: "g", allergens: ["Fruits à coque", "Lait", "Soja"] },
  { name: "Kinder Bueno", category: "Épicerie sucrée", base: "g", allergens: ["Gluten", "Lait", "Fruits à coque", "Soja"] },
  { name: "Noisettes concassées", category: "Épicerie sucrée", base: "g", allergens: ["Fruits à coque"] },
  { name: "Sucre", category: "Épicerie sucrée", base: "g" },
  { name: "Soda (canette)", category: "Boissons", base: "pc", recipeUnit: "pc" },
  { name: "Eau (bouteille)", category: "Boissons", base: "pc", recipeUnit: "pc" },
];

type Line = [string, string | null];
type Prep = { name: string; unit: "g" | "ml" | "pc"; yieldQty: string | null; lines: Line[]; todo: string[] };
const PREPS: Prep[] = [
  { name: "Pâte à galettes", unit: "pc", yieldQty: "15", lines: [["Farine de sarrasin bio", "1000"], ["Œufs", null]], todo: ["Rendement : 15 galettes / kg de farine (communiqué). Compléter œufs, eau, sel."] },
  { name: "Pâte à crêpes", unit: "pc", yieldQty: null, lines: [["Farine de froment", null], ["Œufs", null]], todo: ["Composition et rendement (nombre de crêpes par lot) à compléter."] },
  { name: "Béchamel maison", unit: "g", yieldQty: null, lines: [], todo: ["Ingrédients et rendement à compléter."] },
  { name: "Sauce maison", unit: "ml", yieldQty: null, lines: [], todo: ["Ingrédients et rendement à compléter."] },
  { name: "Poulet pané", unit: "g", yieldQty: null, lines: [["Aiguillettes de poulet halal", null]], todo: ["Panure, quantité crue par lot et poids cuit obtenu à mesurer (rendement de cuisson)."] },
  { name: "Poivrons cuits", unit: "g", yieldQty: null, lines: [["Poivrons", null]], todo: ["Quantité crue par lot et poids cuit obtenu à mesurer."] },
  { name: "Légumes grillés", unit: "g", yieldQty: null, lines: [["Aubergines", null], ["Courgettes", null]], todo: ["Proportions et rendement de cuisson à mesurer."] },
  { name: "Tzatziki", unit: "g", yieldQty: null, lines: [], todo: ["Ingrédients et rendement à compléter."] },
  { name: "Caramel beurre salé", unit: "g", yieldQty: null, lines: [], todo: ["Ingrédients et rendement à compléter."] },
];

type Product = { name: string; category: "salee" | "sucree" | "boisson"; price: string | null; lines: Line[]; todo: string[]; description?: string };
const PRODUCTS: Product[] = [
  { name: "Saint-Malo", category: "salee", price: "10.00", description: "Galette de sarrasin, jambon de poulet halal, œuf miroir, emmental, béchamel maison.",
    lines: [["Pâte à galettes", "1"], ["Jambon de poulet halal", null], ["Œufs", null], ["Emmental (bloc 3 kg)", null], ["Béchamel maison", null]],
    todo: ["Prix : 10 € selon le cahier des charges, 8,50 € dans le menu V4 — à confirmer.", "Quantités à compléter.", "Emballage à définir."] },
  { name: "Bangkok", category: "salee", price: "12.50", description: "Galette de sarrasin, poulet halal croustillant pané, oignons rouges, fromage râpé, poivrons cuits, coriandre, sauce sweet chili.",
    lines: [["Pâte à galettes", "1"], ["Poulet pané", "70"], ["Oignons rouges", "20"], ["Fromage râpé", "50"], ["Poivrons cuits", "40"], ["Coriandre", null], ["Sauce sweet chili", null]],
    todo: ["Quantités de coriandre et de sauce sweet chili à compléter.", "Emballage à définir."] },
  { name: "Santorini", category: "salee", price: "10.00", description: "Galette de sarrasin, aubergines et courgettes grillées, tzatziki, mâche.",
    lines: [["Pâte à galettes", "1"], ["Légumes grillés", null], ["Tzatziki", null], ["Mâche", null]],
    todo: ["Composition différente sur lescale.be (feta, tomates, roquette, pesto) — à confirmer.", "Quantités à compléter.", "Emballage à définir."] },
  { name: "Traditionnelle", category: "salee", price: null, description: "Galette de sarrasin, tranche de poulet, emmental, œuf, sauce maison.",
    lines: [["Pâte à galettes", "1"], ["Jambon de poulet halal", null], ["Emmental (bloc 3 kg)", null], ["Œufs", null], ["Sauce maison", null]],
    todo: ["Prix de vente à définir.", "Quantités à compléter.", "Emballage à définir."] },
  { name: "Crêpe Nutella", category: "sucree", price: "4.00", lines: [["Pâte à crêpes", "1"], ["Nutella", null]], todo: ["Prix repris du menu V4 (4 €) — à confirmer.", "Quantité de Nutella à compléter."] },
  { name: "Crêpe Crousty Bueno", category: "sucree", price: "7.00", description: "Nutella, Kinder Bueno, noisettes concassées.", lines: [["Pâte à crêpes", "1"], ["Nutella", null], ["Kinder Bueno", null], ["Noisettes concassées", null]], todo: ["Prix repris du menu V4 (7 €) — à confirmer.", "Quantités à compléter."] },
  { name: "Crêpe caramel beurre salé", category: "sucree", price: "4.00", lines: [["Pâte à crêpes", "1"], ["Caramel beurre salé", null]], todo: ["Prix repris du menu V4 (4 €) — à confirmer.", "Quantité de caramel à compléter."] },
  { name: "Crêpe sucre", category: "sucree", price: "4.00", lines: [["Pâte à crêpes", "1"], ["Sucre", null]], todo: ["Prix repris du menu V4 (4 €) — à confirmer.", "Quantité de sucre à compléter."] },
  { name: "Soda", category: "boisson", price: "2.50", lines: [["Soda (canette)", "1"]], todo: ["Prix d'achat et taux de TVA de vente à vérifier."] },
  { name: "Eau", category: "boisson", price: "2.00", lines: [["Eau (bouteille)", "1"]], todo: ["Prix d'achat et taux de TVA de vente à vérifier."] },
];

export async function seed(url?: string) {
  const { client, db } = makeDb(url);
  try {
    const existing = await db.select().from(t.companies).limit(1);
    if (existing.length) { console.log("Données déjà présentes : seed ignoré (aucun écrasement)."); return existing[0]; }
    return await db.transaction(async (tx) => {
      const [co] = await tx.insert(t.companies).values({ name: "L'ESCALE", slogan: "À CHAQUE ESCALE, SA SAVEUR", email: "contact@lescale.be", website: "lescale.be", instagram: "@lescale__", phone: "+32 472 62 40 18", address: "Braine-l'Alleud, Brabant wallon, Belgique" }).returning();
      const [est] = await tx.insert(t.establishments).values({ companyId: co.id, name: "Food truck L'ESCALE" }).returning();
      await tx.insert(t.settings).values({ establishmentId: est.id });
      await tx.insert(t.storageLocations).values([
        { establishmentId: est.id, name: "Réserve sèche", kind: "sec" },
        { establishmentId: est.id, name: "Réfrigérateur", kind: "frais" },
        { establishmentId: est.id, name: "Congélateur", kind: "congelé" },
        { establishmentId: est.id, name: "Food truck", kind: "camion" },
      ]);
      const [bo] = await tx.insert(t.suppliers).values({ companyId: co.id, name: "Boucherie Orientale", notes: "Poulet halal frais — référence qualité validée.", certifications: "Halal" }).returning();
      const ingId = new Map<string, string>();
      for (const i of INGREDIENTS) {
        const [row] = await tx.insert(t.ingredients).values({ companyId: co.id, name: i.name, category: i.category, baseUnit: i.base, recipeUnit: i.recipeUnit ?? i.base, halalCertified: i.halal ?? null, allergens: i.allergens ?? [], isPackaging: i.packaging ?? false, notes: i.notes ?? null, mainSupplierId: i.price?.supplier ? bo.id : null }).returning();
        ingId.set(i.name, row.id);
        if (i.price) {
          await tx.insert(t.ingredientPrices).values({ ingredientId: row.id, supplierId: i.price.supplier ? bo.id : null, priceHt: i.price.ht, vatRate: i.price.vat ?? "6", purchaseQty: i.price.qty, purchaseUnit: i.price.unit, unitCostHt: unitCost(i.price.ht, i.price.qty, i.price.unit, i.base).toString(), source: "données initiales" });
        }
      }
      for (const p of PREPS) {
        const [oi] = await tx.insert(t.ingredients).values({ companyId: co.id, name: p.name, category: "Préparations maison", isPreparation: true, baseUnit: p.unit, recipeUnit: p.unit }).returning();
        ingId.set(p.name, oi.id);
        const [r] = await tx.insert(t.recipes).values({ companyId: co.id, kind: "preparation", name: p.name, batchYieldQty: p.yieldQty, outputIngredientId: oi.id, todo: p.todo }).returning();
        if (p.lines.length) await tx.insert(t.recipeLines).values(p.lines.map(([n, q], idx) => ({ recipeId: r.id, ingredientId: ingId.get(n)!, quantity: q, position: idx })));
      }
      for (const p of PRODUCTS) {
        const [r] = await tx.insert(t.recipes).values({ companyId: co.id, kind: "product", name: p.name, category: p.category, salePriceTtc: p.price, saleVatRate: "6", description: p.description ?? null, todo: p.todo }).returning();
        await tx.insert(t.recipeLines).values(p.lines.map(([n, q], idx) => ({ recipeId: r.id, ingredientId: ingId.get(n)!, quantity: q, position: idx })));
      }
      console.log("Données initiales L'ESCALE créées.");
      return co;
    });
  } finally { await client.end(); }
}

if (process.argv[1]?.endsWith("seed.ts")) seed().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1); });

export { eq };
