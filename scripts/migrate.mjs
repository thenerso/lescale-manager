// Applique les migrations versionnées (dossier drizzle/) au démarrage. Additif uniquement : aucune donnée supprimée.
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import { fileURLToPath } from "node:url";

const url = process.env.DATABASE_URL;
if (!url) { console.error("DATABASE_URL manquant : ajoutez-le dans les variables d'environnement de l'hébergeur."); process.exit(1); }
const local = /localhost|127\.0\.0\.1/.test(url);
const client = postgres(url, { max: 1, prepare: false, ssl: local ? false : "require", onnotice: () => {} });
try {
  await migrate(drizzle(client), { migrationsFolder: fileURLToPath(new URL("../drizzle", import.meta.url)) });
  console.log("Base de données à jour.");
} catch (e) { console.error("Échec des migrations :", e.message); process.exitCode = 1; }
finally { await client.end(); }
