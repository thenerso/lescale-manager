"use server";
import { revalidatePath } from "next/cache";
import { actionCtx } from "@/server/auth";
import { safe } from "@/server/safe";
import { syncSumup } from "@/server/sumup";
import type { ActionResult } from "@/components/ActionForm";

export async function syncNow(): Promise<ActionResult> {
  const r = await safe(async () => {
    const ctx = await actionCtx("dashboard.view");
    const { count } = await syncSumup(ctx.establishmentId);
    return count ? `Synchronisation terminée : ${count} paiement(s) reçu(s) ou mis à jour.` : "Synchronisation terminée : aucun nouveau paiement.";
  });
  revalidatePath("/", "layout"); return r;
}
