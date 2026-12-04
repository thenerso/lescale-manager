import { NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { getSession } from "@/server/auth";

export async function GET(req: Request) {
  const s = await getSession();
  if (!s) return NextResponse.json({ error: "Non authentifié" }, { status: 401 });
  const q = new URL(req.url).searchParams.get("q")?.trim() ?? "";
  if (q.length < 2) return NextResponse.json({ hits: [] });
  const like = `%${q.normalize("NFD").replace(/[̀-ͯ]/g, "")}%`;
  const norm = (c: string) => sql.raw(`translate(lower(${c}), 'àâäéèêëîïôöùûüçœ', 'aaaeeeeiioouuuco')`);
  const rows = (await db.execute(sql`
    (select 'Recette' as type, name as label, case kind when 'product' then 'Produit' else 'Préparation' end as sub, '/recettes/' || id as href from recipes where company_id = ${s.cid} and ${norm("name")} like lower(${like}) limit 6)
    union all
    (select 'Ingrédient', name, category, '/ingredients/' || id from ingredients where company_id = ${s.cid} and is_preparation = false and archived = false and ${norm("name")} like lower(${like}) limit 6)
    union all
    (select 'Fournisseur', name, coalesce(contact_name,''), '/fournisseurs#' || id from suppliers where company_id = ${s.cid} and ${norm("name")} like lower(${like}) limit 4)
  `)) as unknown as { type: string; label: string; sub: string; href: string }[];
  return NextResponse.json({ hits: rows });
}
