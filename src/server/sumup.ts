/**
 * Import des paiements SumUp (lecture seule) : l'application interroge l'historique des transactions
 * et le recopie dans `sumup_transactions`. Rien n'est jamais écrit chez SumUp.
 *
 * Clé API : variable d'environnement SUMUP_API_KEY, ou 1re ligne du fichier donnees-locales/sumup-cle.txt
 * (2e ligne facultative : code marchand). La clé n'est ni stockée en base, ni exportée, ni affichée.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { establishments, sumupState, sumupTransactions } from "@/db/schema";
import { BusinessError } from "./context";
import { mapTransaction, nextQuery, type SumupItem, type SumupLink, type SumupRow } from "@/lib/sumup";

export const SUMUP_KEY_FILE = "donnees-locales/sumup-cle.txt";
const base = () => (process.env.SUMUP_API_BASE || "https://api.sumup.com").replace(/\/+$/, "");

export function sumupConfig() {
  let lines: string[] = [];
  try {
    lines = readFileSync(path.join(process.cwd(), "donnees-locales", "sumup-cle.txt"), "utf8").replace(/^﻿/, "")
      .split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith("#"));
  } catch { /* fichier absent : non configuré */ }
  return { key: process.env.SUMUP_API_KEY?.trim() || lines[0] || "", merchant: process.env.SUMUP_MERCHANT_CODE?.trim() || lines[1] || "" };
}

async function call<T>(key: string, pathAndQuery: string): Promise<T> {
  let res: Response;
  try {
    res = await fetch(base() + pathAndQuery, { headers: { Authorization: `Bearer ${key}`, Accept: "application/json" }, signal: AbortSignal.timeout(20000), cache: "no-store" });
  } catch { throw new BusinessError("SumUp est injoignable (connexion Internet coupée ?). Les paiements déjà importés restent affichés."); }
  if (res.status === 401 || res.status === 403) throw new BusinessError("SumUp a refusé la clé API. Vérifiez qu'il s'agit bien d'une clé secrète en cours de validité.");
  if (res.status === 404) throw new BusinessError("Compte marchand SumUp introuvable : vérifiez le code marchand.");
  if (res.status === 429) throw new BusinessError("SumUp limite temporairement les demandes. Réessayez dans quelques minutes.");
  if (!res.ok) throw new BusinessError(`SumUp a répondu par une erreur (${res.status}). Réessayez plus tard.`);
  try { return (await res.json()) as T; } catch { throw new BusinessError("Réponse SumUp illisible. Réessayez plus tard."); }
}

async function findMerchant(key: string): Promise<string> {
  const me = await call<{ merchant_profile?: { merchant_code?: string }; merchant_code?: string }>(key, "/v0.1/me");
  const code = me.merchant_profile?.merchant_code ?? me.merchant_code;
  if (!code) throw new BusinessError(`Code marchand SumUp introuvable automatiquement : ajoutez-le sur la 2e ligne du fichier ${SUMUP_KEY_FILE}.`);
  return code;
}

const UPDATED = ["transaction_code", "amount", "refunded_amount", "net_amount", "currency", "status", "type", "payment_type", "entry_mode", "card_type", "summary", "paid_at"] as const;
const updateSet = Object.fromEntries(UPDATED.map((c) => [c.replace(/_([a-z])/g, (_, l: string) => l.toUpperCase()), sql.raw(`excluded.${c}`)]));

async function saveState(establishmentId: string, v: Partial<typeof sumupState.$inferInsert>) {
  await db.insert(sumupState).values({ establishmentId, ...v }).onConflictDoUpdate({ target: sumupState.establishmentId, set: v });
}

export type SyncResult = { count: number };
async function run(establishmentId: string): Promise<SyncResult> {
  const { key, merchant: configured } = sumupConfig();
  if (!key) throw new BusinessError(`Aucune clé SumUp configurée (fichier ${SUMUP_KEY_FILE}).`);
  const started = new Date();
  const [state] = await db.select().from(sumupState).where(eq(sumupState.establishmentId, establishmentId));
  try {
    const merchant = configured || state?.merchantCode || (await findMerchant(key));
    const q = new URLSearchParams({ order: "ascending", limit: "100" });
    // Première fois : tout depuis le 1er janvier de l'année précédente. Ensuite : ce qui a changé (nouveaux paiements, remboursements).
    if (state?.lastOkAt) q.set("changes_since", new Date(state.lastOkAt.getTime() - 2 * 86400000).toISOString());
    else q.set("oldest_time", new Date(Date.UTC(started.getUTCFullYear() - 1, 0, 1)).toISOString());
    let query = q.toString(), count = 0;
    for (let page = 0; page < 500; page++) {
      const body = await call<{ items?: SumupItem[]; links?: SumupLink[] }>(key, `/v2.1/merchants/${encodeURIComponent(merchant)}/transactions/history?${query}`);
      const items = body.items ?? [];
      const rows = new Map<string, SumupRow>();
      for (const it of items) { const r = mapTransaction(it); if (r) rows.set(r.sumupId, r); }
      if (rows.size) {
        await db.insert(sumupTransactions).values([...rows.values()].map((r) => ({ ...r, establishmentId })))
          .onConflictDoUpdate({ target: sumupTransactions.sumupId, set: updateSet });
        count += rows.size;
      }
      const next = nextQuery(body.links);
      if (!items.length || !next || next === query) break;
      query = next;
    }
    await saveState(establishmentId, { merchantCode: merchant, lastSyncAt: started, lastOkAt: started, lastError: null, lastCount: count });
    return { count };
  } catch (e) {
    if (!(e instanceof BusinessError)) console.error("Synchronisation SumUp :", e);
    await saveState(establishmentId, { lastSyncAt: started, lastError: e instanceof BusinessError ? e.message : "Erreur inattendue pendant l'import." }).catch(() => {});
    throw e;
  }
}

const g = globalThis as unknown as { sumupRunning?: Promise<SyncResult> | null; sumupTimer?: boolean };

/** Une seule synchronisation à la fois : un second appel attend la première. */
export function syncSumup(establishmentId: string): Promise<SyncResult> {
  if (!g.sumupRunning) g.sumupRunning = run(establishmentId).finally(() => { g.sumupRunning = null; });
  return g.sumupRunning;
}

export async function sumupStatus(establishmentId: string) {
  const [state] = await db.select().from(sumupState).where(eq(sumupState.establishmentId, establishmentId));
  return { configured: Boolean(sumupConfig().key), state: state ?? null };
}

/** Import automatique toutes les 5 minutes tant que le site tourne (SumUp ne notifie pas les paiements sur terminal). */
export function startSumupAuto(everyMs = 5 * 60 * 1000) {
  if (g.sumupTimer) return;
  g.sumupTimer = true;
  const tick = async () => {
    try {
      if (!sumupConfig().key) return;
      const [e] = await db.select({ id: establishments.id }).from(establishments).where(eq(establishments.active, true)).orderBy(establishments.createdAt).limit(1);
      if (e) await syncSumup(e.id);
    } catch { /* l'erreur est enregistrée dans sumup_state et affichée sur la page Encaissements */ }
  };
  setTimeout(tick, 15000).unref?.();
  setInterval(tick, everyMs).unref?.();
}
