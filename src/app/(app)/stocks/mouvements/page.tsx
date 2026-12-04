import { requireCtx } from "@/server/auth";
import { db } from "@/db";
import { movementHistory } from "@/server/stock";
import { PageHeader, Empty } from "@/components/ui";
import { MOVEMENT_LABEL } from "@/lib/labels";
import { human, type BaseUnit } from "@/lib/units";
import { D, eur } from "@/lib/decimal";

export const metadata = { title: "Mouvements de stock" };
export default async function MovementsPage() {
  const ctx = await requireCtx("stock.view");
  const rows = await movementHistory(db, ctx.establishmentId, 300);
  return (<>
    <PageHeader eyebrow="Stocks" title="Mouvements" subtitle="Registre complet et non modifiable des entrées et sorties (300 derniers)." />
    {!rows.length ? <Empty title="Aucun mouvement" icon="History" /> :
      <div className="card overflow-x-auto"><table className="table"><thead><tr><th>Date</th><th>Type</th><th>Article</th><th>Lot</th><th className="text-right">Quantité</th><th className="text-right">Valeur</th><th>Motif</th><th>Par</th></tr></thead>
        <tbody>{rows.map((m) => { const q = D(m.quantity as string); return (
          <tr key={m.id as string}><td className="whitespace-nowrap text-ink-2">{new Date(m.occurred_at as string).toLocaleString("fr-BE", { dateStyle: "short", timeStyle: "short" })}</td><td>{MOVEMENT_LABEL[m.type as string]}</td><td className="font-medium">{m.ingredient_name as string}</td><td className="text-ink-3">{(m.lot_number as string) ?? "—"}</td>
            <td className={`num text-right ${q.gt(0) ? "text-good" : "text-bad"}`}>{q.gt(0) ? "+" : ""}{human(q, m.base_unit as BaseUnit)}</td><td className="num text-right">{eur(q.mul(m.unit_cost_ht as string).abs())}</td><td className="text-ink-2">{(m.reason as string) ?? ""}</td><td className="text-ink-3">{(m.user_name as string) ?? "—"}</td></tr>); })}</tbody></table></div>}
  </>);
}
