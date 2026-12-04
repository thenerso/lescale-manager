"use server";
import { revalidatePath } from "next/cache";
import { actionCtx } from "@/server/auth";
import { analyze, applyImport, type ImportLine } from "@/server/importer";

export async function analyzeAction(csv: string): Promise<{ lines?: ImportLine[]; error?: string }> {
  try { const ctx = await actionCtx("import.run"); if (csv.length > 2_000_000) return { error: "Fichier trop volumineux (2 Mo max)." }; return { lines: await analyze(ctx, csv) }; }
  catch (e) { return { error: e instanceof Error ? e.message : "Fichier illisible." }; }
}
export async function applyAction(csv: string, fileName: string) {
  try { const ctx = await actionCtx("import.run"); const r = await applyImport(ctx, csv, fileName); revalidatePath("/ingredients"); return { report: r }; }
  catch (e) { return { error: e instanceof Error ? e.message : "Import impossible : rien n'a été modifié." }; }
}
