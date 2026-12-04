/**
 * Import CSV/Excel (export CSV) des ingrédients depuis les anciens outils.
 * Règles : aucune suppression, aucun écrasement. Les doublons (nom normalisé) ne créent rien ;
 * un prix différent est AJOUTÉ à l'historique. Analyse à blanc d'abord, puis application atomique.
 */
import Papa from "papaparse";
import { eq } from "drizzle-orm";
import { db as defaultDb } from "@/db";
import { ingredients, ingredientPrices, suppliers, importRuns } from "@/db/schema";
import { unitCost, baseOf, UNITS, type AnyUnit, type BaseUnit } from "@/lib/units";
import { D } from "@/lib/decimal";
import { loadIngredients } from "./catalog";
import { audit, type Ctx } from "./context";

export const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const ALIASES: Record<string, string[]> = {
  name: ["nom", "ingredient", "ingrédient", "name", "produit", "article"], category: ["categorie", "catégorie", "category", "famille"],
  price: ["prix_ht", "prix ht", "prix htva", "prix", "price", "prix achat"], qty: ["quantite_achat", "quantité", "quantite", "qte", "conditionnement", "qty"],
  unit: ["unite_achat", "unité", "unite", "unit", "unité d'achat"], vat: ["tva", "vat", "taux tva"], supplier: ["fournisseur", "supplier"],
  allergens: ["allergenes", "allergènes", "allergens"], minStock: ["stock_min", "stock minimum", "min"],
};
const pick = (row: Record<string, string>, key: keyof typeof ALIASES) => {
  for (const [k, v] of Object.entries(row)) if (ALIASES[key].map(norm).includes(norm(k))) return (v ?? "").trim();
  return "";
};
const toNum = (v: string) => { const c = v.replace(/\s|€/g, "").replace(",", "."); return c === "" || isNaN(Number(c)) ? null : c; };
const toUnit = (v: string): AnyUnit | null => { const u = norm(v).replace("litre", "l").replace("kilo", "kg").replace("piece", "pc").replace("pieces", "pc").replace("unite", "pc").replace(/s$/, ""); return (UNITS as string[]).includes(u) ? (u as AnyUnit) : null; };

export type ImportLine = { line: number; name: string; status: "nouveau" | "doublon" | "doublon_prix" | "erreur"; message: string; data?: { category: string; base: BaseUnit; price: string | null; qty: string; unit: AnyUnit; vat: string; supplier: string; allergens: string[]; minStock: string } };

export async function analyze(ctx: Ctx, csv: string, db = defaultDb): Promise<ImportLine[]> {
  const parsed = Papa.parse<Record<string, string>>(csv.replace(/^﻿/, ""), { header: true, skipEmptyLines: true, delimitersToGuess: [",", ";", "\t"] });
  const existing = await loadIngredients(db, ctx.companyId, true);
  const byName = new Map(existing.map((e) => [norm(e.name), e]));
  const seen = new Set<string>();
  return parsed.data.map((row, i) => {
    const line = i + 2; const name = pick(row, "name");
    if (!name) return { line, name: "", status: "erreur", message: "Nom manquant." } as ImportLine;
    const unit = toUnit(pick(row, "unit") || "kg");
    if (!unit) return { line, name, status: "erreur", message: `Unité inconnue « ${pick(row, "unit")} » (g, kg, ml, cl, l, pc).` } as ImportLine;
    const price = toNum(pick(row, "price")); const qty = toNum(pick(row, "qty")) ?? "1";
    if (D(qty).lte(0)) return { line, name, status: "erreur", message: "Quantité d'achat invalide." } as ImportLine;
    const data = { category: pick(row, "category") || "Épicerie", base: baseOf(unit), price, qty, unit, vat: toNum(pick(row, "vat")) ?? "6", supplier: pick(row, "supplier"), allergens: pick(row, "allergens").split(/[,;|]/).map((s) => s.trim()).filter(Boolean), minStock: toNum(pick(row, "minStock")) ?? "0" };
    const key = norm(name);
    if (seen.has(key)) return { line, name, status: "erreur", message: "Ligne en double dans le fichier." } as ImportLine;
    seen.add(key);
    const ex = byName.get(key);
    if (ex) {
      if (ex.baseUnit !== data.base) return { line, name, status: "erreur", message: `Existe déjà avec une unité incompatible (${ex.baseUnit}).` } as ImportLine;
      if (price && (!ex.unitCostHt || !D(ex.unitCostHt).eq(unitCost(price, qty, unit, data.base)))) return { line, name, status: "doublon_prix", message: "Existe déjà : le nouveau prix sera ajouté à l'historique (fiche inchangée).", data };
      return { line, name, status: "doublon", message: "Existe déjà, identique : ignoré.", data };
    }
    return { line, name, status: "nouveau", message: price ? "Sera créé avec son prix." : "Sera créé — prix à compléter.", data };
  });
}

export async function applyImport(ctx: Ctx, csv: string, fileName: string, db = defaultDb) {
  const lines = await analyze(ctx, csv, db);
  return db.transaction(async (tx) => {
    const ex = new Map((await loadIngredients(tx, ctx.companyId, true)).map((e) => [norm(e.name), e]));
    const sups = new Map((await tx.select().from(suppliers).where(eq(suppliers.companyId, ctx.companyId))).map((s) => [norm(s.name), s.id]));
    const supplierId = async (name: string) => {
      if (!name) return null; const k = norm(name); if (sups.has(k)) return sups.get(k)!;
      const [s] = await tx.insert(suppliers).values({ companyId: ctx.companyId, name }).returning(); sups.set(k, s.id); return s.id;
    };
    let created = 0, priced = 0;
    for (const l of lines) {
      if (!l.data || l.status === "erreur" || l.status === "doublon") continue;
      const d = l.data; const sid = await supplierId(d.supplier);
      let id = ex.get(norm(l.name))?.id;
      if (l.status === "nouveau") {
        const [row] = await tx.insert(ingredients).values({ companyId: ctx.companyId, name: l.name, category: d.category, baseUnit: d.base, recipeUnit: d.base, allergens: d.allergens, minStock: d.minStock, mainSupplierId: sid }).returning();
        id = row.id; created++;
      }
      if (d.price && id) { await tx.insert(ingredientPrices).values({ ingredientId: id, supplierId: sid, priceHt: d.price, vatRate: d.vat, purchaseQty: d.qty, purchaseUnit: d.unit, unitCostHt: unitCost(d.price, d.qty, d.unit, d.base).toString(), source: `import ${fileName}`, createdBy: ctx.userId }); priced++; }
    }
    const report = { total: lines.length, created, priced, ignored: lines.filter((l) => l.status === "doublon").length, errors: lines.filter((l) => l.status === "erreur") };
    await tx.insert(importRuns).values({ kind: "ingredients", fileName, report, userId: ctx.userId });
    await audit(tx, ctx, "import", null, "ingredients", undefined, report);
    return report;
  });
}
