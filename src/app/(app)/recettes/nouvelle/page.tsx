import { requireCtx } from "@/server/auth";
import { db } from "@/db";
import { loadIngredients } from "@/server/catalog";
import { PageHeader } from "@/components/ui";
import { RecipeEditor } from "@/components/RecipeEditor";

export default async function NewRecipe({ searchParams }: { searchParams: Promise<{ kind?: string }> }) {
  const ctx = await requireCtx("recipes.edit");
  const kind = (await searchParams).kind === "preparation" ? "preparation" : "product";
  const ings = await loadIngredients(db, ctx.companyId);
  return (<>
    <PageHeader eyebrow="Fiches techniques" title={kind === "product" ? "Nouveau produit" : "Nouvelle préparation"} subtitle={kind === "preparation" ? "Une préparation devient un article de stock : elle est produite par lots puis utilisée dans les produits." : undefined} />
    <RecipeEditor initial={{ kind, name: "", category: kind === "product" ? "salee" : null, saleVatRate: "6", outputBaseUnit: "g", lines: [] }} options={ings.map((i) => ({ id: i.id, name: i.name, baseUnit: i.baseUnit, isPreparation: i.isPreparation, category: i.category }))} />
  </>);
}
