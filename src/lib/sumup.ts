/** Conversion des transactions SumUp (API v2.1 « transactions/history ») vers les lignes stockées. Fonctions pures, testées. */
import { D } from "./decimal";

export type SumupItem = {
  id?: string; transaction_id?: string; transaction_code?: string;
  amount?: number | string; refunded_amount?: number | string; currency?: string; timestamp?: string;
  status?: string; type?: string; payment_type?: string; entry_mode?: string; card_type?: string; product_summary?: string;
};
export type SumupLink = { rel?: string; href?: string };

export type SumupRow = {
  sumupId: string; transactionCode: string | null; amount: string; refundedAmount: string; netAmount: string; currency: string;
  status: string; type: string; paymentType: string | null; entryMode: string | null; cardType: string | null; summary: string | null; paidAt: Date;
};

const dec = (v: unknown) => { try { const d = D(String(v ?? 0)); return d.isFinite() ? d : null; } catch { return null; } };

/**
 * Montant réellement encaissé. Seules les lignes de type PAYMENT comptent : un remboursement est déjà
 * porté par `refunded_amount` du paiement d'origine, le compter aussi comme ligne négative le déduirait deux fois.
 */
export function netAmount(status: string, type: string, amount: string, refunded: string): string {
  if (type !== "PAYMENT") return "0";
  const a = D(amount), r = D(refunded);
  if (status === "SUCCESSFUL") return a.minus(r).clampedTo(0, a).toString();
  if (status === "REFUNDED") return r.gt(0) ? a.minus(r).clampedTo(0, a).toString() : "0";
  return "0";
}

/** Renvoie null pour une ligne inexploitable (sans identifiant, sans date ou sans montant valide). */
export function mapTransaction(it: SumupItem): SumupRow | null {
  const sumupId = String(it.id ?? it.transaction_id ?? "").trim();
  const paidAt = new Date(it.timestamp ?? "");
  const a = dec(it.amount), r = dec(it.refunded_amount);
  if (!sumupId || Number.isNaN(paidAt.getTime()) || !a || !r || a.lt(0)) return null;
  const status = String(it.status ?? "UNKNOWN").toUpperCase();
  const type = String(it.type ?? "PAYMENT").toUpperCase();
  const amount = a.toDecimalPlaces(4).toString(), refundedAmount = r.abs().toDecimalPlaces(4).toString();
  const txt = (v?: string) => (v && v.trim() ? v.trim().slice(0, 200) : null);
  return {
    sumupId, transactionCode: txt(it.transaction_code), amount, refundedAmount, netAmount: netAmount(status, type, amount, refundedAmount),
    currency: txt(it.currency) ?? "EUR", status, type, paymentType: txt(it.payment_type)?.toUpperCase() ?? null,
    entryMode: txt(it.entry_mode), cardType: txt(it.card_type)?.toUpperCase() ?? null, summary: txt(it.product_summary), paidAt,
  };
}

/** Paramètres de la page suivante (lien `rel: "next"` fourni par SumUp), ou null s'il n'y en a plus. */
export function nextQuery(links?: SumupLink[]): string | null {
  const href = links?.find((l) => l.rel === "next")?.href?.trim();
  if (!href) return null;
  return href.includes("?") ? href.slice(href.indexOf("?") + 1) : href;
}

const PAYMENT: Record<string, string> = { POS: "Carte (terminal)", CASH: "Espèces", ECOM: "En ligne", MOTO: "Saisie manuelle", RECURRING: "Récurrent", APM: "Autre moyen", BALANCE: "Solde SumUp", DIRECT_DEBIT: "Prélèvement" };
export const paymentLabel = (t: string | null) => (t ? PAYMENT[t] ?? t : "Non précisé");
const CARD: Record<string, string> = { VISA: "Visa", VISA_ELECTRON: "Visa Electron", VISA_VPAY: "V Pay", MASTERCARD: "Mastercard", MAESTRO: "Maestro", AMEX: "American Express", BANCONTACT: "Bancontact", UNKNOWN: "Carte" };
export const cardLabel = (t: string | null) => (t ? CARD[t] ?? t.charAt(0) + t.slice(1).toLowerCase().replace(/_/g, " ") : null);
export const STATUS: Record<string, { label: string; chip: string }> = {
  SUCCESSFUL: { label: "Encaissé", chip: "chip-good" }, REFUNDED: { label: "Remboursé", chip: "chip-warn" }, PENDING: { label: "En attente", chip: "chip-muted" },
  FAILED: { label: "Échoué", chip: "chip-bad" }, CANCELLED: { label: "Annulé", chip: "chip-muted" },
};
