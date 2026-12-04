import { notFound } from "next/navigation";
import Link from "next/link";
import { and, desc, eq } from "drizzle-orm";
import { requireCtx } from "@/server/auth";
import { db } from "@/db";
import { ingredients, ingredientPrices, suppliers, recipes, recipeLines } from "@/db/schema";
import { stockSummary, movementHistory } from "@/server/stock";
import { PageHeader, Section, Empty, Icon } from "@/components/ui";
import { ActionForm } from "@/components/ActionForm";
import { IngredientFields, PriceFields } from "@/components/IngredientFields";
import { PriceChart } from "@/components/charts";
import { eur, D, num, Decimal } from "@/lib/decimal";
import { human, costPerDisplayUnit, perUnitLabel, type BaseUnit } from "@/lib/units";
import { updateIngredient, addPrice, archiveIngredient } from "../actions";
import { MOVEMENT_LABEL } from "@/lib/labels";

export default async function IngredientPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await requireCtx("ingredients.edit");
  const [ing] = await db.select().from(ingredients).where(and(eq(ingredients.id, id), eq(ingredients.companyId, ctx.companyId)));
  if (!ing) notFound();
  const base = ing.baseUnit as BaseUnit;
  const [prices, sups, usedIn, stock, moves] = await Promise.all([
    db.select({ p: ingredientPrices, s: suppliers.name }).from(ingredientPrices).leftJoin(suppliers, eq(suppliers.id, ingredientPrices.supplierId)).where(eq(ingredientPrices.ingredientId, id)).orderBy(desc(ingredientPrices.effectiveAt)),
    db.select({ id: suppliers.id, name: suppliers.name }).from(suppliers).where(eq(suppliers.companyId, ctx.companyId)),
    db.selectDistinct({ id: recipes.id, name: recipes.name, kind: recipes.kind, q: recipeLines.quantity }).from(recipeLines).innerJoin(recipes, eq(recipes.id, recipeLines.recipeId)).where(eq(recipeLines.ingredientId, id)),
    stockSummary(db, ctx.establishmentId),
    movementHistory(db, ctx.establishmentId, 30, id),
  ]);
  const s = stock.get(id);
  const current = prices[0]?.p;
  const prev = prices[1]?.p;
  const change = current && prev ? D(current.unitCostHt).div(prev.unitCostHt).minus(1) : null;
  return (<>
    <PageHeader eyebrow={ing.isPreparation ? "Préparation maison" : ing.category} title={ing.name}
      subtitle={current ? <>Coût actuel : <b className="num">{eur(costPerDisplayUnit(current.unitCostHt, base), 3)} HT / {perUnitLabel(base)}</b>{change && !change.isZero() && <span className={`chip ml-2 ${change.gt(0) ? "chip-bad" : "chip-good"}`}>{change.gt(0) ? "+" : ""}{num(change.mul(100), 1)} %</span>}</> : <span className="text-warn">Prix à compléter</span>}
      actions={<Link href={`/stocks?ingredient=${id}#reception`} className="btn btn-ghost"><Icon name="PackagePlus" className="size-4" />Réception</Link>} />
    <div className="grid gap-6 xl:grid-cols-[1.4fr_1fr] [&>*]:min-w-0">
      <div className="space-y-6">
        {!ing.isPreparation && <Section title="Fiche ingrédient"><ActionForm action={updateIngredient.bind(null, id)} className="p-5" submit="Enregistrer" reset={false}><IngredientFields v={ing} suppliers={sups} /></ActionForm></Section>}
        {!ing.isPreparation && <Section title="Historique des prix">
          {prices.length > 1 && <div className="h-48 px-3 pt-4"><PriceChart data={prices.slice().reverse().map((x) => ({ date: x.p.effectiveAt.toISOString().slice(0, 10), value: Number(costPerDisplayUnit(x.p.unitCostHt, base).toFixed(3)) }))} unit={`€ / ${perUnitLabel(base)}`} /></div>}
          <div className="overflow-x-auto"><table className="table"><thead><tr><th>Date</th><th>Fournisseur</th><th className="text-right">Prix HTVA</th><th className="text-right">TVAC</th><th className="text-right">€ / {perUnitLabel(base)}</th><th>Source</th></tr></thead>
            <tbody>{prices.map(({ p, s: sn }) => <tr key={p.id}><td>{p.effectiveAt.toLocaleDateString("fr-BE")}</td><td>{sn ?? "—"}</td><td className="num text-right">{eur(p.priceHt)} / {num(p.purchaseQty, 3)} {p.purchaseUnit}</td><td className="num text-right">{eur(D(p.priceHt).mul(D(1).plus(D(p.vatRate).div(100))))}</td><td className="num text-right">{eur(costPerDisplayUnit(p.unitCostHt, base), 3)}</td><td className="text-ink-3">{p.source}</td></tr>)}
              {!prices.length && <tr><td colSpan={6} className="text-center text-ink-3">Aucun prix enregistré.</td></tr>}</tbody></table></div>
          <div className="border-t border-line p-5"><div className="mb-3 text-sm font-semibold">Nouveau prix</div>
            <ActionForm action={addPrice.bind(null, id)} submit="Ajouter le prix"><PriceFields suppliers={sups} base={base} /></ActionForm></div>
        </Section>}
      </div>
      <div className="space-y-6">
        <Section title="Stock">
          <div className="grid grid-cols-3 divide-x divide-line border-b border-line text-center">
            {[["Physique", s?.physical], ["Réservé", s?.reserved], ["Utilisable", s?.usable]].map(([l, v]) => <div key={l as string} className="p-4"><div className="text-xs text-ink-3">{l as string}</div><div className="num mt-1 font-display text-xl">{human((v as Decimal | undefined) ?? 0, base)}</div></div>)}
          </div>
          {s?.lots.length ? <table className="table"><thead><tr><th>Lot</th><th>DLC</th><th className="text-right">Quantité</th></tr></thead><tbody>{s.lots.map((l) => <tr key={l.lotId}><td>{l.lotNumber ?? "—"}</td><td>{l.expiryDate ? new Date(l.expiryDate).toLocaleDateString("fr-BE") : "—"}</td><td className="num text-right">{human(l.balance, base)}</td></tr>)}</tbody></table> : <div className="p-5"><Empty title="Aucun stock" icon="Package">Enregistrez une réception pour créer un lot.</Empty></div>}
        </Section>
        <Section title="Utilisé dans">
          {usedIn.length ? <ul className="divide-y divide-line-2">{usedIn.map((r) => <li key={r.id + (r.q ?? "")}><Link href={`/recettes/${r.id}`} className="flex items-center justify-between px-5 py-3 hover:bg-surface-2"><span>{r.name} <span className="text-xs text-ink-3">{r.kind === "product" ? "produit" : "préparation"}</span></span><span className="num text-sm text-ink-2">{r.q ? human(r.q, base) : <span className="chip chip-warn">qté ?</span>}</span></Link></li>)}</ul> : <p className="p-5 text-sm text-ink-3">Aucune recette n&rsquo;utilise cet ingrédient.</p>}
        </Section>
        <Section title="Derniers mouvements">
          {moves.length ? <ul className="divide-y divide-line-2 text-sm">{moves.map((m) => <li key={m.id as string} className="flex justify-between px-5 py-2.5"><span>{MOVEMENT_LABEL[m.type as string]} <span className="text-ink-3">{new Date(m.occurred_at as string).toLocaleDateString("fr-BE")}</span></span><span className={`num ${D(m.quantity as string).gt(0) ? "text-good" : "text-bad"}`}>{D(m.quantity as string).gt(0) ? "+" : ""}{human(m.quantity as string, base)}</span></li>)}</ul> : <p className="p-5 text-sm text-ink-3">Aucun mouvement.</p>}
        </Section>
        {!ing.isPreparation && <form action={archiveIngredient.bind(null, id)}><button className="btn btn-ghost w-full text-ink-3"><Icon name="Archive" className="size-4" />Archiver (l&rsquo;historique est conservé)</button></form>}
      </div>
    </div>
  </>);
}
