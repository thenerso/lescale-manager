/** Agrégations de lecture partagées par plusieurs écrans. */
import { db } from "@/db";
import { loadCatalog, loadSettings, costParams } from "./catalog";
import { costRecipe, productEconomics } from "@/lib/engine";
import type { Ctx } from "./context";

export async function productTable(ctx: Pick<Ctx, "companyId" | "establishmentId">) {
  const [cat, settings] = await Promise.all([loadCatalog(db, ctx.companyId), loadSettings(db, ctx)]);
  const params = costParams(settings);
  const memo = new Map();
  const rows = [...cat.recipes.values()].filter((r) => r.kind === "product").map((r) => {
    const cost = costRecipe(cat, r.id, params, memo);
    return { recipe: r, cost, eco: productEconomics(cost, r, params) };
  });
  const preps = [...cat.recipes.values()].filter((r) => r.kind === "preparation").map((r) => ({ recipe: r, cost: costRecipe(cat, r.id, params, memo) }));
  return { rows, preps, settings, params, cat };
}
