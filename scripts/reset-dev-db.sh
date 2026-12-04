#!/bin/sh
# Réinitialise la base de DÉVELOPPEMENT locale (jamais la production).
psql -h localhost -U postgres -d lescale -qc "drop schema if exists public cascade; drop schema if exists drizzle cascade; create schema public;" 2>/dev/null
npx tsx src/db/migrate.ts && npx tsx src/db/seed.ts
