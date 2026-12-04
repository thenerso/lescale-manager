# Déploiement

## Pré-requis
- Node.js 20+ · une base **PostgreSQL 14+**.
- Variables : `DATABASE_URL`, `AUTH_SECRET` (`openssl rand -base64 48`).

## Option recommandée : Hostinger (Node.js) + PostgreSQL géré
1. Créer une base PostgreSQL gérée (Supabase ou Neon, région UE) et activer leurs sauvegardes automatiques.
2. Hostinger hPanel › Sites › Ajouter › Application web Node.js (plan Business ou Cloud) › importer le dépôt GitHub.
3. Build : `npm ci && npm run db:migrate && npm run build` · Start : `npm start`.
4. Renseigner `DATABASE_URL` et `AUTH_SECRET` dans les variables d'environnement Hostinger.
5. Domaine : `manager.lescale.be` — **à créer par vous** (enregistrement DNS) ; la configuration DNS existante n'a pas été modifiée.
6. Ouvrir l'URL → écran « Premier lancement » → créer le compte gérant.

Alternative : VPS Hostinger avec PostgreSQL installé (plus de maintenance).

## Sauvegarde / restauration
- Automatique : sauvegardes quotidiennes du fournisseur PostgreSQL.
- Manuelle : `pg_dump "$DATABASE_URL" -Fc -f lescale-AAAA-MM-JJ.dump` ; restauration : `pg_restore -d "$NOUVELLE_URL" --clean lescale-….dump`.
- Lisible : Paramètres › Télécharger une sauvegarde complète (JSON).

## Mises à jour
Les migrations sont additives et versionnées (`drizzle/`). `npm run db:migrate` avant chaque démarrage ; jamais de suppression de données.

## Développement local
```
cp .env.example .env.local   # renseigner les valeurs
npm install && npm run db:migrate && npm run db:seed && npm run dev
npm test                      # base de test dédiée (TEST_DATABASE_URL)
```
