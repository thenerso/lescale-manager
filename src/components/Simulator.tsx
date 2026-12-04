"use client";
import { useState } from "react";
import Decimal from "decimal.js";

const fmt = (d: Decimal) => d.toNumber().toLocaleString("fr-BE", { style: "currency", currency: "EUR" });
const pc = (d: Decimal) => `${d.mul(100).toDecimalPlaces(1).toNumber().toLocaleString("fr-BE")} %`;

/** Simulateur instantané (aucune donnée n'est modifiée). */
export function Simulator(p: { foodCost: string; packaging: string; variable: string; priceTtc: string; vatRate: string; commissionPct: string; franchise: boolean; targetPct: string }) {
  const [price, setPrice] = useState(p.priceTtc);
  const [matter, setMatter] = useState("0");
  const [qtyFactor, setQtyFactor] = useState("100");
  const [units, setUnits] = useState("300");
  const n = (v: string, d = "0") => { try { return new Decimal(v.replace(",", ".") || d); } catch { return new Decimal(d); } };
  const food = new Decimal(p.foodCost).mul(n(matter).div(100).plus(1)).mul(n(qtyFactor, "100").div(100));
  const ttc = n(price);
  const ht = p.franchise ? ttc : ttc.div(new Decimal(p.vatRate).div(100).plus(1));
  const commission = ttc.mul(new Decimal(p.commissionPct).div(100));
  const full = food.plus(p.packaging).plus(commission).plus(p.variable);
  const margin = ht.minus(full);
  const fcp = ht.gt(0) ? food.div(ht) : new Decimal(0);
  const monthly = margin.mul(n(units));
  return (
    <section className="card overflow-hidden rise">
      <div className="border-b border-line px-5 py-4"><h2 className="font-display text-lg">Simulateur</h2><p className="text-xs text-ink-3">Testez un prix ou une hausse des matières. Rien n&rsquo;est enregistré.</p></div>
      <div className="grid grid-cols-2 gap-3 p-5">
        <div><label className="label">Prix TTC (€)</label><input className="input" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} /></div>
        <div><label className="label">Variation matières (%)</label><input className="input" inputMode="decimal" value={matter} onChange={(e) => setMatter(e.target.value)} /></div>
        <div><label className="label">Quantités (% de la fiche)</label><input className="input" inputMode="decimal" value={qtyFactor} onChange={(e) => setQtyFactor(e.target.value)} /></div>
        <div><label className="label">Ventes / mois</label><input className="input" inputMode="numeric" value={units} onChange={(e) => setUnits(e.target.value)} /></div>
      </div>
      <div className="grid grid-cols-2 gap-px border-t border-line bg-line-2 text-center">
        {[["Food cost", pc(fcp), fcp.gt(new Decimal(p.targetPct).div(100)) ? "text-bad" : "text-good"], ["Marge / portion", fmt(margin), margin.gt(0) ? "text-good" : "text-bad"], ["Coût matière", fmt(food), ""], ["Marge mensuelle", fmt(monthly), monthly.gt(0) ? "text-good" : "text-bad"]].map(([k, v, c]) => (
          <div key={k} className="bg-surface p-4"><div className="text-xs text-ink-3">{k}</div><div className={`num mt-1 font-display text-xl ${c}`}>{v}</div></div>))}
      </div>
    </section>
  );
}
