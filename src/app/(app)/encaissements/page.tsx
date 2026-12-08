import { desc, eq, sql } from "drizzle-orm";
import { requireCtx } from "@/server/auth";
import { db } from "@/db";
import { sumupTransactions } from "@/db/schema";
import { sumupStatus, SUMUP_KEY_FILE } from "@/server/sumup";
import { cardLabel, paymentLabel, STATUS } from "@/lib/sumup";
import { PageHeader, Stat, Section, Empty, Icon } from "@/components/ui";
import { ActionForm } from "@/components/ActionForm";
import { RevenueChart } from "@/components/RevenueChart";
import { HourBars } from "@/components/charts";
import { Reveal, Stagger } from "@/components/motion";
import { eur, D, num } from "@/lib/decimal";
import { syncNow } from "./actions";

export const metadata = { title: "Encaissements" };
export const dynamic = "force-dynamic";

/** Les jours et les heures sont ceux de la Belgique, quel que soit le fuseau du serveur. */
const TZ = sql.raw("'Europe/Brussels'");
type Totals = { today: string; today_n: number; week: string; week_n: number; month: string; month_n: number; prev: string; refunded: string };
const DAYS = ["Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi", "Dimanche"];

export default async function PaymentsPage() {
  const ctx = await requireCtx("dashboard.view");
  const eid = ctx.establishmentId;
  const paid = sql`(select net_amount, refunded_amount, payment_type, paid_at at time zone ${TZ} p from sumup_transactions where establishment_id = ${eid}) t, (select date_trunc('day', now() at time zone ${TZ}) d0) b`;
  const [{ configured, state }, totalsRows, daily, hours, weekdays, kinds, recent] = await Promise.all([
    sumupStatus(eid),
    db.execute(sql`select
        coalesce(sum(net_amount) filter (where p >= d0), 0) as "today", (count(*) filter (where p >= d0 and net_amount > 0))::int as "today_n",
        coalesce(sum(net_amount) filter (where p >= date_trunc('week', d0)), 0) as "week", (count(*) filter (where p >= date_trunc('week', d0) and net_amount > 0))::int as "week_n",
        coalesce(sum(net_amount) filter (where p >= date_trunc('month', d0)), 0) as "month", (count(*) filter (where p >= date_trunc('month', d0) and net_amount > 0))::int as "month_n",
        coalesce(sum(net_amount) filter (where p >= date_trunc('month', d0) - interval '1 month' and p < date_trunc('month', d0)), 0) as "prev",
        coalesce(sum(refunded_amount) filter (where p >= date_trunc('month', d0)), 0) as "refunded"
      from ${paid}`) as unknown as Promise<Totals[]>,
    db.execute(sql`select to_char(date_trunc('day', p), 'YYYY-MM-DD') as d, sum(net_amount)::float as ttc from ${paid} where p >= d0 - interval '29 days' and net_amount > 0 group by 1 order by 1`) as unknown as Promise<{ d: string; ttc: number }[]>,
    db.execute(sql`select extract(hour from p)::int as h, sum(net_amount)::float as total, count(*)::int as n from ${paid} where p >= d0 - interval '89 days' and net_amount > 0 group by 1 order by 1`) as unknown as Promise<{ h: number; total: number; n: number }[]>,
    db.execute(sql`select extract(isodow from p)::int as dow, sum(net_amount)::float as total, count(*)::int as n, count(distinct date_trunc('day', p))::int as days from ${paid} where p >= d0 - interval '89 days' and net_amount > 0 group by 1 order by 1`) as unknown as Promise<{ dow: number; total: number; n: number; days: number }[]>,
    db.execute(sql`select payment_type as kind, sum(net_amount)::float as total, count(*)::int as n from ${paid} where p >= date_trunc('month', d0) and net_amount > 0 group by 1 order by 2 desc`) as unknown as Promise<{ kind: string | null; total: number; n: number }[]>,
    db.select().from(sumupTransactions).where(eq(sumupTransactions.establishmentId, eid)).orderBy(desc(sumupTransactions.paidAt)).limit(40),
  ]);
  const t = totalsRows[0];
  const evol = D(t.prev).gt(0) ? D(t.month).div(t.prev).minus(1) : null;
  const ticket = t.month_n ? D(t.month).div(t.month_n) : null;
  const hasData = recent.length > 0;
  const from = hours.length ? Math.min(hours[0].h, 10) : 10, to = hours.length ? Math.max(hours[hours.length - 1].h, 20) : 20;
  const hourData = Array.from({ length: to - from + 1 }, (_, i) => { const x = hours.find((r) => r.h === from + i); return { h: `${from + i} h`, total: x?.total ?? 0, n: x?.n ?? 0 }; });
  const kindTotal = kinds.reduce((a, k) => a + k.total, 0);
  const bestDay = Math.max(0, ...weekdays.map((w) => w.total / w.days));
  const when = (d: Date | null) => d ? d.toLocaleString("fr-BE", { dateStyle: "short", timeStyle: "short", timeZone: "Europe/Brussels" }) : "jamais";

  return (<>
    <PageHeader eyebrow="Pilotage" title="Encaissements" subtitle="Paiements reçus sur votre terminal SumUp, importés automatiquement toutes les 5 minutes. L'import est en lecture seule : rien n'est modifié chez SumUp." />

    <Reveal className="card mb-6 flex flex-col gap-4 p-5 xl:flex-row xl:items-center">
      <div className="flex min-w-0 flex-1 items-center gap-4">
      <span className={`grid size-11 shrink-0 place-items-center rounded-2xl ${!configured ? "bg-surface-2 text-ink-3" : state?.lastError ? "bg-bad-bg text-bad" : "bg-good-bg text-good"}`}><Icon name={!configured ? "Unplug" : state?.lastError ? "TriangleAlert" : "CreditCard"} className="size-5" /></span>
      <div className="min-w-0 flex-1 text-sm">
        <div className="font-semibold">{!configured ? "SumUp n'est pas encore relié" : state?.lastError ? "Dernière synchronisation en échec" : state?.lastOkAt ? "SumUp est relié" : "SumUp est relié — première synchronisation en attente"}</div>
        <div className="mt-0.5 text-ink-2">
          {!configured ? "Suivez les trois étapes ci-dessous pour activer l'import."
            : state?.lastError ? <>{state.lastError} <span className="text-ink-3">Dernier import réussi : {when(state.lastOkAt)}.</span></>
            : <>Dernier import réussi : {when(state?.lastOkAt ?? null)}{state?.merchantCode ? <> · compte marchand <span className="num">{state.merchantCode}</span></> : null}</>}
        </div>
      </div>
      </div>
      {configured && <ActionForm action={syncNow} reset={false} className="shrink-0 xl:max-w-xs [&>button]:mt-0 [&>div:not(:empty)]:mb-3" submit="Synchroniser maintenant" submitClass="btn btn-primary" />}
    </Reveal>

    {!configured && (
      <Section title="Relier le terminal SumUp" className="mb-6">
        <ol className="space-y-4 p-5 text-sm">
          <li className="flex gap-3"><span className="num grid size-7 shrink-0 place-items-center rounded-full bg-brand font-display text-brand-ink">1</span><div><div className="font-semibold">Créer une clé API dans SumUp</div><p className="mt-0.5 text-ink-2">Sur me.sumup.com : Paramètres › Pour les développeurs › Clés API › Créer. Copiez la clé secrète tout de suite, SumUp ne l&rsquo;affiche qu&rsquo;une fois.</p></div></li>
          <li className="flex gap-3"><span className="num grid size-7 shrink-0 place-items-center rounded-full bg-brand font-display text-brand-ink">2</span><div><div className="font-semibold">Coller la clé dans le fichier prévu</div><p className="mt-0.5 text-ink-2">Dans le dossier de l&rsquo;application, créez le fichier <code className="rounded bg-surface-2 px-1.5 py-0.5 text-[0.85em]">{SUMUP_KEY_FILE}</code> et collez-y la clé sur la première ligne. Ce fichier reste sur cet ordinateur : il n&rsquo;est ni envoyé sur GitHub, ni inclus dans les sauvegardes.</p></div></li>
          <li className="flex gap-3"><span className="num grid size-7 shrink-0 place-items-center rounded-full bg-brand font-display text-brand-ink">3</span><div><div className="font-semibold">Recharger cette page</div><p className="mt-0.5 text-ink-2">Le bouton « Synchroniser maintenant » apparaît. Le premier import reprend tous les paiements depuis le 1<sup>er</sup> janvier de l&rsquo;année dernière.</p></div></li>
        </ol>
      </Section>
    )}

    {hasData ? (<>
      <Stagger className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Encaissé aujourd'hui" value={eur(t.today)} hint={`${t.today_n} paiement(s)`} icon="Sun" />
        <Stat label="Cette semaine" value={eur(t.week)} hint={`${t.week_n} paiement(s)`} icon="CalendarDays" />
        <Stat label="Ce mois" value={eur(t.month)} hint={evol ? `${evol.gte(0) ? "+" : ""}${num(evol.mul(100), 1)} % vs mois précédent` : `${t.month_n} paiement(s)`} icon="CalendarRange" featured />
        <Stat label="Ticket moyen (mois)" value={ticket ? eur(ticket) : "—"} hint={D(t.refunded).gt(0) ? `${eur(t.refunded)} remboursés ce mois` : `${t.month_n} paiement(s)`} icon="Receipt" />
      </Stagger>

      <div className="mt-4 grid gap-4 lg:grid-cols-[1.3fr_1fr]">
        <Reveal className="card p-6">
          <div className="text-sm font-semibold text-ink-2">Encaissements des 30 derniers jours</div>
          <div className="mt-4 h-56">{daily.length ? <RevenueChart data={daily} /> : <div className="grid h-full place-items-center rounded-xl border border-dashed border-line text-sm text-ink-3">Aucun paiement sur les 30 derniers jours.</div>}</div>
        </Reveal>
        <Reveal className="card p-6" delay={0.05}>
          <div className="text-sm font-semibold text-ink-2">Heures d&rsquo;affluence</div>
          <div className="mt-1 text-xs text-ink-3">Montant encaissé par heure, 90 derniers jours.</div>
          <div className="mt-3 h-52">{hours.length ? <HourBars data={hourData} /> : <div className="grid h-full place-items-center rounded-xl border border-dashed border-line text-sm text-ink-3">Pas encore assez de paiements.</div>}</div>
        </Reveal>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Section title="Par jour de la semaine">
          {weekdays.length ? <ul className="divide-y divide-line-2 text-sm">{weekdays.map((w) => { const avg = w.total / w.days; return (
            <li key={w.dow} className="flex items-center gap-3 px-5 py-3"><span className="w-24 font-medium">{DAYS[w.dow - 1]}</span>
              <span className="h-2 flex-1 overflow-hidden rounded-full bg-surface-2"><span className="block h-full rounded-full bg-accent" style={{ width: `${bestDay ? Math.round((avg / bestDay) * 100) : 0}%` }} /></span>
              <span className="num w-24 text-right">{eur(avg)}</span><span className="w-20 text-right text-xs text-ink-3">{w.days} jour(s)</span></li>); })}</ul>
            : <div className="p-5 text-center text-sm text-ink-3">Pas encore assez de paiements.</div>}
          <p className="border-t border-line px-5 py-3 text-xs text-ink-3">Encaissement moyen par jour travaillé, sur les 90 derniers jours.</p>
        </Section>
        <Section title="Moyens de paiement (mois)">
          {kinds.length ? <ul className="divide-y divide-line-2 text-sm">{kinds.map((k) => (
            <li key={k.kind ?? "?"} className="flex items-center gap-3 px-5 py-3"><span className="flex-1 font-medium">{paymentLabel(k.kind)}</span><span className="text-xs text-ink-3">{k.n} paiement(s)</span>
              <span className="num w-24 text-right">{eur(k.total)}</span><span className="num w-12 text-right text-ink-3">{kindTotal ? Math.round((k.total / kindTotal) * 100) : 0} %</span></li>))}</ul>
            : <div className="p-5 text-center text-sm text-ink-3">Aucun paiement ce mois-ci.</div>}
        </Section>
      </div>

      <Section title="Derniers paiements" className="mt-6">
        <div className="overflow-x-auto"><table className="table"><thead><tr><th>Date</th><th>Moyen</th><th>Statut</th><th className="text-right">Montant</th><th className="text-right">Encaissé</th></tr></thead>
          <tbody>{recent.map((r) => { const st = STATUS[r.status] ?? { label: r.status, chip: "chip-muted" }; return (
            <tr key={r.id}><td className="whitespace-nowrap text-ink-2">{when(r.paidAt)}</td>
              <td>{r.type !== "PAYMENT" ? "Remboursement" : paymentLabel(r.paymentType)}{r.paymentType !== "CASH" && cardLabel(r.cardType) && <span className="text-ink-3"> · {cardLabel(r.cardType)}</span>}{r.summary && <div className="max-w-xs truncate text-xs text-ink-3">{r.summary}</div>}</td>
              <td><span className={`chip ${st.chip}`}>{st.label}</span></td>
              <td className="num whitespace-nowrap text-right text-ink-2">{eur(r.amount)}</td><td className="num whitespace-nowrap text-right font-medium">{eur(r.netAmount)}</td></tr>); })}</tbody></table></div>
        <p className="border-t border-line px-5 py-3 text-xs text-ink-3">40 derniers paiements. « Encaissé » tient compte des remboursements ; un paiement échoué ou annulé compte pour 0.</p>
      </Section>
    </>) : configured && (
      <Empty title="Aucun paiement importé" icon="CreditCard">{state?.lastOkAt ? "SumUp ne renvoie aucun paiement depuis le 1er janvier de l'année dernière." : "Cliquez sur « Synchroniser maintenant » pour lancer le premier import."}</Empty>
    )}
  </>);
}
