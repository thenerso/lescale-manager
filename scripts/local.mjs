/**
 * Lanceur LOCAL de L'ESCALE Manager (Windows / Mac / Linux) — aucune installation de PostgreSQL requise.
 * - Utilise les binaires PostgreSQL fournis par le paquet npm @embedded-postgres/<plateforme>
 * - Pilote la base avec pg_ctl (l'outil officiel), qui fonctionne aussi depuis un compte administrateur Windows
 * - Base écoutant uniquement sur cet ordinateur (127.0.0.1) ; l'application est accessible sur le Wi-Fi local
 * Données : ./donnees-locales (à sauvegarder ; jamais envoyé sur GitHub).
 */
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync, unlinkSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { networkInterfaces, tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import postgres from "postgres";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dataDir = path.join(root, "donnees-locales");
const pgDir = path.join(dataDir, "postgres");
const PG_PORT = Number(process.env.PG_PORT ?? 54329);
const APP_PORT = Number(process.env.PORT ?? 3100);
const exe = process.platform === "win32" ? ".exe" : "";
const bin = path.join(root, "node_modules", "@embedded-postgres", `${process.platform === "win32" ? "windows" : process.platform}-${process.arch}`, "native", "bin");
if (!existsSync(path.join(bin, `pg_ctl${exe}`))) { console.error(`PostgreSQL intégré introuvable (${bin}). Relancez l'installation : npm ci`); process.exit(1); }
mkdirSync(dataDir, { recursive: true });
// Recrée les liens des bibliothèques PostgreSQL si npm a bloqué le script d'installation du paquet (sans effet sinon).
const hydrate = path.join(bin, "..", "..", "scripts", "hydrate-symlinks.js");
if (existsSync(hydrate)) spawnSync(process.execPath, [hydrate], { stdio: "ignore" });

const keep = (file, make) => { const f = path.join(dataDir, file); if (existsSync(f)) return readFileSync(f, "utf8").trim(); const v = make(); writeFileSync(f, v); return v; };
const secret = keep("cle-secrete.txt", () => randomBytes(48).toString("base64url"));
const pgPassword = keep("mot-de-passe-base.txt", () => randomBytes(24).toString("base64url"));
// stdio "ignore" pour pg_ctl : sous Windows, le serveur hérite des canaux de sortie et bloquerait l'attente.
const tool = (name, args, quiet = false) => spawnSync(path.join(bin, name + exe), args, quiet ? { stdio: "ignore", windowsHide: true } : { encoding: "utf8", windowsHide: true });

console.log("L'ESCALE Manager — démarrage de la base de données…");
if (!existsSync(path.join(pgDir, "PG_VERSION"))) {
  const pw = path.join(tmpdir(), `escale-pw-${process.pid}`);
  writeFileSync(pw, pgPassword);
  const r = tool("initdb", ["-D", pgDir, "-U", "postgres", "--auth=scram-sha-256", `--pwfile=${pw}`, "-E", "UTF8", "--locale=C"]);
  unlinkSync(pw);
  if (r.status !== 0) { console.error("Création de la base impossible :\n" + r.stderr); process.exit(1); }
}
const ctl = (...a) => tool("pg_ctl", ["-D", pgDir, ...a], true);
if (ctl("status").status !== 0) {
  const r = ctl("-w", "-t", "60", "-l", path.join(dataDir, "postgres.log"), "-o", `-p ${PG_PORT} -h 127.0.0.1`, "start");
  if (r.status !== 0) { console.error("La base de données n'a pas démarré. Détails : donnees-locales/postgres.log"); process.exit(1); }
}
const stopDb = () => ctl("-m", "fast", "-w", "stop");

const admin = postgres(`postgres://postgres:${encodeURIComponent(pgPassword)}@127.0.0.1:${PG_PORT}/postgres`, { max: 1, onnotice: () => {} });
const exists = await admin`select 1 from pg_database where datname = 'lescale'`;
if (!exists.length) await admin.unsafe("create database lescale");
await admin.end();

const env = { ...process.env, DATABASE_URL: `postgres://postgres:${encodeURIComponent(pgPassword)}@127.0.0.1:${PG_PORT}/lescale`, AUTH_SECRET: secret, COOKIE_SECURE: "false", NODE_ENV: "production", PORT: String(APP_PORT) };
const mig = spawnSync(process.execPath, [path.join(root, "scripts", "migrate.mjs")], { cwd: root, env, stdio: "inherit" });
if (mig.status !== 0) { stopDb(); process.exit(1); }

const ips = Object.values(networkInterfaces()).flat().filter((i) => i && i.family === "IPv4" && !i.internal).map((i) => i.address)
  .sort((a, b) => Number(!a.startsWith("192.168.")) - Number(!b.startsWith("192.168.")));
console.log(`\n  Ouvrir sur ce PC :        http://localhost:${APP_PORT}`);
for (const ip of ips) console.log(`  Téléphone (même Wi-Fi) :  http://${ip}:${APP_PORT}`);
console.log("\n  Laissez cette fenêtre ouverte. Fermez-la (ou Ctrl+C) pour arrêter.\n");

// Next lancé directement avec Node : l'arrêt du lanceur arrête bien le serveur web.
const nextBin = path.join(root, "node_modules", "next", "dist", "bin", "next");
const app = spawn(process.execPath, [nextBin, "start", "-H", "0.0.0.0", "-p", String(APP_PORT)], { cwd: root, env, stdio: "inherit" });
let stopping = false;
const stop = () => { if (stopping) return; stopping = true; try { app.kill(); } catch {} stopDb(); process.exit(0); };
for (const s of ["SIGINT", "SIGTERM", "SIGHUP", "SIGBREAK"]) process.on(s, stop);
app.on("exit", stop);
