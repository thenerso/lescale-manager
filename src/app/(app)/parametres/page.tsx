import { eq } from "drizzle-orm";
import { requireCtx } from "@/server/auth";
import { db } from "@/db";
import { users } from "@/db/schema";
import { loadSettings } from "@/server/catalog";
import { PageHeader, Section } from "@/components/ui";
import { ActionForm } from "@/components/ActionForm";
import { ROLE_LABEL } from "@/lib/permissions";
import { saveSettings, createUser, toggleUser } from "./actions";

export const metadata = { title: "Paramètres" };
const F = ({ name, label, v, hint }: { name: string; label: string; v: string | number; hint?: string }) => (
  <div><label className="label">{label}</label><input name={name} defaultValue={String(v)} inputMode="decimal" className="input" />{hint && <p className="mt-1 text-xs text-ink-3">{hint}</p>}</div>);

export default async function SettingsPage() {
  const ctx = await requireCtx("settings.edit");
  const [s, team] = await Promise.all([loadSettings(db, ctx), db.select().from(users).where(eq(users.companyId, ctx.companyId)).orderBy(users.createdAt)]);
  return (<>
    <PageHeader eyebrow="Administration" title="Paramètres" subtitle="Objectifs, fiscalité et seuils. Toute modification est tracée dans le journal d'audit." />
    <div className="grid gap-6 xl:grid-cols-[1.4fr_1fr] [&>*]:min-w-0">
      <Section title="Entreprise & calculs">
        <ActionForm action={saveSettings} reset={false} className="grid gap-4 p-5 sm:grid-cols-2" submit="Enregistrer les paramètres" submitClass="btn btn-primary sm:col-span-2">
          <F name="monthlyRevenueTarget" label="Objectif de CA mensuel (€)" v={s.monthlyRevenueTarget} />
          <F name="averageTicketTarget" label="Ticket moyen cible (€)" v={s.averageTicketTarget} />
          <F name="dailyProductionTarget" label="Production journalière (pièces)" v={s.dailyProductionTarget} />
          <F name="startingCash" label="Trésorerie de départ (€)" v={s.startingCash} />
          <div><label className="label">Régime de TVA</label><select name="vatRegime" defaultValue={s.vatRegime} className="select"><option value="assujetti">Assujetti (TVA récupérable — coûts HTVA)</option><option value="franchise">Franchise (TVA non récupérable — incluse dans les coûts)</option></select><p className="mt-1 text-xs text-ink-3">À valider avec votre comptable.</p></div>
          <F name="defaultSaleVatRate" label="TVA de vente par défaut (%)" v={s.defaultSaleVatRate} hint="6 % vente à emporter au food truck ; 12 % prestation traiteur (à confirmer)." />
          <F name="targetFoodCostPct" label="Food cost cible (%)" v={s.targetFoodCostPct} hint="Sert au prix de vente conseillé." />
          <F name="foodCostAlertPct" label="Alerte food cost au-delà de (%)" v={s.foodCostAlertPct} />
          <F name="paymentCommissionPct" label="Commission de paiement (%)" v={s.paymentCommissionPct} hint="SumUp indicatif : 1,69 % — à confirmer." />
          <F name="monthlyFixedCosts" label="Charges fixes mensuelles (€)" v={s.monthlyFixedCosts} hint="Pour le seuil de rentabilité. Références à confirmer : carburant 250 €, assurances ≈ 71,67 €, gaz 4 × 37,20 €." />
          <F name="expiryAlertDays" label="Alerte DLC (jours avant)" v={s.expiryAlertDays} />
        </ActionForm>
      </Section>
      <div className="space-y-6">
        <Section title="Équipe & accès">
          <ul className="divide-y divide-line-2">{team.map((u) => (
            <li key={u.id} className="flex items-center gap-3 px-5 py-3 text-sm"><div className="flex-1"><div className="font-medium">{u.name} {!u.active && <span className="chip chip-muted ml-1">désactivé</span>}</div><div className="text-ink-3">{u.email} · {ROLE_LABEL[u.role]}</div></div>
              {u.id !== ctx.userId && <form action={toggleUser.bind(null, u.id)}><button className="btn btn-ghost">{u.active ? "Désactiver" : "Réactiver"}</button></form>}</li>))}</ul>
          <ActionForm action={createUser} className="grid grid-cols-2 gap-3 border-t border-line p-5" submit="Créer le compte" submitClass="btn btn-primary col-span-2">
            <div className="col-span-2 text-sm font-semibold">Nouveau compte</div>
            <div><label className="label">Nom</label><input name="name" required className="input" /></div>
            <div><label className="label">Rôle</label><select name="role" className="select"><option value="staff">Équipier — service, stocks, production</option><option value="manager">Responsable — + recettes, fournisseurs</option></select></div>
            <div><label className="label">Email</label><input name="email" type="email" required className="input" /></div>
            <div><label className="label">Mot de passe initial</label><input name="password" type="password" minLength={10} required className="input" /></div>
          </ActionForm>
          <p className="px-5 pb-5 text-xs text-ink-3">Un équipier n&rsquo;a jamais accès aux finances, au tableau de bord, aux paramètres ni aux exports.</p>
        </Section>
        <Section title="Données"><div className="space-y-3 p-5 text-sm"><a href="/api/export" className="btn btn-ghost w-full">Télécharger une sauvegarde complète (JSON)</a><p className="text-ink-3">Les sauvegardes automatiques de la base sont assurées côté hébergement (voir Docs/DEPLOYMENT.md).</p></div></Section>
      </div>
    </div>
  </>);
}
