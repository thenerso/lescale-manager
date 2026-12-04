import Link from "next/link";
import { requireCtx } from "@/server/auth";
import { db } from "@/db";
import { loadIngredients } from "@/server/catalog";
import { stockSummary } from "@/server/stock";
import { PageHeader, Empty, Icon } from "@/components/ui";
import { eur, D } from "@/lib/decimal";
import { costPerDisplayUnit, perUnitLabel, human, type BaseUnit } from "@/lib/units";

export const metadata = { title: "Ingrédients" };
export default async function IngredientsPage({ searchParams }: { searchParams: Promise<{ q?: string; cat?: string }> }) {
  const ctx = await requireCtx("ingredients.edit");
  const { q = "", cat = "" } = await searchParams;
  const [all, stock] = await Promise.all([loadIngredients(db, ctx.companyId), stockSummary(db, ctx.establishmentId)]);
  const raw = all.filter((i) => !i.isPreparation);
  const cats = [...new Set(raw.map((i) => i.category))].sort();
  const list = raw.filter((i) => (!q || i.name.toLowerCase().includes(q.toLowerCase())) && (!cat || i.category === cat));
  const missing = raw.filter((i) => i.unitCostHt === null).length;
  return (
    <>
      <PageHeader eyebrow="Cuisine" title="Ingrédients" subtitle={<>{raw.length} articles · {missing > 0 ? <span className="text-warn">{missing} prix à compléter</span> : "tous les prix sont renseignés"}</>}
        actions={<Link href="/ingredients/nouveau" className="btn btn-primary"><Icon name="Plus" className="size-4" />Nouvel ingrédient</Link>} />
      <form className="mb-5 flex flex-wrap gap-2">
        <input name="q" defaultValue={q} placeholder="Filtrer…" className="input max-w-xs" />
        <select name="cat" defaultValue={cat} className="select max-w-xs"><option value="">Toutes catégories</option>{cats.map((c) => <option key={c}>{c}</option>)}</select>
        <button className="btn btn-ghost">Filtrer</button>
      </form>
      {list.length === 0 ? <Empty title="Aucun ingrédient" icon="Wheat">Ajoutez un ingrédient ou importez un fichier CSV.</Empty> : (
        <div className="card overflow-x-auto">
          <table className="table">
            <thead><tr><th>Ingrédient</th><th>Catégorie</th><th className="text-right">Prix d&rsquo;achat</th><th className="text-right">Coût unitaire</th><th className="text-right">Stock utilisable</th><th>Infos</th></tr></thead>
            <tbody>{list.map((i) => {
              const s = stock.get(i.id); const base = i.baseUnit as BaseUnit;
              const low = s ? s.usable.lt(D(i.min_stock as string)) : D(i.min_stock as string).gt(0);
              return (
                <tr key={i.id}>
                  <td><Link href={`/ingredients/${i.id}`} className="font-semibold hover:underline">{i.name}</Link></td>
                  <td className="text-ink-2">{i.category}</td>
                  <td className="num text-right">{i.current_price_ht ? <>{eur(i.current_price_ht as string)} <span className="text-ink-3">/ {Number(i.current_purchase_qty)} {String(i.current_purchase_unit)}</span></> : <span className="chip chip-warn">à compléter</span>}</td>
                  <td className="num text-right">{i.unitCostHt ? `${eur(costPerDisplayUnit(i.unitCostHt, base), base === "pc" ? 3 : 2)} / ${perUnitLabel(base)}` : "—"}</td>
                  <td className="num text-right">{s ? human(s.usable, base) : "0"}{low && <span className="chip chip-bad ml-2">bas</span>}</td>
                  <td className="space-x-1">{i.halal_certified ? <span className="chip chip-good">Halal</span> : null}{i.isPackaging && <span className="chip chip-muted">Emballage</span>}{(i.allergens as string[]).length > 0 && <span className="chip chip-muted" title={(i.allergens as string[]).join(", ")}>{(i.allergens as string[]).length} allergène(s)</span>}</td>
                </tr>);
            })}</tbody>
          </table>
        </div>)}
    </>
  );
}
