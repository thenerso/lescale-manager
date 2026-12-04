import { requireCtx } from "@/server/auth";
import { db } from "@/db";
import { loadIngredients } from "@/server/catalog";
import { stockSummary } from "@/server/stock";
import { PageHeader } from "@/components/ui";
import { InventoryForm } from "@/components/InventoryForm";

export const metadata = { title: "Inventaire rapide" };
export default async function InventoryPage() {
  const ctx = await requireCtx("stock.count");
  const [ings, stock] = await Promise.all([loadIngredients(db, ctx.companyId), stockSummary(db, ctx.establishmentId)]);
  const items = ings.map((i) => ({ id: i.id, name: i.name, category: i.category, baseUnit: i.baseUnit, expected: stock.get(i.id)?.physical.toString() ?? "0" }));
  return (<>
    <PageHeader eyebrow="Stocks" title="Inventaire rapide" subtitle="Saisissez seulement ce que vous comptez. Chaque écart devient un ajustement tracé ; les cases vides ne changent rien." />
    <InventoryForm items={items} />
  </>);
}
