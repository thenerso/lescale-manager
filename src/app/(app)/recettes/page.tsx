import Link from "next/link";
import { requireCtx } from "@/server/auth";
import { productTable } from "@/server/views";
import { PageHeader, Icon, Section } from "@/components/ui";
import { eur, pct, D } from "@/lib/decimal";
import { CATEGORY_LABEL } from "@/lib/labels";
import { human, type BaseUnit } from "@/lib/units";

export const metadata = { title: "Fiches techniques" };
export default async function RecipesPage() {
  const ctx = await requireCtx("recipes.edit");
  const { rows, preps, settings, cat } = await productTable(ctx);
  const alert = D(settings.foodCostAlertPct).div(100);
  const groups = Object.entries(CATEGORY_LABEL).map(([k, label]) => ({ label, items: rows.filter((r) => (r.recipe.category ?? "autre") === k) })).filter((g) => g.items.length);
  return (<>
    <PageHeader eyebrow="Cuisine" title="Fiches techniques" subtitle="Produits vendus et préparations maison. Le coût se met à jour à chaque changement de prix ou de sous-recette."
      actions={<><Link href="/recettes/nouvelle?kind=preparation" className="btn btn-ghost"><Icon name="FlaskConical" className="size-4" />Nouvelle préparation</Link><Link href="/recettes/nouvelle" className="btn btn-primary"><Icon name="Plus" className="size-4" />Nouveau produit</Link></>} />
    <div className="space-y-6">
      {groups.map((g) => (
        <Section key={g.label} title={g.label}>
          <div className="grid gap-px bg-line-2 sm:grid-cols-2 xl:grid-cols-3">
            {g.items.map(({ recipe: r, cost, eco }) => (
              <Link key={r.id} href={`/recettes/${r.id}`} className="group bg-surface p-5 transition hover:bg-surface-2">
                <div className="flex items-start justify-between gap-3"><div className="font-display text-xl">{r.name}</div><div className="num font-display text-xl">{eco.priceTtc ? eur(eco.priceTtc) : <span className="chip chip-warn">prix ?</span>}</div></div>
                <div className="mt-4 grid grid-cols-3 gap-2 text-xs">
                  <div><div className="text-ink-3">Coût matière</div><div className="num mt-0.5 font-semibold">{eco.complete ? eur(cost.foodCost) : <span className="text-warn">≥ {eur(cost.foodCost)}</span>}</div></div>
                  <div><div className="text-ink-3">Food cost</div><div className={`num mt-0.5 font-semibold ${eco.foodCostPct?.gt(alert) ? "text-bad" : ""}`}>{eco.complete ? pct(eco.foodCostPct) : "—"}</div></div>
                  <div><div className="text-ink-3">Marge brute</div><div className="num mt-0.5 font-semibold text-good">{eco.complete ? eur(eco.grossMargin) : "—"}</div></div>
                </div>
                <div className="mt-3">{cost.complete && eco.complete ? <span className="chip chip-good">Fiche complète</span> : <span className="chip chip-warn">{eco.missing.length} point(s) à compléter — coût partiel</span>}</div>
              </Link>))}
          </div>
        </Section>))}
      <Section title="Préparations maison (sous-recettes)">
        <div className="overflow-x-auto"><table className="table"><thead><tr><th>Préparation</th><th className="text-right">Rendement du lot</th><th className="text-right">Coût du lot</th><th className="text-right">Coût unitaire</th><th>État</th></tr></thead>
          <tbody>{preps.map(({ recipe: r, cost }) => { const base = (cat.ingredients.get(r.outputIngredientId!)?.baseUnit ?? "g") as BaseUnit; return (
            <tr key={r.id}><td><Link className="font-semibold hover:underline" href={`/recettes/${r.id}`}>{r.name}</Link></td><td className="num text-right">{r.batchYieldQty ? human(r.batchYieldQty, base) : <span className="chip chip-warn">à mesurer</span>}</td>
              <td className="num text-right">{eur(cost.totalCost)}</td><td className="num text-right">{cost.costPerOutputUnit ? `${eur(base === "pc" ? cost.costPerOutputUnit : cost.costPerOutputUnit.mul(1000), 3)} / ${base === "pc" ? "portion" : base === "g" ? "kg" : "L"}` : "—"}</td>
              <td>{cost.complete ? <span className="chip chip-good">complète</span> : <span className="chip chip-warn">{cost.missing.length} à compléter</span>}</td></tr>); })}</tbody></table></div>
      </Section>
    </div>
  </>);
}
