import { requireCtx } from "@/server/auth";
import { db } from "@/db";
import { suppliers } from "@/db/schema";
import { eq } from "drizzle-orm";
import { PageHeader } from "@/components/ui";
import { ActionForm } from "@/components/ActionForm";
import { IngredientFields } from "@/components/IngredientFields";
import { createIngredient } from "../actions";

export default async function NewIngredient() {
  const ctx = await requireCtx("ingredients.edit");
  const sups = await db.select({ id: suppliers.id, name: suppliers.name }).from(suppliers).where(eq(suppliers.companyId, ctx.companyId));
  return (<>
    <PageHeader eyebrow="Ingrédients" title="Nouvel ingrédient" subtitle="Le prix est facultatif : il pourra être saisi plus tard ou à la réception." />
    <ActionForm action={createIngredient} className="card max-w-3xl p-6" submit="Créer l'ingrédient" reset={false}><IngredientFields suppliers={sups} withPrice /></ActionForm>
  </>);
}
