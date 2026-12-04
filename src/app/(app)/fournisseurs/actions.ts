"use server";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { suppliers } from "@/db/schema";
import { actionCtx } from "@/server/auth";
import { audit, BusinessError } from "@/server/context";
import { safe, str, optNum } from "@/server/safe";
import type { ActionResult } from "@/components/ActionForm";

export async function createSupplier(_: ActionResult, f: FormData): Promise<ActionResult> {
  const r = await safe(async () => {
    const ctx = await actionCtx("suppliers.edit");
    const name = str(f, "name"); if (!name) throw new BusinessError("Le nom est obligatoire.");
    const v = { companyId: ctx.companyId, name, contactName: str(f, "contactName") || null, email: str(f, "email") || null, phone: str(f, "phone") || null, website: str(f, "website") || null, address: str(f, "address") || null, deliveryFee: optNum(f, "deliveryFee"), minimumOrder: optNum(f, "minimumOrder"), leadTimeDays: optNum(f, "leadTimeDays") ? Number(optNum(f, "leadTimeDays")) : null, certifications: str(f, "certifications") || null, notes: str(f, "notes") || null };
    await db.transaction(async (tx) => { const [s] = await tx.insert(suppliers).values(v).returning(); await audit(tx, ctx, "supplier", s.id, "create", undefined, v); });
    return "Fournisseur ajouté.";
  });
  revalidatePath("/fournisseurs"); return r;
}
