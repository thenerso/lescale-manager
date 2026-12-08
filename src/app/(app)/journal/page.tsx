import { desc, eq } from "drizzle-orm";
import { requireCtx } from "@/server/auth";
import { db } from "@/db";
import { auditLog, users } from "@/db/schema";
import { PageHeader } from "@/components/ui";

export const metadata = { title: "Journal d'audit" };
const ENTITY: Record<string, string> = { stock: "Stock", ingredient: "Ingrédient", ingredient_price: "Prix", recipe: "Recette", production: "Production", sale: "Vente", plan: "Plan de production", reservation: "Réservation", settings: "Paramètres", user: "Utilisateur", supplier: "Fournisseur", import: "Import", opportunity: "Demande de food truck", stock_discrepancy: "Écart de stock" };
export default async function JournalPage() {
  const ctx = await requireCtx("settings.edit");
  const rows = await db.select({ a: auditLog, u: users.name }).from(auditLog).leftJoin(users, eq(users.id, auditLog.userId)).where(eq(auditLog.establishmentId, ctx.establishmentId)).orderBy(desc(auditLog.createdAt)).limit(300);
  return (<>
    <PageHeader eyebrow="Administration" title="Journal d'audit" subtitle="Historique non modifiable de toutes les opérations sensibles (300 dernières)." />
    <div className="card overflow-x-auto"><table className="table"><thead><tr><th>Date</th><th>Utilisateur</th><th>Élément</th><th>Action</th><th>Détail</th></tr></thead>
      <tbody>{rows.map(({ a, u }) => <tr key={a.id}><td className="whitespace-nowrap text-ink-2">{a.createdAt.toLocaleString("fr-BE", { dateStyle: "short", timeStyle: "short" })}</td><td>{u ?? "—"}</td><td>{ENTITY[a.entity] ?? a.entity}</td><td><span className={`chip ${a.entity === "stock_discrepancy" ? "chip-warn" : "chip-muted"}`}>{a.action}</span></td>
        <td className="max-w-md truncate font-mono text-xs text-ink-3" title={JSON.stringify(a.after)}>{a.after ? JSON.stringify(a.after).slice(0, 140) : ""}</td></tr>)}</tbody></table></div>
  </>);
}
