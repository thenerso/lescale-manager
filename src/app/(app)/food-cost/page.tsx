import Link from "next/link";
import { requireCtx } from "@/server/auth";
import { productTable } from "@/server/views";
import { PageHeader, Section } from "@/components/ui";
import { MarginBars } from "@/components/charts";
import { eur, pct, D, num } from "@/lib/decimal";

export const metadata = { title: "Food cost" };
export default async function FoodCostPage() {
  const ctx = await requireCtx("recipes.edit");
  const { rows, settings } = await productTable(ctx);
  const alert = D(settings.foodCostAlertPct).div(100);
  const ranked = [...rows].sort((a, b) => Number(b.eco.complete) - Number(a.eco.complete) || (b.eco.contributionMargin?.toNumber() ?? -1e9) - (a.eco.contributionMargin?.toNumber() ?? -1e9));
  const chart = ranked.filter((r) => r.eco.foodCostPct && r.eco.complete).map((r) => ({ name: r.recipe.name, foodCostPct: Number(r.eco.foodCostPct!.mul(100).toFixed(1)), margin: r.eco.contributionMargin?.toNumber() ?? 0 }));
  return (<>
    <PageHeader eyebrow="Rentabilité" title="Food cost" subtitle={<>Classement du plus rentable au moins rentable. Régime TVA : <b>{settings.vatRegime === "franchise" ? "franchise (TVA d'achat incluse dans les coûts)" : "assujetti (coûts HTVA)"}</b> · alerte au-delà de {num(settings.foodCostAlertPct)} %.</>} />
    {chart.length === 0 && <div className="mb-6 rounded-2xl border border-warn/30 bg-warn-bg p-4 text-sm text-warn">Aucune fiche n&rsquo;est encore complète : le food cost et les marges s&rsquo;afficheront dès que les prix et quantités manquants seront saisis (voir « À compléter » sur chaque fiche).</div>}
    {chart.length > 0 && <Section title="Food cost par produit" className="mb-6"><div className="h-72 p-4"><MarginBars data={chart} threshold={Number(settings.foodCostAlertPct)} /></div></Section>}
    <Section title="Classement">
      <div className="overflow-x-auto"><table className="table">
        <thead><tr><th>#</th><th>Produit</th><th className="text-right">Prix TTC</th><th className="text-right">Prix HT</th><th className="text-right">Matière</th><th className="text-right">Emballage</th><th className="text-right">Commission</th><th className="text-right">Coût complet</th><th className="text-right">Food cost</th><th className="text-right">Marge brute</th><th className="text-right">Marge contrib.</th><th className="text-right">Prix conseillé</th><th>État</th></tr></thead>
        <tbody>{ranked.map(({ recipe: r, cost, eco }, i) => (
          <tr key={r.id}><td className="num text-ink-3">{eco.complete ? i + 1 : "—"}</td><td><Link href={`/recettes/${r.id}`} className="font-semibold hover:underline">{r.name}</Link></td>
            <td className="num text-right">{eur(eco.priceTtc)}</td><td className="num text-right">{eur(eco.priceHt)}</td><td className="num text-right">{eur(cost.foodCost, 3)}</td><td className="num text-right">{eur(cost.packagingCost, 3)}</td><td className="num text-right">{eur(eco.commission, 3)}</td><td className="num text-right">{eur(eco.fullCost, 3)}</td>
            {eco.complete ? <><td className={`num text-right font-semibold ${eco.foodCostPct?.gt(alert) ? "text-bad" : ""}`}>{pct(eco.foodCostPct)}</td><td className="num text-right text-good">{eur(eco.grossMargin)}</td><td className="num text-right font-semibold text-good">{eur(eco.contributionMargin)}</td><td className="num text-right">{eur(eco.recommendedPriceTtc)}</td></>
              : <td colSpan={4} className="text-center text-xs text-warn">non calculable tant que la fiche est incomplète</td>}
            <td>{eco.complete ? <span className="chip chip-good">complet</span> : <span className="chip chip-warn" title={eco.missing.join("\n")}>partiel ({eco.missing.length})</span>}</td></tr>))}</tbody></table></div>
      <p className="border-t border-line px-5 py-3 text-xs text-ink-3">Food cost = coût matière ÷ prix HT. Coût complet = matière + emballage + commission de paiement + frais variables. Un produit « partiel » a des quantités ou prix manquants : son coût est sous-estimé.</p>
    </Section>
  </>);
}
