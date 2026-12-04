"use server";
import { revalidatePath } from "next/cache";
import { actionCtx } from "@/server/auth";
import { saveRecipe, type RecipeInput } from "@/server/operations";
import { safe } from "@/server/safe";

export async function saveRecipeAction(input: RecipeInput): Promise<{ ok?: string; error?: string; id?: string }> {
  let id: string | undefined;
  const r = await safe(async () => {
    const ctx = await actionCtx("recipes.edit");
    id = await saveRecipe(ctx, input);
    return input.id ? "Fiche enregistrée — nouvelle version créée, coûts actualisés." : "Fiche créée.";
  });
  revalidatePath("/recettes"); revalidatePath("/food-cost"); if (id) revalidatePath(`/recettes/${id}`);
  return { ...r, id };
}
