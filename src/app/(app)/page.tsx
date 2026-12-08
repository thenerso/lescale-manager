import Link from "next/link";
import { sql, and, eq, gte } from "drizzle-orm";
import { requireCtx } from "@/server/auth";
import { db } from "@/db";
import { productionPlans } from "@/db/schema";
import { productTable } from "@/server/views";
import { stockSummary } from "@/server/stock";
import { loadIngredients } from "@/server/catalog";
import { PageHeader, Stat, Section, Empty, Icon } from "@/components/ui";
import { RevenueChart } from "@/components/RevenueChart";
import { ProgressBar, Reveal, Stagger } from "@/components/motion";
import { eur, pct, D, num } from "@/lib/decimal";

export const metadata = { title: "Tableau de bord" };

/**
 * Chiffre d'affaires = ventes de la caisse interne + paiements importés de SumUp (`card`, montant net de remboursements).
 * `ht` et `cost` ne concernent que les ventes détaillées : un paiement SumUp n'a ni lignes ni coût de revient.
 */
type Agg = { ttc: string; ht: string; cost: string; n: number; card: string; sn: number };
async function salesAgg(eid: string, from: string, to?: string): Promise<Agg> {
  const [r] = (await db.execute(sql`select coalesce(sum(ttc),0) ttc, coalesce(sum(ht),0) ht, coalesce(sum(cost),0) cost, count(*)::int n,
      coalesce(sum(ttc) filter (where not sale),0) card, (count(*) filter (where sale))::int sn
    from (select total_ttc ttc, total_ht ht, cost_snapshot_ht cost, true sale from sales where establishment_id = ${eid} and status = 'paid' and sold_at >= ${from}::timestamptz ${to ? sql`and sold_at < ${to}::timestamptz` : sql``}
      union all select net_amount, 0, 0, false from sumup_transactions where establishment_id = ${eid} and net_amount > 0 and paid_at >= ${from}::timestamptz ${to ? sql`and paid_at < ${to}::timestamptz` : sql``}) x`)) as unknown as Agg[];
  return r;
}

export default async function Dashboard() {
  const ctx = await requireCtx("dashboard.view");
  const now = new Date();
  const iso = (d: Date) => d.toISOString();
  const day = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const week = new Date(day); week.setDate(day.getDate() - ((day.getDay() + 6) % 7));
  const month = new Date(now.getFullYear(), now.getMonth(), 1);
  const prevMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const year = new Date(now.getFullYear(), 0, 1);

  const [today, wk, mo, pm, yr, table, stock, ings, upcoming, byCat, daily] = await Promise.all([
    salesAgg(ctx.establishmentId, iso(day)), salesAgg(ctx.establishmentId, iso(week)), salesAgg(ctx.establishmentId, iso(month)),
    salesAgg(ctx.establishmentId, iso(prevMonth), iso(month)), salesAgg(ctx.establishmentId, iso(year)),
    productTable(ctx), stockSummary(db, ctx.establishmentId), loadIngredients(db, ctx.companyId),
    db.select().from(productionPlans).where(and(eq(productionPlans.establishmentId, ctx.establishmentId), gte(productionPlans.serviceDate, iso(day).slice(0, 10)))).orderBy(productionPlans.serviceDate).limit(5),
    db.execute(sql`select r.category, sum(l.quantity)::int q from sale_lines l join sales s on s.id = l.sale_id join recipes r on r.id = l.recipe_id where s.establishment_id = ${ctx.establishmentId} and s.status='paid' and s.sold_at >= ${iso(month)}::timestamptz group by r.category`) as unknown as Promise<{ category: string; q: number }[]>,
    db.execute(sql`select to_char(date_trunc('day', ts), 'YYYY-MM-DD') d, sum(ttc)::float ttc from (
        select sold_at at time zone 'Europe/Brussels' ts, total_ttc ttc from sales where establishment_id = ${ctx.establishmentId} and status='paid' and sold_at >= now() - interval '30 days'
        union all select paid_at at time zone 'Europe/Brussels', net_amount from sumup_transactions where establishment_id = ${ctx.establishmentId} and net_amount > 0 and paid_at >= now() - interval '30 days') x group by 1 order by 1`) as unknown as Promise<{ d: string; ttc: number }[]>,
  ]);
  const s = table.settings;
  const target = D(s.monthlyRevenueTarget);
  const progress = target.gt(0) ? D(mo.ttc).div(target) : D(0);
  const margin = mo.sn ? D(mo.ht).minus(mo.cost) : null;
  // TVA : exacte sur les ventes détaillées, estimée au taux par défaut sur les paiements SumUp (TTC sans détail).
  const cardHt = D(mo.card).div(D(1).plus(D(s.defaultSaleVatRate).div(100)));
  const vat = s.vatRegime === "franchise" ? D(0) : D(mo.ttc).minus(mo.card).minus(mo.ht).plus(D(mo.card).minus(cardHt));
  const evol = D(pm.ttc).gt(0) ? D(mo.ttc).div(pm.ttc).minus(1) : null;
  const complete = table.rows.filter((r) => r.eco.foodCostPct && r.cost.complete);
  const avgFc = complete.length ? complete.reduce((a, r) => a.plus(r.eco.foodCostPct!), D(0)).div(complete.length) : null;
  const ranked = table.rows.filter((r) => r.eco.contributionMargin && r.eco.complete).sort((a, b) => b.eco.contributionMargin!.cmp(a.eco.contributionMargin!));
  const soonDate = new Date(now.getTime() + s.expiryAlertDays * 86400000).toISOString().slice(0, 10);
  const low = ings.filter((i) => D(i.min_stock as string).gt(0) && (stock.get(i.id)?.usable ?? D(0)).lt(D(i.min_stock as string)));
  const expiring = [...stock.values()].filter((x) => x.nextExpiry && x.nextExpiry <= soonDate);
  const name = new Map(ings.map((i) => [i.id, i.name]));
  const missingPrices = ings.filter((i) => !i.isPreparation && i.unitCostHt === null).length;
  const incomplete = table.rows.filter((r) => !r.eco.complete).length;
  const cat = (c: string) => byCat.find((x) => x.category === c)?.q ?? 0;
  const noSales = yr.n === 0;

  return (<>
    <PageHeader eyebrow={now.toLocaleDateString("fr-BE", { weekday: "long", day: "numeric", month: "long" })} title={`Bonjour ${ctx.name.split(" ")[0]}`}
      subtitle={noSales ? "Aucune vente n'est encore enregistrée : les indicateurs commerciaux restent à zéro tant qu'aucun paiement SumUp n'est importé (page Encaissements). Aucune donnée n'est inventée." : "Voici l'état de L'ESCALE en temps réel."}
      actions={<><Link href="/production" className="btn btn-primary"><Icon name="ChefHat" className="size-4" />Préparer un service</Link><Link href="/stocks#reception" className="btn btn-ghost"><Icon name="PackagePlus" className="size-4" />Réception</Link></>} />

    <Stagger className="grid grid-cols-2 gap-4 lg:grid-cols-4">
      <Stat label="CA du jour (TTC)" value={eur(today.ttc)} hint={`${today.n} vente(s)`} icon="Sun" />
      <Stat label="CA de la semaine" value={eur(wk.ttc)} hint={`${wk.n} vente(s)`} icon="CalendarDays" />
      <Stat label="CA du mois" value={eur(mo.ttc)} hint={evol ? `${evol.gte(0) ? "+" : ""}${num(evol.mul(100), 1)} % vs mois précédent` : "pas de comparaison disponible"} icon="CalendarRange" featured />
      <Stat label="CA de l'année" value={eur(yr.ttc)} hint={`${yr.n} vente(s)`} icon="TrendingUp" />
    </Stagger>

    <div className="mt-4 grid gap-4 lg:grid-cols-[1.3fr_1fr]">
      <Reveal className="card p-6">
        <div className="flex items-start justify-between"><div><div className="text-sm font-semibold text-ink-2">Objectif mensuel</div><div className="num mt-2 font-display text-4xl">{eur(mo.ttc, 0)} <span className="text-xl text-ink-3">/ {eur(target, 0)}</span></div></div>
          <div className="num font-display text-3xl text-accent">{pct(progress, 0)}</div></div>
        <ProgressBar className="mt-5" value={progress.mul(100).toNumber()} />
        <div className="mt-6 grid grid-cols-3 gap-4 text-sm">
          <div><div className="text-ink-3">Marge brute (mois)</div><div className="num mt-1 font-display text-xl text-good">{margin ? eur(margin) : "—"}</div>{!margin && <div className="text-xs text-ink-3">demande le détail des ventes</div>}</div>
          <div><div className="text-ink-3">Ticket moyen</div><div className="num mt-1 font-display text-xl">{mo.n ? eur(D(mo.ttc).div(mo.n)) : "—"}</div><div className="text-xs text-ink-3">cible {eur(s.averageTicketTarget)}</div></div>
          <div><div className="text-ink-3">TVA estimée (mois)</div><div className="num mt-1 font-display text-xl">{eur(vat)}</div><div className="text-xs text-ink-3">{s.vatRegime === "franchise" ? "régime de franchise" : "régime assujetti"}</div></div>
        </div>
        <div className="mt-6 h-44">{daily.length ? <RevenueChart data={daily} /> : <div className="grid h-full place-items-center rounded-xl border border-dashed border-line text-sm text-ink-3">Le graphique des ventes apparaîtra dès la première vente.</div>}</div>
      </Reveal>
      <Stagger className="grid grid-cols-2 gap-4">
        <Stat label="Clients (mois)" value={mo.n} hint={D(mo.card).gt(0) ? "paiements SumUp inclus" : undefined} icon="Users" href="/encaissements" />
        <Stat label="Galettes / crêpes" value={`${cat("salee")} / ${cat("sucree")}`} hint="vendues ce mois" icon="CookingPot" />
        <Stat label="Food cost moyen" value={pct(avgFc)} hint={`théorique · ${complete.length} fiche(s) complète(s)`} icon="Percent" tone={avgFc?.gt(D(s.foodCostAlertPct).div(100)) ? "bad" : undefined} href="/food-cost" />
        <Stat label="Trésorerie de départ" value={eur(s.startingCash, 0)} hint="paramètre · suivi réel au module finances" icon="Landmark" href="/parametres" />
      </Stagger>
    </div>

    <div className="mt-6 grid gap-6 lg:grid-cols-3">
      <Section title="Alertes" className="lg:col-span-1">
        <ul className="divide-y divide-line-2 text-sm">
          {low.map((i) => <li key={i.id}><Link href={`/ingredients/${i.id}`} className="flex items-center gap-3 px-5 py-3 hover:bg-surface-2"><span className="chip chip-bad">stock bas</span>{i.name}</Link></li>)}
          {expiring.map((e) => <li key={e.ingredientId}><Link href={`/ingredients/${e.ingredientId}`} className="flex items-center gap-3 px-5 py-3 hover:bg-surface-2"><span className="chip chip-warn">DLC {new Date(e.nextExpiry!).toLocaleDateString("fr-BE")}</span>{name.get(e.ingredientId)}</Link></li>)}
          {table.rows.filter((r) => r.eco.foodCostPct?.gt(D(s.foodCostAlertPct).div(100))).map((r) => <li key={r.recipe.id}><Link href={`/recettes/${r.recipe.id}`} className="flex items-center gap-3 px-5 py-3 hover:bg-surface-2"><span className="chip chip-bad">food cost {pct(r.eco.foodCostPct, 0)}</span>{r.recipe.name}</Link></li>)}
          {missingPrices > 0 && <li><Link href="/ingredients" className="flex items-center gap-3 px-5 py-3 hover:bg-surface-2"><span className="chip chip-warn">données</span>{missingPrices} prix d&rsquo;ingrédient à compléter</Link></li>}
          {incomplete > 0 && <li><Link href="/recettes" className="flex items-center gap-3 px-5 py-3 hover:bg-surface-2"><span className="chip chip-warn">données</span>{incomplete} fiche(s) technique(s) incomplète(s)</Link></li>}
          {!low.length && !expiring.length && !missingPrices && !incomplete && <li className="px-5 py-6 text-center text-ink-3">Aucune alerte.</li>}
        </ul>
      </Section>
      <Section title="Produits les plus rentables" actions={<Link href="/food-cost" className="text-sm text-accent">Tout voir</Link>}>
        {ranked.length ? <ol className="divide-y divide-line-2 text-sm">{ranked.slice(0, 6).map((r, i) => (
          <li key={r.recipe.id} className="flex items-center gap-3 px-5 py-3"><span className="num w-5 font-display text-ink-3">{i + 1}</span><Link href={`/recettes/${r.recipe.id}`} className="flex-1 font-medium hover:underline">{r.recipe.name}</Link>
            <span className="num text-good">{eur(r.eco.contributionMargin)}</span></li>))}</ol>
          : <div className="p-5"><Empty title="Aucune fiche complète" icon="Calculator">Le classement n&rsquo;utilise que des coûts complets. Complétez prix et quantités : {table.rows.filter((r) => !r.eco.complete).length} fiche(s) concernée(s).</Empty></div>}
        <p className="border-t border-line px-5 py-3 text-xs text-ink-3">Marge contributive théorique par portion (prix HT − matière, emballage, commission). Seules les fiches complètes sont classées.</p>
      </Section>
      <Section title="Prochains services">
        {upcoming.length ? <ul className="divide-y divide-line-2 text-sm">{upcoming.map((p) => <li key={p.id}><Link href={`/production?plan=${p.id}`} className="flex items-center justify-between px-5 py-3 hover:bg-surface-2"><span className="font-medium">{p.name}</span><span className="text-ink-3">{new Date(p.serviceDate!).toLocaleDateString("fr-BE", { weekday: "short", day: "numeric", month: "short" })}{p.status === "reserved" && <span className="chip chip-good ml-2">stock réservé</span>}</span></Link></li>)}</ul>
          : <div className="p-5"><Empty title="Aucun service planifié" icon="CalendarPlus" action={<Link href="/production" className="btn btn-ghost">Planifier</Link>} /></div>}
      </Section>
    </div>
  </>);
}
