/**
 * Lanceur LOCAL de L'ESCALE Manager (PC Windows/Mac/Linux) — aucune installation de PostgreSQL requise.
 * - Démarre un vrai PostgreSQL intégré (embedded-postgres) dans ./donnees-locales/postgres
 * - Génère une clé secrète locale une seule fois
 * - Applique les migrations puis lance l'application sur le port 3000, accessible sur le Wi-Fi local
 * Données : ./donnees-locales (à sauvegarder ; jamais envoyé sur GitHub).
 */
import EmbeddedPostgres from "embedded-postgres";
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { networkInterfaces } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dataDir = path.join(root, "donnees-locales");
const pgDir = path.join(dataDir, "postgres");
const secretFile = path.join(dataDir, "cle-secrete.txt");
const pwFile = path.join(dataDir, "mot-de-passe-base.txt");
const PG_PORT = Number(process.env.PG_PORT ?? 54329);
const APP_PORT = Number(process.env.PORT ?? 3000);
mkdirSync(dataDir, { recursive: true });

const secret = existsSync(secretFile) ? readFileSync(secretFile, "utf8").trim() : (() => { const s = randomBytes(48).toString("base64url"); writeFileSync(secretFile, s); return s; })();
const pgPassword = existsSync(pwFile) ? readFileSync(pwFile, "utf8").trim() : (() => { const s = randomBytes(24).toString("base64url"); writeFileSync(pwFile, s); return s; })();

const pg = new EmbeddedPostgres({ databaseDir: pgDir, user: "postgres", password: pgPassword, port: PG_PORT, persistent: true, onLog: () => {}, onError: (e) => console.error(String(e)) });
const firstRun = !existsSync(path.join(pgDir, "PG_VERSION"));
console.log("L'ESCALE Manager — démarrage de la base de données…");
if (firstRun) await pg.initialise();
await pg.start();
if (firstRun) await pg.createDatabase("lescale");

const env = { ...process.env, DATABASE_URL: `postgres://postgres:${encodeURIComponent(pgPassword)}@localhost:${PG_PORT}/lescale`, AUTH_SECRET: secret, COOKIE_SECURE: "false", NODE_ENV: "production", PORT: String(APP_PORT) };
const run = (cmd, args) => new Promise((res, rej) => { const p = spawn(cmd === "node" ? process.execPath : cmd, args, { cwd: root, env, stdio: "inherit" }); p.on("exit", (c) => (c === 0 ? res() : rej(new Error(`${cmd} a échoué (${c})`)))); });

try { await run("node", ["scripts/migrate.mjs"]); } catch (e) { console.error(e.message); await pg.stop(); process.exit(1); }

const ips = Object.values(networkInterfaces()).flat().filter((i) => i && i.family === "IPv4" && !i.internal).map((i) => i.address);
console.log(`\n  Ouvrir sur ce PC :        http://localhost:${APP_PORT}`);
for (const ip of ips) console.log(`  Téléphone (même Wi-Fi) :  http://${ip}:${APP_PORT}`);
console.log("\n  Laissez cette fenêtre ouverte. Fermez-la (ou Ctrl+C) pour arrêter.\n");

// Lance Next directement avec Node (pas via npx) : l'arrêt du lanceur arrête bien le serveur web.
const nextBin = path.join(root, "node_modules", "next", "dist", "bin", "next");
const app = spawn(process.execPath, [nextBin, "start", "-H", "0.0.0.0", "-p", String(APP_PORT)], { cwd: root, env, stdio: "inherit" });
let stopping = false;
const stop = async () => { if (stopping) return; stopping = true; app.kill(); await pg.stop().catch(() => {}); process.exit(0); };
process.on("SIGINT", stop); process.on("SIGTERM", stop); process.on("SIGHUP", stop); process.on("SIGBREAK", stop);
app.on("exit", stop);
