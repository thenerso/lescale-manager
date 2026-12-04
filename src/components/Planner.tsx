"use client";
import { useEffect, useMemo, useState, useTransition } from "react";
import Decimal from "decimal.js";
import { Minus, Plus, Printer, Save, Lock, Unlock, ChefHat, TriangleAlert, ShoppingCart } from "lucide-react";
import { computePlanAction, savePlanAction, releasePlanAction, produceAction, type PlanView } from "@/app/(app)/production/actions";

type Product = { id: string; name: string; category: string; price: string | null };
type Prep = { id: string; name: string; batchYieldQty: string | null };
type SavedPlan = { id: string; name: string; serviceDate: string | null; status: string; lines: { recipeId: string; quantity: number }[] };
const CAT: Record<string, string> = { salee: "Galettes salées", sucree: "Crêpes sucrées", boisson: "Boissons", supplement: "Suppléments", menu: "Menus", autre: "Autres" };

const eur = (v: string | Decimal | null | undefined) => (v === null || v === undefined ? "—" : new Decimal(v).toNumber().toLocaleString("fr-BE", { style: "currency", currency: "EUR" }));
function qty(v: string, base: string) {
  const d = new Decimal(v);
  if (base === "pc") return `${d.toDecimalPlaces(2).toNumber().toLocaleString("fr-BE")} pc`;
  if (d.abs().gte(1000)) return `${d.div(1000).toDecimalPlaces(3).toNumber().toLocaleString("fr-BE")} ${base === "g" ? "kg" : "L"}`;
  return `${d.toDecimalPlaces(1).toNumber().toLocaleString("fr-BE")} ${base}`;
}
const uuid = () => (globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`);

export function Planner({ products, preps, plans, initialPlanId, produceRecipeId, recent }: { products: Product[]; preps: Prep[]; plans: SavedPlan[]; initialPlanId?: string; produceRecipeId?: string; recent: { id: string; name: string; qty: string; cost: string; at: string }[] }) {
  const initial = plans.find((p) => p.id === initialPlanId);
  const [planId, setPlanId] = useState<string | undefined>(initial?.id);
  const [name, setName] = useState(initial?.name ?? "");
  const [date, setDate] = useState(initial?.serviceDate ?? "");
  const [q, setQ] = useState<Record<string, number>>(() => Object.fromEntries((initial?.lines ?? []).map((l) => [l.recipeId, l.quantity])));
  const [plan, setPlan] = useState<PlanView>();
  const [msg, setMsg] = useState<{ ok?: string; error?: string }>();
  const [pending, start] = useTransition();

  const demand = useMemo(() => Object.entries(q).filter(([, n]) => n > 0).map(([recipeId, quantity]) => ({ recipeId, quantity })), [q]);
  useEffect(() => {
    if (!demand.length) { setPlan(undefined); return; }
    const t = setTimeout(() => computePlanAction(demand, planId).then((r) => (r.error ? setMsg({ error: r.error }) : setPlan(r.plan))), 250);
    return () => clearTimeout(t);
  }, [demand, planId]);

  const bump = (id: string, d: number) => setQ((x) => ({ ...x, [id]: Math.max(0, (x[id] ?? 0) + d) }));
  const load = (p: SavedPlan) => { setPlanId(p.id); setName(p.name); setDate(p.serviceDate ?? ""); setQ(Object.fromEntries(p.lines.map((l) => [l.recipeId, l.quantity]))); setMsg(undefined); };
  const save = (reserve: boolean) => start(async () => { const r = await savePlanAction({ id: planId, name, serviceDate: date || null, lines: demand, reserve }); setMsg(r); if (r.id) setPlanId(r.id); });
  const current = plans.find((p) => p.id === planId);
  const cats = [...new Set(products.map((p) => p.category))];
  const total = demand.reduce((a, d) => a + d.quantity, 0);
  const direct = plan?.requirements.filter((r) => !r.isPackaging) ?? [];
  const packaging = plan?.requirements.filter((r) => r.isPackaging) ?? [];

  return (
    <div className="grid gap-6 xl:grid-cols-[400px_1fr] [&>*]:min-w-0">
      <div className="no-print space-y-6">
        <div className="card p-5">
          <div className="grid gap-3 sm:grid-cols-[1fr_150px]">
            <div><label className="label">Service</label><input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Marché de samedi" /></div>
            <div><label className="label">Date</label><input type="date" className="input" value={date} onChange={(e) => setDate(e.target.value)} /></div>
          </div>
          {cats.map((c) => (
            <div key={c} className="mt-5">
              <div className="mb-2 text-[11px] font-bold uppercase tracking-[0.16em] text-ink-3">{CAT[c] ?? c}</div>
              <ul className="space-y-1.5">{products.filter((p) => p.category === c).map((p) => (
                <li key={p.id} className="flex items-center gap-2 rounded-xl border border-line-2 bg-bg/40 p-1.5 pl-3">
                  <span className="min-w-0 flex-1 truncate font-medium" title={p.name}>{p.name}</span>
                  <button aria-label="Moins" onClick={() => bump(p.id, -1)} className="grid size-11 place-items-center rounded-lg bg-surface-2 active:scale-95"><Minus className="size-4" /></button>
                  <input inputMode="numeric" value={q[p.id] ?? 0} onChange={(e) => setQ((x) => ({ ...x, [p.id]: Math.max(0, parseInt(e.target.value || "0", 10) || 0) }))} className="num h-11 w-14 rounded-lg border border-line bg-surface text-center font-display text-lg" />
                  <button aria-label="Plus" onClick={() => bump(p.id, 1)} className="grid size-11 place-items-center rounded-lg bg-brand text-brand-ink active:scale-95"><Plus className="size-4" /></button>
                </li>))}</ul>
            </div>))}
          <div className="mt-6 grid grid-cols-2 gap-2">
            <button onClick={() => save(false)} disabled={pending || !demand.length} className="btn btn-ghost"><Save className="size-4" />Enregistrer</button>
            <button onClick={() => save(true)} disabled={pending || !demand.length} className="btn btn-primary"><Lock className="size-4" />Réserver le stock</button>
            {current?.status === "reserved" && <button onClick={() => start(async () => setMsg(await releasePlanAction(current.id)))} className="btn btn-ghost col-span-2"><Unlock className="size-4" />Libérer les réservations</button>}
          </div>
          {msg?.error && <p className="mt-3 rounded-xl bg-bad-bg px-3 py-2 text-sm text-bad">{msg.error}</p>}
          {msg?.ok && <p className="mt-3 rounded-xl bg-good-bg px-3 py-2 text-sm text-good">{msg.ok}</p>}
        </div>
        <ProducePanel preps={preps} initial={produceRecipeId} suggestions={plan?.toProduce ?? []} />
        {plans.length > 0 && <div className="card p-5"><div className="mb-3 font-display text-lg">Services enregistrés</div><ul className="space-y-1">{plans.map((p) => (
          <li key={p.id}><button onClick={() => load(p)} className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm hover:bg-surface-2 ${p.id === planId ? "bg-surface-2" : ""}`}><span>{p.name}<span className="ml-2 text-ink-3">{p.serviceDate ? new Date(p.serviceDate).toLocaleDateString("fr-BE") : ""}</span></span>{p.status === "reserved" && <span className="chip chip-good">réservé</span>}</button></li>))}</ul></div>}
        {recent.length > 0 && <div className="card p-5"><div className="mb-3 font-display text-lg">Dernières productions</div><ul className="space-y-1.5 text-sm">{recent.map((r) => <li key={r.id} className="flex justify-between"><span>{r.name}</span><span className="text-ink-3">{new Date(r.at).toLocaleDateString("fr-BE")} · {eur(r.cost)}</span></li>)}</ul></div>}
      </div>

      <div className="space-y-6">
        {!plan ? <div className="card grid min-h-80 place-items-center p-10 text-center"><div><ChefHat className="mx-auto size-10 text-accent" strokeWidth={1.5} /><div className="mt-4 font-display text-xl">Composez votre service</div><p className="mt-1 text-sm text-ink-2">Ajoutez des produits : les besoins se calculent instantanément.</p></div></div> : <>
          <div className="hidden print:block"><div className="font-display text-2xl">L&rsquo;ESCALE — Fiche de production</div><div className="text-sm">{name || "Service"} {date && `· ${new Date(date).toLocaleDateString("fr-BE")}`} · {demand.map((d) => `${d.quantity} ${products.find((p) => p.id === d.recipeId)?.name}`).join(", ")}</div></div>
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <K label="Portions" v={String(total)} /><K label="CA potentiel TTC" v={eur(plan.revenueTtc)} /><K label={plan.costComplete ? "Coût de production" : "Coût connu (partiel)"} v={eur(plan.totalCost)} warn={!plan.costComplete} /><K label="Marge potentielle HT" v={plan.costComplete ? eur(plan.margin) : "Non calculable"} good={plan.costComplete} hint={plan.costComplete ? undefined : "coûts incomplets"} />
          </div>
          {plan.warnings.length > 0 && <div className="rounded-2xl border border-warn/30 bg-warn-bg p-4 text-sm text-warn"><div className="mb-1 flex items-center gap-2 font-bold"><TriangleAlert className="size-4" />Calcul partiel — données à compléter</div><ul className="list-disc space-y-0.5 pl-5">{plan.warnings.map((w) => <li key={w}>{w}</li>)}</ul></div>}
          <div className="no-print flex justify-end"><button onClick={() => window.print()} className="btn btn-ghost"><Printer className="size-4" />Imprimer la fiche de production</button></div>

          <Block title="J-1 · Préparations à produire" hint="Après déduction du stock de préparations déjà disponible.">
            {plan.toProduce.length ? <table className="table"><thead><tr><th>Préparation</th><th className="text-right">Quantité</th><th className="text-right">Lots</th></tr></thead><tbody>{plan.toProduce.map((t) => <tr key={t.recipeId}><td className="font-semibold">{t.name}</td><td className="num text-right">{qty(t.quantity, t.baseUnit)}</td><td className="num text-right">{t.batches ? new Decimal(t.batches).toDecimalPlaces(2).toNumber().toLocaleString("fr-BE") : <span className="chip chip-warn">rendement ?</span>}</td></tr>)}</tbody></table> : <p className="p-5 text-sm text-ink-3">Le stock de préparations suffit.</p>}
          </Block>

          <Block title="Besoins par article" hint="Net = quantité dans l'assiette · Brut = à sortir du stock (rendements et pertes inclus).">
            <div className="overflow-x-auto"><table className="table"><thead><tr><th>Article</th><th className="text-right">Net</th><th className="text-right">Brut</th><th className="text-right">Disponible</th><th className="text-right">Manquant</th><th className="text-right">Coût</th></tr></thead>
              <tbody>{direct.map((r) => { const miss = new Decimal(r.missing).gt(0); return (
                <tr key={r.ingredientId}><td className="font-medium">{r.name}{r.isPreparation && <span className="chip chip-muted ml-2">prépa</span>}{r.unknown.length > 0 && <span className="chip chip-warn ml-2">qté ?</span>}</td>
                  <td className="num text-right">{qty(r.netQty, r.baseUnit)}</td><td className="num text-right">{qty(r.grossQty, r.baseUnit)}</td><td className="num text-right text-ink-2">{qty(r.available, r.baseUnit)}</td>
                  <td className={`num text-right font-semibold ${miss ? (r.isPreparation ? "text-warn" : "text-bad") : "text-good"}`}>{miss ? qty(r.missing, r.baseUnit) : "✓"}</td><td className="num text-right">{eur(r.cost)}</td></tr>); })}</tbody></table></div>
          </Block>

          <div className="grid gap-6 lg:grid-cols-2">
            <Block title="J-2 · Liste de courses" icon={<ShoppingCart className="size-4" />}>
              {plan.requirements.filter((r) => !r.isPreparation && new Decimal(r.missing).gt(0)).length ? <ul className="divide-y divide-line-2">{plan.requirements.filter((r) => !r.isPreparation && new Decimal(r.missing).gt(0)).map((r) => <li key={r.ingredientId} className="flex justify-between px-5 py-2.5 text-sm"><span><span className="mr-2 inline-block size-4 rounded border border-line align-middle" />{r.name}</span><span className="num font-semibold">{qty(r.missing, r.baseUnit)}</span></li>)}</ul> : <p className="p-5 text-sm text-ink-3">Rien à acheter : le stock couvre les besoins connus.</p>}
            </Block>
            <Block title="Emballages">
              {packaging.length ? <ul className="divide-y divide-line-2">{packaging.map((r) => <li key={r.ingredientId} className="flex justify-between px-5 py-2.5 text-sm"><span>{r.name}</span><span className="num">{qty(r.grossQty, r.baseUnit)}</span></li>)}</ul> : <p className="p-5 text-sm text-ink-3">Aucun emballage n&rsquo;est encore rattaché aux fiches techniques.</p>}
            </Block>
          </div>

          <Block title="Planning de préparation">
            <ol className="grid gap-px bg-line-2 sm:grid-cols-4">
              {[["J-2", "Commandes & approvisionnement", `${plan.requirements.filter((r) => !r.isPreparation && new Decimal(r.missing).gt(0)).length} article(s) à acheter`],
                ["J-1", "Préparation anticipée", `${plan.toProduce.length} préparation(s) à produire`],
                ["Jour J", "Préparation finale & chargement", `${direct.filter((r) => !r.isPreparation).length} article(s) à charger`],
                ["Après service", "Inventaire, pertes, nettoyage", "Inventaire rapide + pertes"]].map(([d, t, s]) => (
                <li key={d} className="bg-surface p-4"><div className="font-display text-lg text-accent">{d}</div><div className="mt-1 text-sm font-semibold">{t}</div><div className="mt-1 text-xs text-ink-3">{s}</div></li>))}
            </ol>
          </Block>
        </>}
      </div>
    </div>
  );
}

function K({ label, v, good, warn, hint }: { label: string; v: string; good?: boolean; warn?: boolean; hint?: string }) {
  return <div className="card p-4"><div className={`text-xs ${warn ? "text-warn" : "text-ink-3"}`}>{label}</div><div className={`num mt-1.5 font-display ${v.length > 12 ? "text-lg" : "text-2xl"} ${good ? "text-good" : warn ? "text-warn" : ""}`}>{v}</div>{hint && <div className="text-xs text-warn">{hint}</div>}</div>;
}
function Block({ title, hint, icon, children }: { title: string; hint?: string; icon?: React.ReactNode; children: React.ReactNode }) {
  return <section className="card overflow-hidden break-inside-avoid"><div className="border-b border-line px-5 py-3.5"><h2 className="flex items-center gap-2 font-display text-lg">{icon}{title}</h2>{hint && <p className="text-xs text-ink-3">{hint}</p>}</div>{children}</section>;
}

function ProducePanel({ preps, initial, suggestions }: { preps: Prep[]; initial?: string; suggestions: PlanView["toProduce"] }) {
  const [recipeId, setRecipeId] = useState(initial ?? "");
  const [batches, setBatches] = useState("1");
  const [expiry, setExpiry] = useState("");
  const [clientId, setClientId] = useState(uuid);
  const [msg, setMsg] = useState<{ ok?: string; error?: string }>();
  const [pending, start] = useTransition();
  const sel = preps.find((p) => p.id === recipeId);
  const sug = suggestions.find((s) => s.recipeId === recipeId);
  return (
    <div id="produire" className="card p-5">
      <div className="font-display text-lg">Produire un lot</div>
      <p className="mt-1 text-xs text-ink-3">Consomme les ingrédients en FEFO et crée un lot de préparation en stock, valorisé au coût réel.</p>
      <div className="mt-4 space-y-3">
        <select className="select" value={recipeId} onChange={(e) => { setRecipeId(e.target.value); setMsg(undefined); }}><option value="">Préparation…</option>{preps.map((p) => <option key={p.id} value={p.id}>{p.name}{!p.batchYieldQty ? " (rendement ?)" : ""}</option>)}</select>
        <div className="grid grid-cols-2 gap-2"><div><label className="label">Nombre de lots</label><input className="input" inputMode="decimal" value={batches} onChange={(e) => setBatches(e.target.value)} /></div><div><label className="label">DLC du lot</label><input type="date" className="input" value={expiry} onChange={(e) => setExpiry(e.target.value)} /></div></div>
        {sug?.batches && <button className="text-xs text-accent underline" onClick={() => setBatches(new Decimal(sug.batches!).toDecimalPlaces(2, Decimal.ROUND_UP).toString())}>Suggestion du plan : {new Decimal(sug.batches).toDecimalPlaces(2).toString()} lot(s)</button>}
        {sel && !sel.batchYieldQty && <p className="text-xs text-warn">Mesurez d&rsquo;abord le rendement de ce lot dans la fiche technique.</p>}
        <button disabled={pending || !recipeId || !sel?.batchYieldQty} onClick={() => start(async () => { const r = await produceAction({ clientId, recipeId, batches, expiryDate: expiry }); setMsg(r); if (r.ok) setClientId(uuid()); })} className="btn btn-primary btn-lg w-full"><ChefHat className="size-5" />{pending ? "Production…" : "Valider la production"}</button>
        {msg?.error && <p className="rounded-xl bg-bad-bg px-3 py-2 text-sm text-bad">{msg.error}</p>}
        {msg?.ok && <p className="rounded-xl bg-good-bg px-3 py-2 text-sm text-good">{msg.ok}</p>}
      </div>
    </div>
  );
}
