/**
 * Moteur de calcul déterministe (sans IA) — coûts de revient, food cost, besoins de production.
 * Fonctions pures : elles reçoivent un "catalogue" chargé depuis la base et ne touchent pas à la BD.
 */
import { D, Decimal } from "./decimal";
import type { BaseUnit } from "./units";

export type CatIngredient = {
  id: string;
  name: string;
  baseUnit: BaseUnit;
  category: string;
  isPackaging: boolean;
  isPreparation: boolean;
  yieldRatio: string;
  lossRatio: string;
  /** Coût HT par unité de base du dernier prix connu ; null = prix à compléter. */
  unitCostHt: string | null;
  vatRate: string | null;
};

export type CatLine = { ingredientId: string | null; quantity: string | null; note?: string | null };

export type CatRecipe = {
  id: string;
  kind: "product" | "preparation";
  name: string;
  category: string | null;
  salePriceTtc: string | null;
  saleVatRate: string | null;
  batchYieldQty: string | null;
  outputIngredientId: string | null;
  extraVariableCost: string;
  lines: CatLine[];
};

export type Catalog = {
  ingredients: Map<string, CatIngredient>;
  recipes: Map<string, CatRecipe>;
  /** recette de préparation par id d'article de sortie */
  prepByOutput: Map<string, CatRecipe>;
};

export type CostParams = {
  vatRegime: "assujetti" | "franchise";
  paymentCommissionPct: string; // ex. "1.69"
  targetFoodCostPct: string; // ex. "25"
  defaultSaleVatRate: string; // ex. "6"
  monthlyFixedCosts: string;
};

export function buildCatalog(ingredients: CatIngredient[], recipes: CatRecipe[]): Catalog {
  const prepByOutput = new Map<string, CatRecipe>();
  for (const r of recipes) if (r.kind === "preparation" && r.outputIngredientId) prepByOutput.set(r.outputIngredientId, r);
  return {
    ingredients: new Map(ingredients.map((i) => [i.id, i])),
    recipes: new Map(recipes.map((r) => [r.id, r])),
    prepByOutput,
  };
}

/** Quantité brute à prélever pour obtenir `net` utilisable (rendement & pertes). */
export function grossFromNet(net: Decimal.Value, yieldRatio: Decimal.Value, lossRatio: Decimal.Value): Decimal {
  const y = D(yieldRatio);
  const l = D(lossRatio);
  if (y.lte(0)) throw new Error("Rendement invalide (doit être > 0).");
  if (l.gte(1) || l.lt(0)) throw new Error("Pourcentage de perte invalide.");
  return D(net).div(y).div(D(1).minus(l));
}

export type CostLine = {
  ingredientId: string | null;
  name: string;
  baseUnit: BaseUnit | null;
  isPackaging: boolean;
  isPreparation: boolean;
  netQty: Decimal | null;
  grossQty: Decimal | null;
  unitCost: Decimal | null;
  cost: Decimal | null;
  issue?: string;
};

export type RecipeCost = {
  recipeId: string;
  lines: CostLine[];
  foodCost: Decimal; // hors emballages
  packagingCost: Decimal;
  totalCost: Decimal; // matière + emballage
  complete: boolean;
  missing: string[];
  /** Préparations : coût par unité de base de l'article produit. */
  costPerOutputUnit: Decimal | null;
};

/** Coût effectif d'une unité de base d'un ingrédient selon le régime TVA. */
function effectiveUnitCost(ing: CatIngredient, p: Pick<CostParams, "vatRegime">): Decimal | null {
  if (ing.unitCostHt === null) return null;
  const base = D(ing.unitCostHt);
  // Franchise de TVA : la TVA payée n'est pas récupérable → elle fait partie du coût.
  if (p.vatRegime === "franchise" && ing.vatRate) return base.mul(D(1).plus(D(ing.vatRate).div(100)));
  return base;
}

export function costRecipe(cat: Catalog, recipeId: string, p: Pick<CostParams, "vatRegime">, memo = new Map<string, RecipeCost>(), stack: string[] = []): RecipeCost {
  const cached = memo.get(recipeId);
  if (cached) return cached;
  const recipe = cat.recipes.get(recipeId);
  if (!recipe) throw new Error(`Recette introuvable : ${recipeId}`);
  if (stack.includes(recipeId)) throw new Error(`Boucle de sous-recettes détectée : ${[...stack, recipeId].map((id) => cat.recipes.get(id)?.name).join(" → ")}`);

  const lines: CostLine[] = [];
  const missing: string[] = [];
  let food = D(0), pack = D(0);

  for (const l of recipe.lines) {
    const ing = l.ingredientId ? cat.ingredients.get(l.ingredientId) : undefined;
    if (!ing) { missing.push("Ligne sans ingrédient"); continue; }
    const line: CostLine = { ingredientId: ing.id, name: ing.name, baseUnit: ing.baseUnit, isPackaging: ing.isPackaging, isPreparation: ing.isPreparation, netQty: null, grossQty: null, unitCost: null, cost: null };
    if (l.quantity === null || l.quantity === undefined) {
      line.issue = "Quantité à compléter";
      missing.push(`${ing.name} : quantité à compléter`);
      lines.push(line);
      continue;
    }
    line.netQty = D(l.quantity);
    // Les préparations ont leur rendement intégré dans le lot ; pas de double application.
    line.grossQty = ing.isPreparation ? line.netQty : grossFromNet(line.netQty, ing.yieldRatio, ing.lossRatio);

    let uc: Decimal | null;
    if (ing.isPreparation) {
      const prep = cat.prepByOutput.get(ing.id);
      if (!prep) { uc = effectiveUnitCost(ing, p); }
      else {
        const sub = costRecipe(cat, prep.id, p, memo, [...stack, recipeId]);
        uc = sub.costPerOutputUnit;
        if (!sub.complete) missing.push(...sub.missing.map((m) => `${ing.name} › ${m}`));
      }
    } else {
      uc = effectiveUnitCost(ing, p);
    }
    if (uc === null) {
      line.issue = line.issue ?? (ing.isPreparation ? "Coût de la préparation incomplet" : "Prix à compléter");
      if (!ing.isPreparation) missing.push(`${ing.name} : prix à compléter`);
    } else {
      line.unitCost = uc;
      line.cost = line.grossQty.mul(uc);
      if (ing.isPackaging) pack = pack.plus(line.cost); else food = food.plus(line.cost);
    }
    lines.push(line);
  }

  let costPerOutputUnit: Decimal | null = null;
  if (recipe.kind === "preparation") {
    if (!recipe.batchYieldQty || D(recipe.batchYieldQty).lte(0)) missing.push(`${recipe.name} : rendement du lot à mesurer`);
    else costPerOutputUnit = food.plus(pack).div(recipe.batchYieldQty);
  }
  const uniq = [...new Set(missing)];
  const complete = uniq.length === 0 && (recipe.kind === "product" || costPerOutputUnit !== null);
  const res: RecipeCost = { recipeId, lines, foodCost: food, packagingCost: pack, totalCost: food.plus(pack), complete, missing: uniq, costPerOutputUnit: complete ? costPerOutputUnit : null };
  memo.set(recipeId, res);
  return res;
}

export type ProductEconomics = {
  priceTtc: Decimal | null;
  priceHt: Decimal | null;
  vatRate: Decimal;
  foodCost: Decimal;
  packagingCost: Decimal;
  commission: Decimal;
  variableCost: Decimal;
  fullCost: Decimal;
  grossMargin: Decimal | null; // prix HT − (matière + emballage)
  contributionMargin: Decimal | null; // prix HT − coût complet variable
  foodCostPct: Decimal | null;
  recommendedPriceTtc: Decimal;
  breakEvenUnits: Decimal | null; // unités / mois pour couvrir les charges fixes avec ce seul produit
  complete: boolean;
  missing: string[];
};

export function productEconomics(cost: RecipeCost, recipe: CatRecipe, p: CostParams, overrides?: { priceTtc?: Decimal.Value }): ProductEconomics {
  const vatRate = D(recipe.saleVatRate ?? p.defaultSaleVatRate);
  const priceTtcRaw = overrides?.priceTtc ?? recipe.salePriceTtc;
  const priceTtc = priceTtcRaw === null || priceTtcRaw === undefined ? null : D(priceTtcRaw);
  // En franchise, aucune TVA n'est facturée : le prix encaissé est le revenu.
  const priceHt = priceTtc === null ? null : p.vatRegime === "franchise" ? priceTtc : priceTtc.div(D(1).plus(vatRate.div(100)));
  const commission = priceTtc === null ? D(0) : priceTtc.mul(D(p.paymentCommissionPct).div(100));
  const variableCost = D(recipe.extraVariableCost);
  const fullCost = cost.foodCost.plus(cost.packagingCost).plus(commission).plus(variableCost);
  const grossMargin = priceHt === null ? null : priceHt.minus(cost.totalCost);
  const contributionMargin = priceHt === null ? null : priceHt.minus(fullCost);
  const foodCostPct = priceHt && priceHt.gt(0) ? cost.foodCost.div(priceHt) : null;
  const target = D(p.targetFoodCostPct).div(100);
  const recHt = target.gt(0) ? cost.foodCost.div(target) : D(0);
  const recommendedPriceTtc = p.vatRegime === "franchise" ? recHt : recHt.mul(D(1).plus(vatRate.div(100)));
  const fixed = D(p.monthlyFixedCosts);
  const breakEvenUnits = contributionMargin && contributionMargin.gt(0) ? fixed.div(contributionMargin).ceil() : null;
  const missing = [...cost.missing];
  if (priceTtc === null) missing.push("Prix de vente à compléter");
  return { priceTtc, priceHt, vatRate, foodCost: cost.foodCost, packagingCost: cost.packagingCost, commission, variableCost, fullCost, grossMargin, contributionMargin, foodCostPct, recommendedPriceTtc, breakEvenUnits, complete: missing.length === 0, missing };
}

/* ---------------- Besoins de production ---------------- */

export type Requirement = {
  ingredientId: string;
  name: string;
  baseUnit: BaseUnit;
  isPreparation: boolean;
  isPackaging: boolean;
  category: string;
  /** Quantité nette demandée par les recettes (ex. 3,5 kg de poulet cuit). */
  netQty: Decimal;
  /** Quantité brute à prélever en stock (rendements & pertes). */
  grossQty: Decimal;
  available: Decimal;
  /** Manquant après utilisation du stock (pour les préparations : à produire). */
  missing: Decimal;
  unitCost: Decimal | null;
  cost: Decimal | null;
  unknownQtyIn: string[]; // recettes où la quantité est à compléter
};

export type PrepToProduce = { recipeId: string; name: string; outputIngredientId: string; quantity: Decimal; batches: Decimal | null; baseUnit: BaseUnit };

export type PlanResult = {
  requirements: Requirement[];
  toProduce: PrepToProduce[];
  shopping: Requirement[];
  totalCost: Decimal;
  revenueTtc: Decimal;
  revenueHt: Decimal;
  margin: Decimal;
  /** Faux si un coût est inconnu : le coût total est alors un minimum et la marge n'est pas affichée. */
  costComplete: boolean;
  warnings: string[];
};

/**
 * Explose une demande de produits finis en besoins d'articles.
 * - Les préparations stockées sont d'abord prises dans le stock disponible ;
 *   seul le manquant est "à produire" et explosé en matières premières.
 * - Le stock disponible passé en paramètre est le stock UTILISABLE (physique − réservations).
 */
export function planProduction(cat: Catalog, demand: { recipeId: string; quantity: number }[], available: Map<string, Decimal.Value>, p: CostParams): PlanResult {
  const req = new Map<string, Requirement>();
  const warnings: string[] = [];
  const memo = new Map<string, RecipeCost>();
  const remainingStock = new Map<string, Decimal>([...available].map(([k, v]) => [k, D(v)]));
  const toProduce = new Map<string, PrepToProduce>();

  const add = (ingId: string, net: Decimal | null, gross: Decimal | null, fromRecipe: string) => {
    const ing = cat.ingredients.get(ingId)!;
    let r = req.get(ingId);
    if (!r) {
      let uc: Decimal | null = null;
      if (ing.isPreparation) { const prep = cat.prepByOutput.get(ingId); uc = prep ? costRecipe(cat, prep.id, p, memo).costPerOutputUnit : null; }
      else uc = effectiveUnit(ing, p);
      r = { ingredientId: ingId, name: ing.name, baseUnit: ing.baseUnit, isPreparation: ing.isPreparation, isPackaging: ing.isPackaging, category: ing.category, netQty: D(0), grossQty: D(0), available: D(available.get(ingId) ?? 0), missing: D(0), unitCost: uc, cost: null, unknownQtyIn: [] };
      req.set(ingId, r);
    }
    if (net === null || gross === null) { if (!r.unknownQtyIn.includes(fromRecipe)) r.unknownQtyIn.push(fromRecipe); return D(0); }
    r.netQty = r.netQty.plus(net);
    r.grossQty = r.grossQty.plus(gross);
    return gross;
  };

  const consumeLines = (recipe: CatRecipe, multiplier: Decimal, depth: number) => {
    if (depth > 10) throw new Error("Imbrication de sous-recettes trop profonde.");
    for (const l of recipe.lines) {
      if (!l.ingredientId) continue;
      const ing = cat.ingredients.get(l.ingredientId);
      if (!ing) continue;
      if (l.quantity === null || l.quantity === undefined) { add(ing.id, null, null, recipe.name); continue; }
      const net = D(l.quantity).mul(multiplier);
      const gross = ing.isPreparation ? net : grossFromNet(net, ing.yieldRatio, ing.lossRatio);
      add(ing.id, net, gross, recipe.name);
      // Utilise le stock d'abord ; le manquant d'une préparation est à produire puis explosé.
      const stock = remainingStock.get(ing.id) ?? D(0);
      const used = Decimal.min(stock, gross);
      remainingStock.set(ing.id, stock.minus(used));
      const short = gross.minus(used);
      if (short.gt(0) && ing.isPreparation) {
        const prep = cat.prepByOutput.get(ing.id);
        if (!prep) { warnings.push(`${ing.name} : aucune recette de préparation liée.`); continue; }
        const tp = toProduce.get(prep.id) ?? { recipeId: prep.id, name: prep.name, outputIngredientId: ing.id, quantity: D(0), batches: null, baseUnit: ing.baseUnit };
        tp.quantity = tp.quantity.plus(short);
        toProduce.set(prep.id, tp);
        if (!prep.batchYieldQty || D(prep.batchYieldQty).lte(0)) {
          warnings.push(`${prep.name} : rendement du lot non mesuré — impossible de calculer les matières premières.`);
          continue;
        }
        consumeLines(prep, short.div(prep.batchYieldQty), depth + 1);
      }
    }
  };

  let revenueTtc = D(0), revenueHt = D(0);
  for (const d of demand) {
    if (!d.quantity || d.quantity <= 0) continue;
    const recipe = cat.recipes.get(d.recipeId);
    if (!recipe) continue;
    consumeLines(recipe, D(d.quantity), 0);
    if (recipe.salePriceTtc) {
      const ttc = D(recipe.salePriceTtc).mul(d.quantity);
      const vat = D(recipe.saleVatRate ?? p.defaultSaleVatRate);
      revenueTtc = revenueTtc.plus(ttc);
      revenueHt = revenueHt.plus(p.vatRegime === "franchise" ? ttc : ttc.div(D(1).plus(vat.div(100))));
    } else warnings.push(`${recipe.name} : prix de vente à compléter (CA potentiel incomplet).`);
  }

  for (const tp of toProduce.values()) {
    const prep = cat.recipes.get(tp.recipeId)!;
    tp.batches = prep.batchYieldQty && D(prep.batchYieldQty).gt(0) ? tp.quantity.div(prep.batchYieldQty) : null;
  }

  // Coût = coût théorique des besoins de premier niveau (les préparations portent le coût de leurs composants).
  let totalCost = D(0);
  const requirements = [...req.values()];
  for (const r of requirements) {
    r.missing = Decimal.max(0, r.grossQty.minus(r.available));
    r.cost = r.unitCost === null ? null : r.grossQty.mul(r.unitCost);
    if (r.unknownQtyIn.length) warnings.push(`${r.name} : quantité à compléter dans ${r.unknownQtyIn.join(", ")}.`);
    if (r.unitCost === null) warnings.push(`${r.name} : coût inconnu (prix ou rendement à compléter).`);
  }
  // Coût total = coût de revient théorique des produits demandés (les préparations portent le coût de leurs composants).
  let costComplete = true;
  for (const d of demand) {
    const recipe = cat.recipes.get(d.recipeId);
    if (!recipe || !d.quantity) continue;
    const rc = costRecipe(cat, recipe.id, p, memo);
    if (!rc.complete) costComplete = false;
    if (!recipe.salePriceTtc) costComplete = false;
    totalCost = totalCost.plus(rc.totalCost.mul(d.quantity));
  }

  const shopping = requirements.filter((r) => !r.isPreparation && r.missing.gt(0));
  requirements.sort((a, b) => Number(a.isPreparation) - Number(b.isPreparation) || a.category.localeCompare(b.category) || a.name.localeCompare(b.name));
  return { requirements, toProduce: [...toProduce.values()], shopping, totalCost, revenueTtc, revenueHt, margin: revenueHt.minus(totalCost), costComplete, warnings: [...new Set(warnings)] };
}

function effectiveUnit(ing: CatIngredient, p: Pick<CostParams, "vatRegime">): Decimal | null {
  if (ing.unitCostHt === null) return null;
  return p.vatRegime === "franchise" && ing.vatRate ? D(ing.unitCostHt).mul(D(1).plus(D(ing.vatRate).div(100))) : D(ing.unitCostHt);
}

/** Combien de portions d'un produit peut-on réaliser avec le stock (préparations converties en matières si besoin) ? */
export function maxProducible(cat: Catalog, recipeId: string, available: Map<string, Decimal.Value>, p: CostParams, cap = 1000): number {
  let lo = 0, hi = cap;
  const ok = (n: number) => {
    if (n === 0) return true;
    const plan = planProduction(cat, [{ recipeId, quantity: n }], available, p);
    if (plan.requirements.some((r) => r.unknownQtyIn.length)) return false;
    if (plan.warnings.some((w) => w.includes("rendement du lot non mesuré"))) return false;
    return plan.requirements.every((r) => r.isPreparation || r.missing.lte(0));
  };
  while (lo < hi) { const mid = Math.ceil((lo + hi) / 2); if (ok(mid)) lo = mid; else hi = mid - 1; }
  return lo;
}
