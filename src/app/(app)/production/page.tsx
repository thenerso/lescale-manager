import { desc, eq, inArray } from "drizzle-orm";
import { requireCtx } from "@/server/auth";
import { db } from "@/db";
import { productionPlans, productionPlanLines, productions, recipes } from "@/db/schema";
import { loadRecipes } from "@/server/catalog";
import { PageHeader } from "@/components/ui";
import { Planner } from "@/components/Planner";

export const metadata = { title: "Production" };
export default async function ProductionPage({ searchParams }: { searchParams: Promise<{ plan?: string; produce?: string }> }) {
  const ctx = await requireCtx("production.view");
  const sp = await searchParams;
  const [recs, plans, recent] = await Promise.all([
    loadRecipes(db, ctx.companyId),
    db.select().from(productionPlans).where(eq(productionPlans.establishmentId, ctx.establishmentId)).orderBy(desc(productionPlans.createdAt)).limit(20),
    db.select({ p: productions, name: recipes.name }).from(productions).innerJoin(recipes, eq(recipes.id, productions.recipeId)).where(eq(productions.establishmentId, ctx.establishmentId)).orderBy(desc(productions.producedAt)).limit(8),
  ]);
  const lines = plans.length ? await db.select().from(productionPlanLines).where(inArray(productionPlanLines.planId, plans.map((p) => p.id))) : [];
  const products = recs.filter((r) => r.kind === "product").map((r) => ({ id: r.id, name: r.name, category: r.category ?? "autre", price: r.salePriceTtc }));
  const preps = recs.filter((r) => r.kind === "preparation").map((r) => ({ id: r.id, name: r.name, batchYieldQty: r.batchYieldQty }));
  const savedPlans = plans.map((p) => ({ id: p.id, name: p.name, serviceDate: p.serviceDate, status: p.status, lines: lines.filter((l) => l.planId === p.id).map((l) => ({ recipeId: l.recipeId, quantity: l.quantity })) }));
  return (<>
    <PageHeader eyebrow="Cuisine" title="Production" subtitle="Indiquez le nombre de produits à servir : l'application calcule les préparations, les matières premières brutes (rendements compris), le manquant et la liste de courses." />
    <Planner products={products} preps={preps} plans={savedPlans} initialPlanId={sp.plan} produceRecipeId={sp.produce}
      recent={recent.map((r) => ({ id: r.p.id, name: r.name, qty: r.p.outputQty, cost: r.p.totalCostHt, at: r.p.producedAt.toISOString() }))} />
  </>);
}
