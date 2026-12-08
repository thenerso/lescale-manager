import { NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { getSession } from "@/server/auth";
import { can } from "@/lib/permissions";

/** Sauvegarde complète lisible (JSON) de toutes les tables métier de l'entreprise. Réservé au gérant. */
const TABLES = ["companies", "establishments", "settings", "suppliers", "ingredients", "ingredient_prices", "storage_locations", "lots", "stock_movements", "stock_reservations", "recipes", "recipe_lines", "recipe_versions", "production_plans", "production_plan_lines", "productions", "sales", "sale_lines", "sumup_transactions", "sumup_state", "opportunities", "import_runs", "audit_log"];
export async function GET() {
  const s = await getSession();
  if (!s || !can(s.role, "settings.edit")) return NextResponse.json({ error: "Accès refusé" }, { status: 403 });
  const out: Record<string, unknown> = { exportedAt: new Date().toISOString(), app: "L'ESCALE Manager", schemaVersion: 1 };
  for (const t of TABLES) out[t] = await db.execute(sql.raw(`select * from ${t}`));
  return new NextResponse(JSON.stringify(out, null, 2), { headers: { "Content-Type": "application/json", "Content-Disposition": `attachment; filename="lescale-sauvegarde-${new Date().toISOString().slice(0, 10)}.json"` } });
}
