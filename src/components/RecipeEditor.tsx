"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { saveRecipeAction } from "@/app/(app)/recettes/actions";
import type { RecipeInput } from "@/server/operations";

type Opt = { id: string; name: string; baseUnit: string; isPreparation: boolean; category: string };
const unitLabel = (b: string) => (b === "pc" ? "pc" : b);

export function RecipeEditor({ initial, options, selfIngredientId }: { initial: RecipeInput; options: Opt[]; selfIngredientId?: string | null }) {
  const [r, setR] = useState<RecipeInput>(initial);
  const [msg, setMsg] = useState<{ ok?: string; error?: string }>();
  const [pending, start] = useTransition();
  const router = useRouter();
  const set = <K extends keyof RecipeInput>(k: K, v: RecipeInput[K]) => setR((x) => ({ ...x, [k]: v }));
  const setLine = (i: number, patch: Partial<RecipeInput["lines"][number]>) => set("lines", r.lines.map((l, j) => (j === i ? { ...l, ...patch } : l)));
  const opts = options.filter((o) => o.id !== selfIngredientId);
  const byId = new Map(options.map((o) => [o.id, o]));
  const save = () => start(async () => {
    const res = await saveRecipeAction({ ...r, lines: r.lines.filter((l) => l.ingredientId) });
    setMsg(res);
    if (res.ok && res.id && !r.id) router.push(`/recettes/${res.id}`); else if (res.ok) router.refresh();
  });
  const isProduct = r.kind === "product";
  return (
    <div className="space-y-6">
      <div className="card grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-4">
        <div className="sm:col-span-2"><label className="label">Nom commercial</label><input className="input" value={r.name} onChange={(e) => set("name", e.target.value)} /></div>
        {isProduct ? <>
          <div><label className="label">Catégorie</label><select className="select" value={r.category ?? "salee"} onChange={(e) => set("category", e.target.value)}><option value="salee">Galette salée</option><option value="sucree">Crêpe sucrée</option><option value="boisson">Boisson</option><option value="supplement">Supplément</option><option value="menu">Menu</option><option value="autre">Autre</option></select></div>
          <div className="grid grid-cols-2 gap-2"><div><label className="label">Prix TTC (€)</label><input className="input" inputMode="decimal" value={r.salePriceTtc ?? ""} onChange={(e) => set("salePriceTtc", e.target.value)} placeholder="à définir" /></div>
            <div><label className="label">TVA vente</label><select className="select" value={r.saleVatRate ?? "6"} onChange={(e) => set("saleVatRate", e.target.value)}><option>6</option><option>12</option><option>21</option></select></div></div>
        </> : <>
          <div><label className="label">Rendement d&rsquo;un lot</label><input className="input" inputMode="decimal" value={r.batchYieldQty ?? ""} onChange={(e) => set("batchYieldQty", e.target.value)} placeholder="à mesurer" /></div>
          <div><label className="label">Unité produite</label><select className="select" disabled={!!r.id} value={r.outputBaseUnit ?? "g"} onChange={(e) => set("outputBaseUnit", e.target.value as "g")}><option value="g">grammes</option><option value="ml">millilitres</option><option value="pc">portions / pièces</option></select></div>
        </>}
        <div className="sm:col-span-2 lg:col-span-4"><label className="label">Description</label><input className="input" value={r.description ?? ""} onChange={(e) => set("description", e.target.value)} /></div>
      </div>

      <div className="card overflow-hidden">
        <div className="flex items-center justify-between border-b border-line px-5 py-4"><h2 className="font-display text-lg">Composition {isProduct ? "par portion" : "d'un lot"}</h2>
          <button type="button" className="btn btn-ghost" onClick={() => set("lines", [...r.lines, { ingredientId: "", quantity: null }])}>+ Ajouter une ligne</button></div>
        <div className="divide-y divide-line-2">
          {r.lines.map((l, i) => {
            const o = byId.get(l.ingredientId);
            return (
              <div key={i} className="grid grid-cols-[1fr_120px_40px] items-center gap-2 px-5 py-2.5 sm:grid-cols-[1fr_150px_1fr_40px]">
                <select className="select" value={l.ingredientId} onChange={(e) => setLine(i, { ingredientId: e.target.value })}>
                  <option value="">Choisir…</option>
                  <optgroup label="Préparations maison (sous-recettes)">{opts.filter((o) => o.isPreparation).map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</optgroup>
                  <optgroup label="Ingrédients">{opts.filter((o) => !o.isPreparation).map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</optgroup>
                </select>
                <div className="relative"><input className={`input pr-10 ${l.quantity === null || l.quantity === "" ? "border-warn" : ""}`} inputMode="decimal" placeholder="à compléter" value={l.quantity ?? ""} onChange={(e) => setLine(i, { quantity: e.target.value === "" ? null : e.target.value })} />
                  <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-ink-3">{o ? unitLabel(o.baseUnit) : ""}</span></div>
                <input className="input hidden sm:block" placeholder="Note (ex. cuit, émincé)" value={l.note ?? ""} onChange={(e) => setLine(i, { note: e.target.value })} />
                <button type="button" aria-label="Retirer" className="rounded-lg p-2 text-ink-3 hover:bg-bad-bg hover:text-bad" onClick={() => set("lines", r.lines.filter((_, j) => j !== i))}>✕</button>
              </div>);
          })}
          {!r.lines.length && <p className="px-5 py-6 text-sm text-ink-3">Aucune ligne. Ajoutez les ingrédients et préparations.</p>}
        </div>
      </div>

      <div className="card grid gap-4 p-5 sm:grid-cols-2">
        <div className="sm:col-span-2"><label className="label">Étapes de préparation</label><textarea className="textarea" rows={4} value={r.steps ?? ""} onChange={(e) => set("steps", e.target.value)} /></div>
        <div className="grid grid-cols-2 gap-2"><div><label className="label">Préparation (min)</label><input className="input" inputMode="numeric" value={r.prepTimeMin ?? ""} onChange={(e) => set("prepTimeMin", e.target.value ? Number(e.target.value) : null)} /></div>
          <div><label className="label">Cuisson (min)</label><input className="input" inputMode="numeric" value={r.cookTimeMin ?? ""} onChange={(e) => set("cookTimeMin", e.target.value ? Number(e.target.value) : null)} /></div></div>
        {isProduct && <div><label className="label">Autres frais variables / portion (€ HT)</label><input className="input" inputMode="decimal" value={r.extraVariableCost ?? ""} onChange={(e) => set("extraVariableCost", e.target.value)} placeholder="0" /></div>}
        {isProduct && <div className="sm:col-span-2"><label className="label">Dressage</label><textarea className="textarea" rows={2} value={r.platingInstructions ?? ""} onChange={(e) => set("platingInstructions", e.target.value)} /></div>}
        <div className="sm:col-span-2"><label className="label">Conservation</label><textarea className="textarea" rows={2} value={r.storageInstructions ?? ""} onChange={(e) => set("storageInstructions", e.target.value)} /></div>
        <div className="sm:col-span-2"><label className="label">Points à compléter (un par ligne)</label><textarea className="textarea" rows={3} value={(r.todo ?? []).join("\n")} onChange={(e) => set("todo", e.target.value.split("\n").filter((x) => x.trim()))} /></div>
      </div>

      <div className="no-print sticky bottom-20 z-20 flex flex-wrap items-center gap-3 lg:bottom-4">
        <button onClick={save} disabled={pending} className="btn btn-primary btn-lg shadow-card">{pending ? "Enregistrement…" : "Enregistrer la fiche"}</button>
        {msg?.error && <span className="rounded-xl bg-bad-bg px-3 py-2 text-sm text-bad">{msg.error}</span>}
        {msg?.ok && <span className="rounded-xl bg-good-bg px-3 py-2 text-sm text-good">{msg.ok}</span>}
      </div>
    </div>
  );
}
