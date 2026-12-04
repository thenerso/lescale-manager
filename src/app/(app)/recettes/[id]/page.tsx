import { notFound } from "next/navigation";
import Link from "next/link";
import { and, desc, eq } from "drizzle-orm";
import { requireCtx } from "@/server/auth";
import { db } from "@/db";
import { recipes, recipeLines, recipeVersions, users } from "@/db/schema";
import { loadIngredients } from "@/server/catalog";
import { productTable } from "@/server/views";
import { PageHeader, Section, Todo, Icon } from "@/components/ui";
import { RecipeEditor } from "@/components/RecipeEditor";
import { Simulator } from "@/components/Simulator";
import { PrintButton } from "@/components/PrintButton";
import { eur, pct, D, num } from "@/lib/decimal";
import { human } from "@/lib/units";

export default async function RecipePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await requireCtx("recipes.edit");
  const [r] = await db.select().from(recipes).where(and(eq(recipes.id, id), eq(recipes.companyId, ctx.companyId)));
  if (!r) notFound();
  const [lines, ings, versions, table] = await Promise.all([
    db.select().from(recipeLines).where(eq(recipeLines.recipeId, id)).orderBy(recipeLines.position),
    loadIngredients(db, ctx.companyId),
    db.select({ v: recipeVersions.version, at: recipeVersions.createdAt, by: users.name }).from(recipeVersions).leftJoin(users, eq(users.id, recipeVersions.userId)).where(eq(recipeVersions.recipeId, id)).orderBy(desc(recipeVersions.version)).limit(10),
    productTable(ctx),
  ]);
  const prod = table.rows.find((x) => x.recipe.id === id);
  const prep = table.preps.find((x) => x.recipe.id === id);
  const cost = prod?.cost ?? prep!.cost;
  const eco = prod?.eco;
  const alert = D(table.settings.foodCostAlertPct).div(100);
  const ok = !!eco?.complete;
  const P = (v: React.ReactNode) => (ok ? v : <span className="text-warn">incomplet</span>);
  const outIng = r.outputIngredientId ? ings.find((i) => i.id === r.outputIngredientId) : null;
  return (<>
    <PageHeader eyebrow={r.kind === "product" ? "Fiche technique produit" : "Préparation maison"} title={r.name}
      subtitle={<>Version {r.version} · {r.kind === "product" ? <>prix {eco?.priceTtc ? eur(eco.priceTtc) : "à définir"} TTC</> : <>rendement {r.batchYieldQty ? human(r.batchYieldQty, (outIng?.baseUnit ?? "g") as "g") : "à mesurer"} par lot</>}</>}
      actions={<>{r.kind === "preparation" && <Link href={`/production?produce=${id}`} className="btn btn-ghost"><Icon name="ChefHat" className="size-4" />Produire un lot</Link>}<PrintButton /></>} />
    <div className="grid gap-6 xl:grid-cols-[1fr_380px] [&>*]:min-w-0">
      <div className="order-2 xl:order-1">
        <RecipeEditor selfIngredientId={r.outputIngredientId}
          initial={{ id: r.id, kind: r.kind, name: r.name, category: r.category, description: r.description, salePriceTtc: r.salePriceTtc === null ? null : D(r.salePriceTtc).toString(), saleVatRate: r.saleVatRate ? D(r.saleVatRate).toString() : "6", batchYieldQty: r.batchYieldQty === null ? null : D(r.batchYieldQty).toString(), outputBaseUnit: (outIng?.baseUnit ?? "g") as "g", steps: r.steps, prepTimeMin: r.prepTimeMin, cookTimeMin: r.cookTimeMin, platingInstructions: r.platingInstructions, storageInstructions: r.storageInstructions, extraVariableCost: D(r.extraVariableCost).isZero() ? "" : D(r.extraVariableCost).toString(), todo: r.todo, lines: lines.map((l) => ({ ingredientId: l.ingredientId ?? "", quantity: l.quantity === null ? null : D(l.quantity).toString(), note: l.note })) }}
          options={ings.map((i) => ({ id: i.id, name: i.name, baseUnit: i.baseUnit, isPreparation: i.isPreparation, category: i.category }))} />
      </div>
      <div className="order-1 space-y-6 xl:order-2">
        <Todo items={[...r.todo, ...cost.missing.filter((m) => !r.todo.some((t) => t.includes(m)))]} />
        <Section title="Coût de revient">
          <ul className="divide-y divide-line-2 text-sm">{cost.lines.map((l, i) => (
            <li key={i} className="flex items-center justify-between gap-3 px-5 py-2.5"><span>{l.name}{l.isPreparation && <span className="chip chip-muted ml-1.5">prépa</span>}<span className="block text-xs text-ink-3">{l.netQty ? human(l.netQty, l.baseUnit!) : "qté ?"}{l.grossQty && l.netQty && !l.grossQty.eq(l.netQty) ? ` · brut ${human(l.grossQty, l.baseUnit!)}` : ""}</span></span>
              <span className="num text-right">{l.cost ? eur(l.cost, 3) : <span className="chip chip-warn">{l.issue}</span>}</span></li>))}</ul>
          <div className="space-y-1.5 border-t border-line bg-surface-2/50 px-5 py-4 text-sm">
            <Row k="Coût matière (food cost)" v={eur(cost.foodCost, 3)} />
            <Row k="Emballages" v={eur(cost.packagingCost, 3)} />
            {eco && <><Row k={`Commission de paiement (${num(table.settings.paymentCommissionPct)} %)`} v={eur(eco.commission, 3)} /><Row k="Autres frais variables" v={eur(eco.variableCost, 3)} />
              <Row k="Coût de revient complet" v={P(eur(eco.fullCost, 3))} strong /><div className="my-2 border-t border-line" />
              <Row k="Prix de vente HT" v={eur(eco.priceHt)} /><Row k="Food cost" v={P(<span className={eco.foodCostPct?.gt(alert) ? "text-bad" : ""}>{pct(eco.foodCostPct)}</span>)} strong />
              <Row k="Marge brute" v={P(<span className="text-good">{eur(eco.grossMargin)}</span>)} /><Row k="Marge contributive" v={P(<span className="text-good">{eur(eco.contributionMargin)}</span>)} strong />
              <Row k={`Prix conseillé (food cost ${num(table.settings.targetFoodCostPct)} %)`} v={P(eur(eco.recommendedPriceTtc))} />
              <Row k="Seuil de rentabilité (ce produit seul)" v={D(table.settings.monthlyFixedCosts).isZero() ? "charges fixes non saisies" : P(eco.breakEvenUnits ? `${num(eco.breakEvenUnits, 0)} ventes / mois` : "—")} /></>}
            {prep && cost.costPerOutputUnit && <Row k="Coût par unité produite" v={`${eur(cost.costPerOutputUnit, 5)} / ${outIng?.baseUnit}`} strong />}
            {!cost.complete && <p className="pt-2 text-xs text-warn">Coût partiel : les éléments à compléter ne sont pas comptés.</p>}
          </div>
        </Section>
        {eco && eco.priceTtc && !ok && <div className="card p-5 text-sm text-ink-2"><div className="font-display text-lg text-ink">Simulateur</div><p className="mt-1">Disponible dès que la fiche est complète : simuler sur un coût partiel donnerait une marge fausse.</p></div>}
        {eco && eco.priceTtc && ok && <Simulator foodCost={cost.foodCost.toString()} packaging={cost.packagingCost.toString()} variable={eco.variableCost.toString()} priceTtc={eco.priceTtc.toString()} vatRate={eco.vatRate.toString()} commissionPct={table.settings.paymentCommissionPct} franchise={table.settings.vatRegime === "franchise"} targetPct={table.settings.targetFoodCostPct} />}
        <Section title="Versions">
          {versions.length ? <ul className="divide-y divide-line-2 text-sm">{versions.map((v) => <li key={v.v} className="flex justify-between px-5 py-2.5"><span>Version {v.v}</span><span className="text-ink-3">{v.at.toLocaleString("fr-BE")} · {v.by ?? "—"}</span></li>)}</ul> : <p className="p-5 text-sm text-ink-3">Version initiale. Chaque enregistrement crée une version ; les ventes passées gardent leur coût figé.</p>}
        </Section>
      </div>
    </div>
  </>);
}
function Row({ k, v, strong }: { k: string; v: React.ReactNode; strong?: boolean }) {
  return <div className={`flex justify-between gap-3 ${strong ? "font-semibold" : "text-ink-2"}`}><span>{k}</span><span className="num">{v}</span></div>;
}
