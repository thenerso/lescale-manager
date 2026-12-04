import { BusinessError } from "./context";
import { UnitError } from "@/lib/units";

/** Transforme les erreurs en messages compréhensibles pour l'utilisateur (sans fuite technique). */
export async function safe(fn: () => Promise<string | void>): Promise<{ ok?: string; error?: string }> {
  try { const ok = await fn(); return { ok: ok || "Enregistré." }; }
  catch (e) {
    if (e instanceof BusinessError || e instanceof UnitError) return { error: e.message };
    const msg = e instanceof Error ? e.message : String(e);
    if (msg.includes("NEXT_REDIRECT")) throw e;
    if (/duplicate key|unique/i.test(msg)) return { error: "Cet élément existe déjà (nom en double)." };
    if (/autorisation|Session/.test(msg)) return { error: msg };
    console.error(e);
    return { error: "Une erreur inattendue est survenue. Rien n'a été modifié." };
  }
}
export const str = (f: FormData, k: string) => { const v = f.get(k); return v === null ? "" : String(v).trim(); };
export const optNum = (f: FormData, k: string) => { const v = str(f, k).replace(",", "."); return v === "" ? null : v; };
