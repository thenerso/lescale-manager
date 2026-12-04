import { UNITS, UNIT_LABEL } from "@/lib/units";

type Sup = { id: string; name: string };
type Vals = Partial<{ name: string; category: string; baseUnit: string; isPackaging: boolean; yieldRatio: string; lossRatio: string; allergens: string[]; halalCertified: boolean | null; storageConditions: string | null; shelfLifeDays: number | null; minStock: string; mainSupplierId: string | null; notes: string | null }>;
export const CATEGORIES = ["Épicerie", "Épicerie sucrée", "Frais", "Crèmerie", "Viandes", "Fruits & légumes", "Sauces", "Boissons", "Emballages", "Hygiène & entretien"];

const pct = (r?: string) => (r === undefined ? "" : String(Number(r) * 100));
export function IngredientFields({ v = {}, suppliers, withPrice = false }: { v?: Vals; suppliers: Sup[]; withPrice?: boolean }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div className="sm:col-span-2"><label className="label">Nom</label><input name="name" required defaultValue={v.name} className="input" /></div>
      <div><label className="label">Catégorie</label><input name="category" list="cats" defaultValue={v.category ?? "Épicerie"} className="input" /><datalist id="cats">{CATEGORIES.map((c) => <option key={c} value={c} />)}</datalist></div>
      {!v.baseUnit ? (
        <div><label className="label">Mesuré en</label><select name="baseUnit" className="select" defaultValue="g"><option value="g">Poids (g / kg)</option><option value="ml">Volume (ml / L)</option><option value="pc">Pièces</option></select></div>
      ) : <div><label className="label">Mesuré en</label><input disabled value={v.baseUnit === "g" ? "Poids (g / kg)" : v.baseUnit === "ml" ? "Volume (ml / L)" : "Pièces"} className="input opacity-70" /></div>}
      <div><label className="label">Fournisseur principal</label><select name="supplierId" defaultValue={v.mainSupplierId ?? ""} className="select"><option value="">—</option>{suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></div>
      <div><label className="label">Stock minimum (unité de base)</label><input name="minStock" inputMode="decimal" defaultValue={v.minStock && v.minStock !== "0" ? Number(v.minStock) : ""} className="input" placeholder="ex. 2000" /></div>
      <div><label className="label">Rendement après cuisson (%)</label><input name="yieldPct" inputMode="decimal" defaultValue={pct(v.yieldRatio) || "100"} className="input" /></div>
      <div><label className="label">Perte / parures (%)</label><input name="lossPct" inputMode="decimal" defaultValue={pct(v.lossRatio) || "0"} className="input" /></div>
      <div><label className="label">Allergènes (séparés par des virgules)</label><input name="allergens" defaultValue={v.allergens?.join(", ")} className="input" placeholder="Gluten, Lait…" /></div>
      <div><label className="label">Certification halal</label><select name="halal" defaultValue={v.halalCertified === true ? "yes" : v.halalCertified === false ? "no" : ""} className="select"><option value="">Non applicable</option><option value="yes">Certifié halal</option><option value="no">Non certifié</option></select></div>
      <div><label className="label">Conservation</label><input name="storage" defaultValue={v.storageConditions ?? ""} className="input" placeholder="0–4 °C" /></div>
      <div><label className="label">Durée de vie (jours)</label><input name="shelfLife" inputMode="numeric" defaultValue={v.shelfLifeDays ?? ""} className="input" /></div>
      <label className="flex items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" name="isPackaging" defaultChecked={v.isPackaging} className="size-4" /> Emballage (exclu du food cost alimentaire)</label>
      {withPrice && <PriceFields suppliers={suppliers} />}
      <div className="sm:col-span-2"><label className="label">Notes</label><textarea name="notes" defaultValue={v.notes ?? ""} rows={2} className="textarea" /></div>
    </div>
  );
}

export function PriceFields({ suppliers, base }: { suppliers: Sup[]; base?: string }) {
  const units = base ? UNITS.filter((u) => (base === "g" ? ["g", "kg"] : base === "ml" ? ["ml", "cl", "l"] : ["pc"]).includes(u)) : UNITS;
  return (
    <div className="grid gap-4 sm:col-span-2 sm:grid-cols-4">
      <div><label className="label">Prix HTVA (€)</label><input name="priceHt" inputMode="decimal" className="input" placeholder="20,66" /></div>
      <div><label className="label">Pour une quantité de</label><input name="purchaseQty" inputMode="decimal" className="input" placeholder="3" /></div>
      <div><label className="label">Unité d&rsquo;achat</label><select name="purchaseUnit" className="select">{units.map((u) => <option key={u} value={u}>{UNIT_LABEL[u]}</option>)}</select></div>
      <div><label className="label">TVA (%)</label><select name="vatRate" defaultValue="6" className="select"><option>6</option><option>12</option><option>21</option><option>0</option></select></div>
      {base && <div className="sm:col-span-4"><label className="label">Fournisseur</label><select name="supplierId" className="select"><option value="">—</option>{suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></div>}
    </div>
  );
}
