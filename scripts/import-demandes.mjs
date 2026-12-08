/**
 * Importe dans la base un fichier JSON de demandes de food trucks (résultat d'une recherche sur Internet).
 *   node scripts/import-demandes.mjs chemin/vers/demandes.json
 * Une fiche déjà connue (même lien + même titre) est mise à jour ; son suivi (statut, notes) n'est jamais touché.
 * Base : DATABASE_URL, sinon la base locale de donnees-locales/.
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import postgres from "postgres";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const file = process.argv[2];
if (!file || !existsSync(file)) { console.error("Fichier JSON introuvable. Usage : node scripts/import-demandes.mjs demandes.json"); process.exit(1); }
let url = process.env.DATABASE_URL;
if (!url) {
  const pw = path.join(root, "donnees-locales", "mot-de-passe-base.txt");
  if (!existsSync(pw)) { console.error("DATABASE_URL manquant et aucune base locale trouvée."); process.exit(1); }
  url = `postgres://postgres:${encodeURIComponent(readFileSync(pw, "utf8").trim())}@127.0.0.1:${process.env.PG_PORT ?? 54329}/lescale`;
}
const KINDS = ["evenement", "emplacement", "marche", "plateforme", "prive"];
const PROVINCES = ["Brabant wallon", "Hainaut", "Liège", "Luxembourg", "Namur", "Toute la Wallonie"];
const txt = (v, max = 2000) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null);
const day = (v) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) ? v : null);

const items = JSON.parse(readFileSync(file, "utf8").replace(/^﻿/, ""));
if (!Array.isArray(items)) { console.error("Le fichier doit contenir un tableau JSON."); process.exit(1); }
const local = /localhost|127\.0\.0\.1/.test(url);
const sql = postgres(url, { max: 1, prepare: false, ssl: local ? false : "require", onnotice: () => {} });
try {
  const [company] = await sql`select id from companies order by created_at limit 1`;
  if (!company) throw new Error("Aucune entreprise en base : créez d'abord le compte du gérant.");
  let added = 0, updated = 0; const skipped = [];
  for (const it of items) {
    const title = txt(it.title, 200), source = txt(it.source_url, 500);
    if (!title || !source || !/^https?:\/\//i.test(source)) { skipped.push(`${title ?? "(sans titre)"} : titre ou lien source manquant`); continue; }
    const province = PROVINCES.includes(it.province) ? it.province : null;
    const row = {
      company_id: company.id, title, kind: KINDS.includes(it.kind) ? it.kind : "evenement", organizer: txt(it.organizer, 200), city: txt(it.city, 120), province,
      starts_on: day(it.starts_on), ends_on: day(it.ends_on), deadline: day(it.deadline), details: txt(it.details), conditions: txt(it.conditions), contact: txt(it.contact, 300),
      source_url: source, source_name: txt(it.source_name, 120), origin: "recherche",
    };
    const [r] = await sql`insert into opportunities ${sql(row)}
      on conflict (company_id, source_url, title) do update set kind = excluded.kind, organizer = excluded.organizer, city = excluded.city, province = excluded.province,
        starts_on = excluded.starts_on, ends_on = excluded.ends_on, deadline = excluded.deadline, details = excluded.details, conditions = excluded.conditions,
        contact = excluded.contact, source_name = excluded.source_name, checked_at = now(), updated_at = now()
      returning (xmax = 0) as inserted`;
    if (r.inserted) added++; else updated++;
  }
  console.log(`Demandes : ${added} ajoutée(s), ${updated} mise(s) à jour, ${skipped.length} ignorée(s).`);
  for (const s of skipped) console.log("  ignorée — " + s);
} catch (e) { console.error("Import impossible :", e.message); process.exitCode = 1; }
finally { await sql.end(); }
