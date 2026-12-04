/**
 * Gestion des stocks — toutes les modifications passent par des mouvements traçables.
 * Le stock d'un lot = somme de ses mouvements. Sorties en FEFO (date limite la plus proche d'abord).
 */
import { sql, eq, and, inArray } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import type { DbOrTx, Tx } from "@/db";
import { db as defaultDb } from "@/db";
import { lots, stockMovements, stockReservations, ingredients, ingredientPrices, storageLocations } from "@/db/schema";
import { D, Decimal, s } from "@/lib/decimal";
import { toBase, unitCost, type AnyUnit, type BaseUnit } from "@/lib/units";
import { audit, BusinessError, type Ctx } from "./context";

type MovementType = (typeof stockMovements.$inferInsert)["type"];

export class StockShortageError extends BusinessError {
  constructor(public shortages: { ingredientId: string; name: string; requested: string; available: string }[]) {
    super(`Stock insuffisant : ${shortages.map((s) => s.name).join(", ")}. Aucun stock négatif n'est autorisé : enregistrez une réception ou une correction d'inventaire.`, shortages);
  }
}

export type LotBalance = { lotId: string; ingredientId: string; locationId: string; lotNumber: string | null; expiryDate: string | null; unitCostHt: string; receivedAt: Date; balance: Decimal };

/** Soldes des lots (> 0) triés FEFO. `lock` verrouille les lots (FOR UPDATE) dans une transaction. */
export async function lotBalances(tx: DbOrTx, establishmentId: string, ingredientIds?: string[], lock = false): Promise<LotBalance[]> {
  if (ingredientIds && ingredientIds.length === 0) return [];
  if (lock && ingredientIds) {
    await tx.execute(sql`select l.id from lots l join storage_locations sl on sl.id = l.location_id
      where sl.establishment_id = ${establishmentId} and l.ingredient_id in ${ingredientIds} for update of l`);
  }
  const rows = await tx.execute(sql`
    select l.id, l.ingredient_id, l.location_id, l.lot_number, l.expiry_date, l.unit_cost_ht, l.received_at, coalesce(sum(m.quantity),0) as balance
    from lots l join storage_locations sl on sl.id = l.location_id
    left join stock_movements m on m.lot_id = l.id
    where sl.establishment_id = ${establishmentId} ${ingredientIds ? sql`and l.ingredient_id in ${ingredientIds}` : sql``}
    group by l.id
    having coalesce(sum(m.quantity),0) > 0
    order by l.expiry_date asc nulls last, l.received_at asc, l.id asc`);
  return (rows as unknown as Record<string, unknown>[]).map((r) => ({
    lotId: r.id as string, ingredientId: r.ingredient_id as string, locationId: r.location_id as string, lotNumber: r.lot_number as string | null,
    expiryDate: r.expiry_date ? String(r.expiry_date).slice(0, 10) : null, unitCostHt: String(r.unit_cost_ht), receivedAt: new Date(r.received_at as string), balance: D(r.balance as string),
  }));
}

export async function activeReservations(tx: DbOrTx, establishmentId: string): Promise<Map<string, Decimal>> {
  const rows = await tx.select({ ingredientId: stockReservations.ingredientId, q: sql<string>`sum(${stockReservations.quantity})` })
    .from(stockReservations).where(and(eq(stockReservations.establishmentId, establishmentId), eq(stockReservations.status, "active")))
    .groupBy(stockReservations.ingredientId);
  return new Map(rows.map((r) => [r.ingredientId, D(r.q)]));
}

export type StockSummary = { ingredientId: string; physical: Decimal; reserved: Decimal; usable: Decimal; value: Decimal; nextExpiry: string | null; lots: LotBalance[] };

export async function stockSummary(tx: DbOrTx, establishmentId: string): Promise<Map<string, StockSummary>> {
  const [balances, reservations] = await Promise.all([lotBalances(tx, establishmentId), activeReservations(tx, establishmentId)]);
  const map = new Map<string, StockSummary>();
  for (const b of balances) {
    const s = map.get(b.ingredientId) ?? { ingredientId: b.ingredientId, physical: D(0), reserved: D(0), usable: D(0), value: D(0), nextExpiry: null, lots: [] };
    s.physical = s.physical.plus(b.balance);
    s.value = s.value.plus(b.balance.mul(b.unitCostHt));
    if (b.expiryDate && (!s.nextExpiry || b.expiryDate < s.nextExpiry)) s.nextExpiry = b.expiryDate;
    s.lots.push(b);
    map.set(b.ingredientId, s);
  }
  for (const [ingId, r] of reservations) {
    const s = map.get(ingId) ?? { ingredientId: ingId, physical: D(0), reserved: D(0), usable: D(0), value: D(0), nextExpiry: null, lots: [] };
    s.reserved = r; map.set(ingId, s);
  }
  for (const s of map.values()) s.usable = Decimal.max(0, s.physical.minus(s.reserved));
  return map;
}

export async function defaultLocation(tx: DbOrTx, establishmentId: string): Promise<string> {
  const [l] = await tx.select().from(storageLocations).where(eq(storageLocations.establishmentId, establishmentId)).limit(1);
  if (l) return l.id;
  const [n] = await tx.insert(storageLocations).values({ establishmentId, name: "Réserve principale", kind: "sec" }).returning();
  return n.id;
}

/* ---------------- Réception (achat) ---------------- */
export type ReceptionInput = {
  clientId?: string;
  ingredientId: string;
  quantity: Decimal.Value; // dans `unit`
  unit: AnyUnit;
  priceHt?: Decimal.Value | null; // prix total HT payé pour cette quantité
  vatRate?: Decimal.Value | null;
  supplierId?: string | null;
  locationId?: string | null;
  lotNumber?: string | null;
  expiryDate?: string | null;
};

export async function receive(ctx: Ctx, input: ReceptionInput, db: typeof defaultDb = defaultDb) {
  const clientId = input.clientId ?? randomUUID();
  return db.transaction(async (tx) => {
    const existing = await tx.select().from(stockMovements).where(eq(stockMovements.clientId, clientId));
    if (existing.length) return { lotId: existing[0].lotId, duplicate: true };

    const [ing] = await tx.select().from(ingredients).where(and(eq(ingredients.id, input.ingredientId), eq(ingredients.companyId, ctx.companyId)));
    if (!ing) throw new BusinessError("Ingrédient introuvable.");
    const qty = toBase(input.quantity, input.unit, ing.baseUnit as BaseUnit);
    if (qty.lte(0)) throw new BusinessError("La quantité reçue doit être positive.");

    let uc: Decimal;
    if (input.priceHt !== null && input.priceHt !== undefined && input.priceHt !== "") {
      uc = unitCost(input.priceHt, input.quantity, input.unit, ing.baseUnit as BaseUnit);
      const vat = input.vatRate ?? "6";
      await tx.insert(ingredientPrices).values({ ingredientId: ing.id, supplierId: input.supplierId ?? null, priceHt: s(input.priceHt), vatRate: s(vat), purchaseQty: s(input.quantity), purchaseUnit: input.unit, unitCostHt: s(uc), source: "réception", createdBy: ctx.userId });
    } else {
      const [last] = await tx.select().from(ingredientPrices).where(eq(ingredientPrices.ingredientId, ing.id)).orderBy(sql`effective_at desc`).limit(1);
      uc = last ? D(last.unitCostHt) : D(0);
    }
    const locationId = input.locationId || (await defaultLocation(tx, ctx.establishmentId));
    const [lot] = await tx.insert(lots).values({ ingredientId: ing.id, locationId, lotNumber: input.lotNumber || null, expiryDate: input.expiryDate || null, unitCostHt: s(uc), supplierId: input.supplierId ?? null }).returning();
    await tx.insert(stockMovements).values({ clientId, establishmentId: ctx.establishmentId, lotId: lot.id, ingredientId: ing.id, type: "reception", quantity: s(qty), unitCostHt: s(uc), userId: ctx.userId, reason: "Réception de marchandises" });
    await audit(tx, ctx, "stock", lot.id, "reception", undefined, { ingredient: ing.name, quantity: qty.toString(), unitCostHt: uc.toString() });
    return { lotId: lot.id, duplicate: false };
  });
}

/* ---------------- Sorties FEFO ---------------- */
export type Consumption = { ingredientId: string; quantity: Decimal };
export type ConsumeOptions = { type: MovementType; refType?: string; refId?: string; reason?: string; partial?: boolean; respectReservations?: { refType: string; refId: string } | false };

/**
 * Prélève en FEFO dans une transaction. Refuse tout stock négatif (StockShortageError)
 * sauf `partial: true` qui prélève le disponible et renvoie le manquant (ventes en rush).
 */
export async function consumeFefo(tx: Tx, ctx: Ctx, items: Consumption[], opts: ConsumeOptions) {
  const merged = new Map<string, Decimal>();
  for (const it of items) if (D(it.quantity).gt(0)) merged.set(it.ingredientId, (merged.get(it.ingredientId) ?? D(0)).plus(it.quantity));
  const ids = [...merged.keys()];
  const balances = await lotBalances(tx, ctx.establishmentId, ids, true);
  const names = new Map((ids.length ? await tx.select({ id: ingredients.id, name: ingredients.name }).from(ingredients).where(inArray(ingredients.id, ids)) : []).map((r) => [r.id, r.name]));

  const shortages: { ingredientId: string; name: string; requested: string; available: string }[] = [];
  for (const [ingId, need] of merged) {
    const avail = balances.filter((b) => b.ingredientId === ingId).reduce((a, b) => a.plus(b.balance), D(0));
    if (avail.lt(need)) shortages.push({ ingredientId: ingId, name: names.get(ingId) ?? ingId, requested: need.toString(), available: avail.toString() });
  }
  if (shortages.length && !opts.partial) throw new StockShortageError(shortages);

  let totalCost = D(0);
  const missing: Consumption[] = [];
  for (const [ingId, need] of merged) {
    let rest = need;
    for (const b of balances.filter((x) => x.ingredientId === ingId)) {
      if (rest.lte(0)) break;
      const take = Decimal.min(rest, b.balance);
      await tx.insert(stockMovements).values({ clientId: randomUUID(), establishmentId: ctx.establishmentId, lotId: b.lotId, ingredientId: ingId, type: opts.type, quantity: s(take.neg()), unitCostHt: b.unitCostHt, reason: opts.reason ?? null, refType: opts.refType ?? null, refId: opts.refId ?? null, userId: ctx.userId });
      totalCost = totalCost.plus(take.mul(b.unitCostHt));
      rest = rest.minus(take);
    }
    if (rest.gt(0)) missing.push({ ingredientId: ingId, quantity: rest });
  }
  return { totalCost, missing };
}

/* ---------------- Pertes ---------------- */
export async function recordLoss(ctx: Ctx, input: { ingredientId: string; quantity: Decimal.Value; unit: AnyUnit; reason: string; lotId?: string | null }, db: typeof defaultDb = defaultDb) {
  if (!input.reason?.trim()) throw new BusinessError("Le motif de la perte est obligatoire.");
  return db.transaction(async (tx) => {
    const [ing] = await tx.select().from(ingredients).where(eq(ingredients.id, input.ingredientId));
    const qty = toBase(input.quantity, input.unit, ing.baseUnit as BaseUnit);
    if (input.lotId) {
      const [b] = (await lotBalances(tx, ctx.establishmentId, [ing.id], true)).filter((x) => x.lotId === input.lotId);
      if (!b || b.balance.lt(qty)) throw new StockShortageError([{ ingredientId: ing.id, name: ing.name, requested: qty.toString(), available: b?.balance.toString() ?? "0" }]);
      await tx.insert(stockMovements).values({ clientId: randomUUID(), establishmentId: ctx.establishmentId, lotId: b.lotId, ingredientId: ing.id, type: "loss", quantity: s(qty.neg()), unitCostHt: b.unitCostHt, reason: input.reason, userId: ctx.userId });
      await audit(tx, ctx, "stock", ing.id, "loss", undefined, { quantity: qty.toString(), reason: input.reason, lot: b.lotId });
      return { cost: qty.mul(b.unitCostHt) };
    }
    const r = await consumeFefo(tx, ctx, [{ ingredientId: ing.id, quantity: qty }], { type: "loss", reason: input.reason });
    await audit(tx, ctx, "stock", ing.id, "loss", undefined, { quantity: qty.toString(), reason: input.reason });
    return { cost: r.totalCost };
  });
}

/* ---------------- Inventaire / correction ---------------- */
/** Aligne le stock physique sur la quantité comptée par un mouvement d'ajustement tracé. */
export async function adjustToCount(tx: Tx, ctx: Ctx, ingredientId: string, countedBase: Decimal, reason: string) {
  if (countedBase.lt(0)) throw new BusinessError("Une quantité comptée ne peut pas être négative.");
  const balances = await lotBalances(tx, ctx.establishmentId, [ingredientId], true);
  const physical = balances.reduce((a, b) => a.plus(b.balance), D(0));
  const diff = countedBase.minus(physical);
  if (diff.isZero()) return diff;
  if (diff.lt(0)) {
    // Retire d'abord sur les lots les plus anciens (FEFO).
    await consumeFefo(tx, ctx, [{ ingredientId, quantity: diff.neg() }], { type: "inventory_adjust", reason });
  } else {
    const last = balances[balances.length - 1];
    const [lp] = await tx.select().from(ingredientPrices).where(eq(ingredientPrices.ingredientId, ingredientId)).orderBy(sql`effective_at desc`).limit(1);
    const uc = last?.unitCostHt ?? lp?.unitCostHt ?? "0";
    const locationId = last?.locationId ?? (await defaultLocation(tx, ctx.establishmentId));
    const [lot] = await tx.insert(lots).values({ ingredientId, locationId, unitCostHt: uc, lotNumber: "AJUST-INVENTAIRE" }).returning();
    await tx.insert(stockMovements).values({ clientId: randomUUID(), establishmentId: ctx.establishmentId, lotId: lot.id, ingredientId, type: "inventory_adjust", quantity: s(diff), unitCostHt: uc, reason, userId: ctx.userId });
  }
  await audit(tx, ctx, "stock", ingredientId, "inventory_adjust", { physical: physical.toString() }, { counted: countedBase.toString(), reason });
  return diff;
}

/* ---------------- Réservations ---------------- */
export async function reserve(tx: Tx, ctx: Ctx, refType: string, refId: string, items: Consumption[], label: string, forDate?: string | null) {
  await tx.update(stockReservations).set({ status: "released" }).where(and(eq(stockReservations.refType, refType), eq(stockReservations.refId, refId), eq(stockReservations.status, "active")));
  const rows = items.filter((i) => D(i.quantity).gt(0)).map((i) => ({ establishmentId: ctx.establishmentId, ingredientId: i.ingredientId, quantity: s(i.quantity), refType, refId, label, forDate: forDate ?? null }));
  if (rows.length) await tx.insert(stockReservations).values(rows);
  await audit(tx, ctx, "reservation", refId, "reserve", undefined, { refType, count: rows.length });
}

export async function releaseReservations(tx: Tx, ctx: Ctx, refType: string, refId: string, status: "released" | "consumed" = "released") {
  await tx.update(stockReservations).set({ status }).where(and(eq(stockReservations.refType, refType), eq(stockReservations.refId, refId), eq(stockReservations.status, "active")));
  await audit(tx, ctx, "reservation", refId, status);
}

export async function movementHistory(tx: DbOrTx, establishmentId: string, limit = 100, ingredientId?: string) {
  const rows = await tx.execute(sql`
    select m.*, i.name as ingredient_name, i.base_unit, u.name as user_name, l.lot_number, l.expiry_date
    from stock_movements m join ingredients i on i.id = m.ingredient_id join lots l on l.id = m.lot_id
    left join users u on u.id = m.user_id
    where m.establishment_id = ${establishmentId} ${ingredientId ? sql`and m.ingredient_id = ${ingredientId}` : sql``}
    order by m.occurred_at desc limit ${limit}`);
  return rows as unknown as Record<string, unknown>[];
}
