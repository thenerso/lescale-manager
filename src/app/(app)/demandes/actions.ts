"use server";
import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { opportunities } from "@/db/schema";
import { actionCtx } from "@/server/auth";
import { audit, BusinessError } from "@/server/context";
import { safe, str } from "@/server/safe";
import { KINDS, PROVINCES, STATUSES, isDate, safeUrl } from "@/lib/demandes";
import type { ActionResult } from "@/components/ActionForm";

const opt = (f: FormData, k: string, max = 2000) => { const v = str(f, k).slice(0, max); return v === "" ? null : v; };
const optDate = (f: FormData, k: string, label: string) => {
  const v = str(f, k); if (v === "") return null;
  if (!isDate(v)) throw new BusinessError(`${label} : date invalide.`);
  return v;
};

/** Suivi d'une demande : statut et notes personnelles. */
export async function updateDemande(id: string, _: ActionResult, f: FormData): Promise<ActionResult> {
  const r = await safe(async () => {
    const ctx = await actionCtx("dashboard.view");
    const status = str(f, "status");
    if (!STATUSES[status]) throw new BusinessError("Statut inconnu.");
    await db.transaction(async (tx) => {
      const [old] = await tx.select().from(opportunities).where(and(eq(opportunities.id, id), eq(opportunities.companyId, ctx.companyId)));
      if (!old) throw new BusinessError("Demande introuvable.");
      const v = { status, notes: opt(f, "notes") };
      await tx.update(opportunities).set({ ...v, updatedAt: new Date() }).where(eq(opportunities.id, id));
      if (old.status !== status) await audit(tx, ctx, "opportunity", id, "status", { status: old.status }, { status, title: old.title });
    });
    return "Suivi enregistré.";
  });
  revalidatePath("/demandes"); return r;
}

export async function createDemande(_: ActionResult, f: FormData): Promise<ActionResult> {
  const r = await safe(async () => {
    const ctx = await actionCtx("dashboard.view");
    const title = str(f, "title").slice(0, 200), kind = str(f, "kind"), province = str(f, "province");
    if (!title) throw new BusinessError("Le titre est obligatoire.");
    if (!KINDS[kind]) throw new BusinessError("Type inconnu.");
    if (province && !PROVINCES.includes(province)) throw new BusinessError("Province inconnue.");
    const url = str(f, "sourceUrl");
    if (url && !safeUrl(url)) throw new BusinessError("Le lien doit commencer par http:// ou https://.");
    const startsOn = optDate(f, "startsOn", "Début"), endsOn = optDate(f, "endsOn", "Fin"), deadline = optDate(f, "deadline", "Date limite");
    if (startsOn && endsOn && endsOn < startsOn) throw new BusinessError("La fin ne peut pas précéder le début.");
    await db.transaction(async (tx) => {
      const [o] = await tx.insert(opportunities).values({
        companyId: ctx.companyId, title, kind, province: province || null, organizer: opt(f, "organizer", 200), city: opt(f, "city", 120),
        startsOn, endsOn, deadline, details: opt(f, "details"), conditions: opt(f, "conditions"), contact: opt(f, "contact", 300), sourceUrl: url || null, origin: "manuel",
      }).returning();
      await audit(tx, ctx, "opportunity", o.id, "create", undefined, { title });
    });
    return "Demande ajoutée.";
  });
  revalidatePath("/demandes"); return r;
}
