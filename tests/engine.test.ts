import { describe, it, expect } from "vitest";
import { D } from "@/lib/decimal";
import { unitCost, toBase, UnitError } from "@/lib/units";
import { buildCatalog, costRecipe, planProduction, productEconomics, grossFromNet, type CatIngredient, type CatRecipe, type CostParams } from "@/lib/engine";

const P: CostParams = { vatRegime: "assujetti", paymentCommissionPct: "1.69", targetFoodCostPct: "25", defaultSaleVatRate: "6", monthlyFixedCosts: "1000" };
const ing = (o: Partial<CatIngredient> & { id: string; name: string }): CatIngredient => ({ baseUnit: "g", category: "Frais", isPackaging: false, isPreparation: false, yieldRatio: "1", lossRatio: "0", unitCostHt: null, vatRate: "6", ...o });

describe("unités", () => {
  it("emmental 3 kg à 20,66 € → portion de 50 g", () => {
    const uc = unitCost("20.66", 3, "kg", "g");
    expect(uc.mul(50).toDecimalPlaces(4).toString()).toBe("0.3443");
  });
  it("refuse g ↔ ml", () => { expect(() => toBase(1, "l", "g")).toThrow(UnitError); });
  it("brut depuis net avec rendement 70 % et 5 % de perte", () => {
    expect(grossFromNet(700, "0.7", "0.05").toDecimalPlaces(2).toString()).toBe("1052.63");
  });
});

describe("Bangkok", () => {
  const ings = [
    ing({ id: "pate", name: "Pâte à galettes", baseUnit: "pc", isPreparation: true }),
    ing({ id: "sarrasin", name: "Farine de sarrasin", unitCostHt: "0.00324" }),
    ing({ id: "poulet", name: "Poulet pané cuit", isPreparation: true }),
    ing({ id: "pcru", name: "Aiguillettes de poulet", unitCostHt: "0.00942", yieldRatio: "0.8" }),
    ing({ id: "oignon", name: "Oignons rouges", unitCostHt: "0.002" }),
    ing({ id: "fromage", name: "Fromage râpé", unitCostHt: "0.009" }),
    ing({ id: "poivron", name: "Poivrons cuits", isPreparation: true }),
    ing({ id: "pcrus", name: "Poivrons", unitCostHt: "0.003" }),
    ing({ id: "boite", name: "Cornet", isPackaging: true, baseUnit: "pc", unitCostHt: "0.10" }),
  ];
  const recipes: CatRecipe[] = [
    { id: "r-pate", kind: "preparation", name: "Pâte", category: null, salePriceTtc: null, saleVatRate: null, batchYieldQty: "15", outputIngredientId: "pate", extraVariableCost: "0", lines: [{ ingredientId: "sarrasin", quantity: "1000" }] },
    { id: "r-poulet", kind: "preparation", name: "Poulet pané", category: null, salePriceTtc: null, saleVatRate: null, batchYieldQty: "1000", outputIngredientId: "poulet", extraVariableCost: "0", lines: [{ ingredientId: "pcru", quantity: "1000" }] },
    { id: "r-poivron", kind: "preparation", name: "Poivrons cuits", category: null, salePriceTtc: null, saleVatRate: null, batchYieldQty: null, outputIngredientId: "poivron", extraVariableCost: "0", lines: [{ ingredientId: "pcrus", quantity: "1000" }] },
    { id: "bkk", kind: "product", name: "Bangkok", category: "salee", salePriceTtc: "12.50", saleVatRate: "6", batchYieldQty: null, outputIngredientId: null, extraVariableCost: "0", lines: [
      { ingredientId: "pate", quantity: "1" }, { ingredientId: "poulet", quantity: "70" }, { ingredientId: "oignon", quantity: "20" },
      { ingredientId: "fromage", quantity: "50" }, { ingredientId: "poivron", quantity: "40" }, { ingredientId: "boite", quantity: "1" },
    ] },
  ];
  const cat = buildCatalog(ings, recipes);

  it("50 Bangkok → 3,5 kg poulet, 1 kg oignons, 2,5 kg fromage, 2 kg poivrons cuits", () => {
    const plan = planProduction(cat, [{ recipeId: "bkk", quantity: 50 }], new Map(), P);
    const q = (id: string) => plan.requirements.find((r) => r.ingredientId === id)!.netQty.toString();
    expect(q("poulet")).toBe("3500");
    expect(q("oignon")).toBe("1000");
    expect(q("fromage")).toBe("2500");
    expect(q("poivron")).toBe("2000");
    expect(q("pate")).toBe("50");
    // poulet cru : 3,5 kg cuits / lot 1000 g pour 1000 g cru×0,8 rendement → 4375 g bruts
    expect(plan.requirements.find((r) => r.ingredientId === "pcru")!.grossQty.toString()).toBe("4375");
    // poivrons : rendement de lot inconnu → signalé, pas inventé
    expect(plan.warnings.some((w) => w.includes("Poivrons cuits") && w.includes("rendement"))).toBe(true);
    expect(plan.requirements.find((r) => r.ingredientId === "pcrus")).toBeUndefined();
    // coût incomplet → jamais présenté comme complet (pas de marge gonflée)
    expect(plan.costComplete).toBe(false);
  });

  it("le stock de préparation réduit ce qu'il faut produire", () => {
    const plan = planProduction(cat, [{ recipeId: "bkk", quantity: 50 }], new Map([["poulet", D(1500)]]), P);
    expect(plan.toProduce.find((t) => t.recipeId === "r-poulet")!.quantity.toString()).toBe("2000");
  });

  it("food cost incomplet tant que les poivrons n'ont pas de rendement", () => {
    const c = costRecipe(cat, "bkk", P);
    expect(c.complete).toBe(false);
    expect(c.missing.join()).toMatch(/Poivrons cuits/);
    const e = productEconomics(c, recipes[3], P);
    expect(e.priceHt!.toDecimalPlaces(4).toString()).toBe("11.7925");
    expect(e.commission.toDecimalPlaces(4).toString()).toBe("0.2113");
  });

  it("régime franchise : TVA d'achat incluse dans le coût", () => {
    const a = costRecipe(cat, "r-pate", { vatRegime: "assujetti" });
    const f = costRecipe(cat, "r-pate", { vatRegime: "franchise" });
    expect(f.totalCost.div(a.totalCost).toString()).toBe("1.06");
  });
});
