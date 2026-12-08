import Link from "next/link";
import { eq } from "drizzle-orm";
import { requireCtx } from "@/server/auth";
import { db } from "@/db";
import { suppliers, storageLocations } from "@/db/schema";
import { loadIngredients, loadSettings } from "@/server/catalog";
import { stockSummary } from "@/server/stock";
import { PageHeader, Section, Stat, Icon, Empty } from "@/components/ui";
import { ActionForm } from "@/components/ActionForm";
import { Stagger } from "@/components/motion";
import { eur, D } from "@/lib/decimal";
import { human, UNITS, UNIT_LABEL, type BaseUnit } from "@/lib/units";
import { receiveAction, lossAction } from "./actions";
import { randomUUID } from "node:crypto";

export const metadata = { title: "Stocks" };

export default async function StocksPage({ searchParams }: { searchParams: Promise<{ ingredient?: string }> }) {
  const ctx = await requireCtx("stock.view");
  const sp = await searchParams;
  const [ings, stock, settings, sups, locs] = await Promise.all([loadIngredients(db, ctx.companyId), stockSummary(db, ctx.establishmentId), loadSettings(db, ctx),
    db.select().from(suppliers).where(eq(suppliers.companyId, ctx.companyId)), db.select().from(storageLocations).where(eq(storageLocations.establishmentId, ctx.establishmentId))]);
  const today = new Date(); const soon = new Date(today.getTime() + settings.expiryAlertDays * 86400000).toISOString().slice(0, 10);
  const rows = ings.map((i) => ({ i, s: stock.get(i.id) }));
  const value = [...stock.values()].reduce((a, s) => a.plus(s.value), D(0));
  const low = rows.filter(({ i, s }) => D(i.min_stock as string).gt(0) && (s?.usable ?? D(0)).lt(D(i.min_stock as string)));
  const expiring = rows.filter(({ s }) => s?.nextExpiry && s.nextExpiry <= soon);
  const inStock = rows.filter(({ s }) => s && (s.physical.gt(0) || s.reserved.gt(0)));
  const selectable = ings.filter((i) => !i.isPreparation);
  const baseHint = selectable.find((i) => i.id === sp.ingredient)?.baseUnit ?? "g";
  return (<>
    <PageHeader eyebrow="Cuisine" title="Stocks" subtitle="Le stock est calculé à partir des mouvements réels. Sorties en FEFO : la date limite la plus proche part en premier."
      actions={<><Link href="/stocks/inventaire" className="btn btn-primary btn-lg"><Icon name="ClipboardCheck" className="size-5" />Inventaire rapide</Link><Link href="/stocks/mouvements" className="btn btn-ghost btn-lg"><Icon name="History" className="size-5" />Mouvements</Link></>} />
    <Stagger className="mb-8 grid grid-cols-2 gap-4 lg:grid-cols-4">
      <Stat label="Valeur du stock (HT)" value={eur(value)} icon="Coins" featured />
      <Stat label="Articles en stock" value={inStock.length} icon="Boxes" hint={`sur ${ings.length} articles`} />
      <Stat label="Sous le minimum" value={low.length} tone={low.length ? "bad" : "good"} icon="TrendingDown" />
      <Stat label={`DLC ≤ ${settings.expiryAlertDays} j`} value={expiring.length} tone={expiring.length ? "warn" : "good"} icon="CalendarClock" />
    </Stagger>
    <div className="grid gap-6 xl:grid-cols-[1.5fr_1fr] [&>*]:min-w-0">
      <Section title="État du stock">
        {inStock.length === 0 ? <div className="p-5"><Empty title="Stock vide" icon="Package">Enregistrez votre première réception avec le formulaire. Le stock ne peut jamais être saisi « à la main » sans mouvement tracé.</Empty></div> :
          <div className="overflow-x-auto"><table className="table"><thead><tr><th>Article</th><th className="text-right">Physique</th><th className="text-right">Réservé</th><th className="text-right">Utilisable</th><th>Prochaine DLC</th><th className="text-right">Valeur</th></tr></thead>
            <tbody>{inStock.map(({ i, s }) => { const b = i.baseUnit as BaseUnit; const isLow = D(i.min_stock as string).gt(0) && s!.usable.lt(D(i.min_stock as string)); const exp = s!.nextExpiry && s!.nextExpiry <= soon; return (
              <tr key={i.id}><td><Link href={`/ingredients/${i.id}`} className="font-semibold hover:underline">{i.name}</Link>{i.isPreparation && <span className="chip chip-muted ml-2">prépa</span>}</td>
                <td className="num text-right">{human(s!.physical, b)}</td><td className="num text-right text-ink-3">{s!.reserved.gt(0) ? human(s!.reserved, b) : "—"}</td>
                <td className={`num text-right font-semibold ${isLow ? "text-bad" : ""}`}>{human(s!.usable, b)}</td>
                <td>{s!.nextExpiry ? <span className={exp ? "chip chip-warn" : "text-ink-2"}>{new Date(s!.nextExpiry).toLocaleDateString("fr-BE")}</span> : "—"}</td>
                <td className="num text-right">{eur(s!.value)}</td></tr>); })}</tbody></table></div>}
        {low.length > 0 && <div className="border-t border-line p-5 text-sm"><div className="mb-2 font-semibold text-bad">Sous le stock minimum</div><div className="flex flex-wrap gap-2">{low.map(({ i }) => <Link key={i.id} href={`/ingredients/${i.id}`} className="chip chip-bad">{i.name}</Link>)}</div></div>}
      </Section>
      <div className="space-y-6">
        <Section title={<span id="reception">Réception de marchandises</span>}>
          <ActionForm action={receiveAction} className="grid grid-cols-2 gap-3 p-5" submit="Enregistrer la réception" submitClass="btn btn-primary btn-lg col-span-2 w-full">
            <input type="hidden" name="clientId" value={randomUUID()} />
            <div className="col-span-2"><label className="label">Article</label><select name="ingredientId" required defaultValue={sp.ingredient ?? ""} className="select"><option value="">Choisir…</option>{selectable.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}</select></div>
            <div><label className="label">Quantité</label><input name="quantity" inputMode="decimal" required className="input" /></div>
            <div><label className="label">Unité</label><select name="unit" className="select" defaultValue={baseHint === "g" ? "kg" : baseHint === "ml" ? "l" : "pc"}>{UNITS.map((u) => <option key={u} value={u}>{UNIT_LABEL[u]}</option>)}</select></div>
            <div><label className="label">Prix total HTVA (€)</label><input name="priceHt" inputMode="decimal" className="input" placeholder="facultatif" /></div>
            <div><label className="label">TVA (%)</label><select name="vatRate" defaultValue="6" className="select"><option>6</option><option>12</option><option>21</option><option>0</option></select></div>
            <div><label className="label">DLC / DDM</label><input name="expiryDate" type="date" className="input" /></div>
            <div><label className="label">N° de lot</label><input name="lotNumber" className="input" /></div>
            <div><label className="label">Fournisseur</label><select name="supplierId" className="select"><option value="">—</option>{sups.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></div>
            <div><label className="label">Emplacement</label><select name="locationId" className="select">{locs.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</select></div>
          </ActionForm>
          <p className="px-5 pb-5 text-xs text-ink-3">Si un prix est saisi, il rejoint l&rsquo;historique des prix et actualise le food cost. L&rsquo;unité doit être compatible avec l&rsquo;article (g/kg, ml/L ou pièces).</p>
        </Section>
        <Section title="Perte / produit jeté">
          <ActionForm action={lossAction} className="grid grid-cols-2 gap-3 p-5" submit="Enregistrer la perte" submitClass="btn btn-danger btn-lg col-span-2 w-full">
            <div className="col-span-2"><label className="label">Article</label><select name="ingredientId" required className="select"><option value="">Choisir…</option>{inStock.map(({ i }) => <option key={i.id} value={i.id}>{i.name}</option>)}</select></div>
            <div><label className="label">Quantité</label><input name="quantity" inputMode="decimal" required className="input" /></div>
            <div><label className="label">Unité</label><select name="unit" className="select">{UNITS.map((u) => <option key={u} value={u}>{UNIT_LABEL[u]}</option>)}</select></div>
            <div className="col-span-2"><label className="label">Motif (obligatoire)</label><input name="reason" required className="input" placeholder="DLC dépassée, casse, chute au sol…" /></div>
          </ActionForm>
        </Section>
      </div>
    </div>
  </>);
}
