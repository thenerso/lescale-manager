import { D, Decimal, num } from "./decimal";

export type BaseUnit = "g" | "ml" | "pc";
export type AnyUnit = "g" | "kg" | "ml" | "cl" | "l" | "pc";

const FACTORS: Record<AnyUnit, { base: BaseUnit; factor: number }> = {
  g: { base: "g", factor: 1 },
  kg: { base: "g", factor: 1000 },
  ml: { base: "ml", factor: 1 },
  cl: { base: "ml", factor: 10 },
  l: { base: "ml", factor: 1000 },
  pc: { base: "pc", factor: 1 },
};

export const UNITS = Object.keys(FACTORS) as AnyUnit[];
export const UNIT_LABEL: Record<AnyUnit, string> = { g: "g", kg: "kg", ml: "ml", cl: "cl", l: "L", pc: "pièce(s)" };

export class UnitError extends Error {}

export function baseOf(unit: AnyUnit): BaseUnit {
  const f = FACTORS[unit];
  if (!f) throw new UnitError(`Unité inconnue : ${unit}`);
  return f.base;
}

/** Convertit une quantité vers l'unité de base de l'article. Refuse g↔ml (pas de densité implicite). */
export function toBase(quantity: Decimal.Value, unit: AnyUnit, base: BaseUnit): Decimal {
  const f = FACTORS[unit];
  if (!f) throw new UnitError(`Unité inconnue : ${unit}`);
  if (f.base !== base) throw new UnitError(`Conversion impossible de ${unit} vers ${base} (unités incompatibles).`);
  return D(quantity).mul(f.factor);
}

export function fromBase(quantity: Decimal.Value, unit: AnyUnit, base: BaseUnit): Decimal {
  return D(quantity).div(toBase(1, unit, base));
}

/** Prix HT par unité de base : 20,66 € / 3 kg → 0,0068867 €/g */
export function unitCost(priceHt: Decimal.Value, purchaseQty: Decimal.Value, purchaseUnit: AnyUnit, base: BaseUnit): Decimal {
  const q = toBase(purchaseQty, purchaseUnit, base);
  if (q.lte(0)) throw new UnitError("La quantité achetée doit être positive.");
  return D(priceHt).div(q);
}

/** Affichage lisible : 3500 g → « 3,5 kg », 250 ml → « 250 ml » */
export function human(quantity: Decimal.Value | null | undefined, base: BaseUnit): string {
  if (quantity === null || quantity === undefined) return "—";
  const q = D(quantity);
  if (base === "pc") return `${num(q, 2)} pc`;
  if (q.abs().gte(1000)) return `${num(q.div(1000), 3)} ${base === "g" ? "kg" : "L"}`;
  return `${num(q, 1)} ${base}`;
}

export function perUnitLabel(base: BaseUnit): string {
  return base === "g" ? "kg" : base === "ml" ? "L" : "pièce";
}
/** Coût par kg / L / pièce pour l'affichage. */
export function costPerDisplayUnit(costPerBase: Decimal.Value, base: BaseUnit): Decimal {
  return base === "pc" ? D(costPerBase) : D(costPerBase).mul(1000);
}
