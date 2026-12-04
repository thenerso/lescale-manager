"use client";
import { useMemo, useState, useTransition } from "react";
import Decimal from "decimal.js";
import { inventoryAction } from "@/app/(app)/stocks/actions";

type Item = { id: string; name: string; category: string; baseUnit: string; expected: string };
const disp = (b: string) => (b === "g" ? "kg" : b === "ml" ? "l" : "pc");
const show = (v: string, b: string) => { const d = new Decimal(v); return (b === "pc" ? d : d.div(1000)).toDecimalPlaces(3).toNumber().toLocaleString("fr-BE"); };

export function InventoryForm({ items }: { items: Item[] }) {
  const [counts, setCounts] = useState<Record<string, string>>({});
  const [q, setQ] = useState("");
  const [msg, setMsg] = useState<{ ok?: string; error?: string }>();
  const [pending, start] = useTransition();
  const list = useMemo(() => items.filter((i) => i.name.toLowerCase().includes(q.toLowerCase())), [items, q]);
  const cats = [...new Set(list.map((i) => i.category))];
  const filled = Object.values(counts).filter((v) => v.trim() !== "").length;
  const submit = () => start(async () => {
    const r = await inventoryAction(Object.entries(counts).map(([ingredientId, counted]) => ({ ingredientId, counted, unit: disp(items.find((i) => i.id === ingredientId)!.baseUnit) as "kg" })));
    setMsg(r); if (r.ok) setCounts({});
  });
  return (
    <div className="space-y-5">
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Rechercher un article…" className="input max-w-md" />
      {cats.map((c) => (
        <div key={c} className="card overflow-hidden">
          <div className="border-b border-line bg-surface-2/60 px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-ink-2">{c}</div>
          <ul className="divide-y divide-line-2">{list.filter((i) => i.category === c).map((i) => {
            const v = counts[i.id] ?? "";
            let diff: Decimal | null = null;
            try { if (v.trim()) diff = new Decimal(v.replace(",", ".")).mul(i.baseUnit === "pc" ? 1 : 1000).minus(i.expected); } catch {}
            return (
              <li key={i.id} className="flex items-center gap-3 px-5 py-3">
                <div className="min-w-0 flex-1"><div className="truncate font-medium">{i.name}</div><div className="text-xs text-ink-3">Théorique : {show(i.expected, i.baseUnit)} {disp(i.baseUnit)}{diff && !diff.isZero() && <span className={`ml-2 font-semibold ${diff.gt(0) ? "text-good" : "text-bad"}`}>écart {diff.gt(0) ? "+" : ""}{show(diff.toString(), i.baseUnit)}</span>}</div></div>
                <div className="relative w-32"><input inputMode="decimal" value={v} onChange={(e) => setCounts((x) => ({ ...x, [i.id]: e.target.value }))} className="input h-12 pr-9 text-right text-lg" />
                  <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-ink-3">{disp(i.baseUnit)}</span></div>
              </li>);
          })}</ul>
        </div>))}
      <div className="no-print sticky bottom-20 z-20 flex flex-wrap items-center gap-3 lg:bottom-4">
        <button onClick={submit} disabled={pending || !filled} className="btn btn-primary btn-lg shadow-card">{pending ? "Validation…" : `Valider l'inventaire (${filled})`}</button>
        {msg?.error && <span className="rounded-xl bg-bad-bg px-3 py-2 text-sm text-bad">{msg.error}</span>}
        {msg?.ok && <span className="rounded-xl bg-good-bg px-3 py-2 text-sm text-good">{msg.ok}</span>}
      </div>
    </div>
  );
}
