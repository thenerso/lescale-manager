import { eq, sql } from "drizzle-orm";
import { requireCtx } from "@/server/auth";
import { db } from "@/db";
import { suppliers } from "@/db/schema";
import { PageHeader, Section, Empty } from "@/components/ui";
import { ActionForm } from "@/components/ActionForm";
import { eur, D } from "@/lib/decimal";
import { costPerDisplayUnit, perUnitLabel, type BaseUnit } from "@/lib/units";
import { createSupplier } from "./actions";

export const metadata = { title: "Fournisseurs" };
export default async function SuppliersPage() {
  const ctx = await requireCtx("suppliers.edit");
  const sups = await db.select().from(suppliers).where(eq(suppliers.companyId, ctx.companyId)).orderBy(suppliers.name);
  // Comparateur : dernier prix connu par couple ingrédient × fournisseur, à unité équivalente.
  const cmp = (await db.execute(sql`
    select distinct on (ip.ingredient_id, ip.supplier_id) i.id ingredient_id, i.name, i.base_unit, s.name supplier, s.delivery_fee, ip.unit_cost_ht, ip.effective_at
    from ingredient_prices ip join ingredients i on i.id = ip.ingredient_id join suppliers s on s.id = ip.supplier_id
    where i.company_id = ${ctx.companyId}
    order by ip.ingredient_id, ip.supplier_id, ip.effective_at desc`)) as unknown as { ingredient_id: string; name: string; base_unit: BaseUnit; supplier: string; delivery_fee: string | null; unit_cost_ht: string; effective_at: string }[];
  const byIng = new Map<string, typeof cmp>();
  for (const r of cmp) byIng.set(r.ingredient_id, [...(byIng.get(r.ingredient_id) ?? []), r]);
  const multi = [...byIng.values()].filter((l) => l.length > 1);
  return (<>
    <PageHeader eyebrow="Achats" title="Fournisseurs" subtitle="Coordonnées, conditions et comparaison des prix à unité équivalente." />
    <div className="grid gap-6 xl:grid-cols-[1.4fr_1fr] [&>*]:min-w-0">
      <div className="space-y-6">
        <Section title="Carnet fournisseurs">
          {sups.length ? <ul className="divide-y divide-line-2">{sups.map((s) => (
            <li key={s.id} id={s.id} className="px-5 py-4"><div className="flex flex-wrap items-baseline justify-between gap-2"><div className="font-display text-lg">{s.name}</div>{s.certifications && <span className="chip chip-good">{s.certifications}</span>}</div>
              <div className="mt-1 grid gap-x-6 gap-y-1 text-sm text-ink-2 sm:grid-cols-2">{s.contactName && <span>Contact : {s.contactName}</span>}{s.phone && <a href={`tel:${s.phone}`}>{s.phone}</a>}{s.email && <a href={`mailto:${s.email}`}>{s.email}</a>}{s.website && <a href={s.website} target="_blank" rel="noreferrer">{s.website}</a>}
                {s.deliveryFee && <span>Livraison : {eur(s.deliveryFee)}</span>}{s.minimumOrder && <span>Minimum : {eur(s.minimumOrder)}</span>}{s.leadTimeDays !== null && <span>Délai : {s.leadTimeDays} j</span>}</div>
              {s.notes && <p className="mt-2 text-sm text-ink-3">{s.notes}</p>}</li>))}</ul> : <div className="p-5"><Empty title="Aucun fournisseur" icon="Truck" /></div>}
        </Section>
        <Section title="Comparateur de prix">
          {multi.length ? <div className="divide-y divide-line">{multi.map((l) => { const best = l.reduce((a, b) => (D(a.unit_cost_ht).lte(b.unit_cost_ht) ? a : b)); return (
            <div key={l[0].ingredient_id} className="px-5 py-4"><div className="mb-2 font-semibold">{l[0].name}</div>
              <ul className="space-y-1 text-sm">{l.map((r) => <li key={r.supplier} className="flex justify-between"><span>{r.supplier}{r === best && <span className="chip chip-good ml-2">meilleur prix</span>}</span><span className="num">{eur(costPerDisplayUnit(r.unit_cost_ht, r.base_unit), 3)} / {perUnitLabel(r.base_unit)}{r.delivery_fee && <span className="text-ink-3"> + livraison {eur(r.delivery_fee)}</span>}</span></li>)}</ul></div>); })}</div>
            : <p className="p-5 text-sm text-ink-3">Le comparateur s&rsquo;active dès qu&rsquo;un ingrédient a des prix chez au moins deux fournisseurs (saisis à la réception ou dans la fiche ingrédient).</p>}
        </Section>
      </div>
      <Section title="Nouveau fournisseur">
        <ActionForm action={createSupplier} className="grid grid-cols-2 gap-3 p-5" submit="Ajouter" submitClass="btn btn-primary col-span-2">
          <div className="col-span-2"><label className="label">Nom</label><input name="name" required className="input" /></div>
          <div><label className="label">Contact</label><input name="contactName" className="input" /></div><div><label className="label">Téléphone</label><input name="phone" className="input" /></div>
          <div><label className="label">Email</label><input name="email" type="email" className="input" /></div><div><label className="label">Site</label><input name="website" className="input" /></div>
          <div className="col-span-2"><label className="label">Adresse</label><input name="address" className="input" /></div>
          <div><label className="label">Frais de livraison (€)</label><input name="deliveryFee" inputMode="decimal" className="input" /></div><div><label className="label">Minimum de commande (€)</label><input name="minimumOrder" inputMode="decimal" className="input" /></div>
          <div><label className="label">Délai (jours)</label><input name="leadTimeDays" inputMode="numeric" className="input" /></div><div><label className="label">Certifications</label><input name="certifications" className="input" placeholder="Halal, Bio…" /></div>
          <div className="col-span-2"><label className="label">Notes</label><textarea name="notes" rows={2} className="textarea" /></div>
        </ActionForm>
      </Section>
    </div>
  </>);
}
