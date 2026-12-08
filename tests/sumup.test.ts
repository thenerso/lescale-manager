import { describe, it, expect } from "vitest";
import { mapTransaction, netAmount, nextQuery } from "@/lib/sumup";

describe("SumUp — montant encaissé", () => {
  it("paiement réussi : montant complet", () => { expect(netAmount("SUCCESSFUL", "PAYMENT", "12.5", "0")).toBe("12.5"); });
  it("remboursement partiel déduit", () => { expect(netAmount("SUCCESSFUL", "PAYMENT", "20", "5.5")).toBe("14.5"); });
  it("remboursé en totalité, même sans montant remboursé indiqué", () => {
    expect(netAmount("REFUNDED", "PAYMENT", "20", "20")).toBe("0");
    expect(netAmount("REFUNDED", "PAYMENT", "20", "0")).toBe("0");
  });
  it("échec, annulation, attente : rien n'est encaissé", () => {
    for (const s of ["FAILED", "CANCELLED", "PENDING", "UNKNOWN"]) expect(netAmount(s, "PAYMENT", "9", "0")).toBe("0");
  });
  it("une ligne de remboursement ne compte pas une seconde fois", () => { expect(netAmount("SUCCESSFUL", "REFUND", "5", "0")).toBe("0"); });
  it("jamais négatif", () => { expect(netAmount("SUCCESSFUL", "PAYMENT", "5", "8")).toBe("0"); });
});

describe("SumUp — conversion d'une transaction", () => {
  const item = { id: "a1", transaction_code: "TEENSK4W2K", amount: 10.1, currency: "EUR", timestamp: "2026-12-05T11:32:10.000Z", status: "SUCCESSFUL", payment_type: "POS", type: "PAYMENT", card_type: "VISA", entry_mode: "contactless", refunded_amount: 0 };
  it("reprend les champs sans erreur d'arrondi", () => {
    const r = mapTransaction(item)!;
    expect(r).toMatchObject({ sumupId: "a1", amount: "10.1", netAmount: "10.1", refundedAmount: "0", status: "SUCCESSFUL", paymentType: "POS", cardType: "VISA", currency: "EUR" });
    expect(r.paidAt.toISOString()).toBe("2026-12-05T11:32:10.000Z");
  });
  it("ignore une ligne sans identifiant, sans date ou sans montant", () => {
    expect(mapTransaction({ ...item, id: undefined })).toBeNull();
    expect(mapTransaction({ ...item, timestamp: "n/a" })).toBeNull();
    expect(mapTransaction({ ...item, amount: "abc" })).toBeNull();
  });
  it("accepte transaction_id à défaut de id, et un type absent", () => {
    expect(mapTransaction({ ...item, id: undefined, transaction_id: "t9", type: undefined })).toMatchObject({ sumupId: "t9", type: "PAYMENT", netAmount: "10.1" });
  });
});

describe("SumUp — pagination", () => {
  it("suit le lien « next »", () => {
    expect(nextQuery([{ rel: "next", href: "limit=100&oldest_ref=abc&order=ascending" }])).toBe("limit=100&oldest_ref=abc&order=ascending");
    expect(nextQuery([{ rel: "next", href: "/v2.1/merchants/M/transactions/history?limit=100&oldest_ref=abc" }])).toBe("limit=100&oldest_ref=abc");
  });
  it("s'arrête sans lien", () => { expect(nextQuery([])).toBeNull(); expect(nextQuery(undefined)).toBeNull(); expect(nextQuery([{ rel: "prev", href: "x=1" }])).toBeNull(); });
});
