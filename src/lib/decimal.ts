import Decimal from "decimal.js";

Decimal.set({ precision: 28, rounding: Decimal.ROUND_HALF_UP });

export { Decimal };
export type Num = Decimal.Value | null | undefined;

export const D = (v: Num): Decimal => new Decimal(v ?? 0);
export const isSet = (v: unknown): boolean => v !== null && v !== undefined && v !== "";

/** Format monétaire belge : 1 234,56 € */
export function eur(v: Num, digits = 2): string {
  if (!isSet(v)) return "—";
  return new Intl.NumberFormat("fr-BE", { style: "currency", currency: "EUR", minimumFractionDigits: digits, maximumFractionDigits: digits })
    .format(D(v).toDecimalPlaces(digits).toNumber());
}

export function pct(v: Num, digits = 1): string {
  if (!isSet(v)) return "—";
  return `${D(v).mul(100).toDecimalPlaces(digits).toNumber().toLocaleString("fr-BE")} %`;
}

export function num(v: Num, digits = 2): string {
  if (!isSet(v)) return "—";
  return D(v).toDecimalPlaces(digits).toNumber().toLocaleString("fr-BE");
}

/** Chaîne propre pour stockage `numeric`. */
export const s = (v: Decimal | number | string) => D(v).toString();
