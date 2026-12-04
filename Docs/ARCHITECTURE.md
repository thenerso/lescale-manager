# Architecture

| Couche | Choix | Raison |
|---|---|---|
| Interface | Next.js 15 (App Router), React 19, TypeScript | SSR, actions serveur, PWA, un seul déploiement |
| Style | Tailwind CSS 4 + composants maison | Identité L'ESCALE précise, pas d'apparence « générique » ; shadcn non utilisé (registre externe inaccessible lors du développement), même philosophie |
| Graphiques | Recharts | demandé |
| Données | PostgreSQL 16 + Drizzle ORM + migrations SQL versionnées (`drizzle/`) | relationnel, transactions, `numeric` exact |
| Calcul | `src/lib/engine.ts` — moteur pur et déterministe, decimal.js | testable, aucune IA payante |
| Auth | Sessions JWT signées (jose) en cookie httpOnly, mots de passe bcrypt, rôles | fonctionne chez n'importe quel hébergeur ; compatible Supabase plus tard |
| Tests | Vitest (unitaires + scénarios sur vraie base) · Playwright (bout en bout) | |

## Organisation du code
```
src/
  db/          schema.ts (tables), migrate.ts, seed.ts (données réelles initiales)
  lib/         engine.ts (food cost, besoins), units.ts, decimal.ts, permissions.ts, session.ts
  server/      stock.ts (FEFO, réservations, inventaires), operations.ts (production, ventes, recettes versionnées),
               catalog.ts, importer.ts, auth.ts, context.ts (audit), safe.ts (messages d'erreur)
  app/(auth)   connexion, premier lancement
  app/(app)    tableau de bord, stocks, production, recettes, food-cost, ingrédients, fournisseurs, import, journal, paramètres
  components/  Shell (navigation), Planner, RecipeEditor, InventoryForm, Importer, Simulator, graphiques
tests/         engine.test.ts, scenarios.test.ts, e2e/smoke.py
```

## Flux de stock (anti double déduction)
- **Préparation** (pâte, poulet pané, poivrons cuits…) = recette + article de stock.
- **Production** d'un lot : consomme les matières (FEFO) → crée un lot de préparation valorisé au coût réel.
- **Vente** : consomme uniquement les composants directs du produit (préparations + ingrédients d'assemblage).
  Les matières des préparations ont déjà été sorties à la production : aucune double déduction.
- Stock **utilisable** = physique − réservations actives (services planifiés, plus tard événements).

## Multi-établissements
Toutes les tables opérationnelles portent `establishment_id` ; recettes et ingrédients sont au niveau `company`.
