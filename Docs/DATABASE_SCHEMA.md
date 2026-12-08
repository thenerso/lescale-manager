# Schéma de base de données

Source : `src/db/schema.ts` · migrations : `drizzle/` (générées par `npm run db:generate`, appliquées par `npm run db:migrate`).

| Table | Rôle |
|---|---|
| companies, establishments, settings | entreprise, établissements, paramètres modifiables (objectifs, TVA, seuils) |
| users, audit_log | comptes et rôles ; journal non modifiable (avant/après en JSON) |
| suppliers, ingredient_suppliers | fournisseurs |
| ingredients | tout article stockable : matière, emballage, boisson, **préparation maison** (`is_preparation`) |
| ingredient_prices | historique des prix — jamais modifié ; `unit_cost_ht` figé par unité de base (g, ml, pc) |
| storage_locations, lots | emplacements ; lots avec n°, DLC, coût d'entrée |
| stock_movements | **source du stock** ; `client_id` UNIQUE = idempotence de la synchronisation |
| stock_reservations | réservations (service planifié, événement) |
| inventories, inventory_lines | prévues pour inventaires multi-étapes (l'inventaire rapide actuel écrit directement des ajustements) |
| recipes, recipe_lines, recipe_versions | fiches techniques ; chaque modification archive la version précédente |
| production_plans, production_plan_lines, productions | planification de service et lots produits |
| sales, sale_lines | ventes : coût de revient figé (`cost_snapshot_ht`, `unit_cost_ht`) ; `client_id` UNIQUE |
| sumup_transactions, sumup_state | paiements importés de SumUp (`sumup_id` UNIQUE = import idempotent ; `net_amount` = encaissé après remboursement) ; état de la synchronisation. La clé API n'est jamais en base |
| opportunities | demandes de food trucks repérées sur Internet ou saisies à la main ; (`company_id`, `source_url`, `title`) UNIQUE = une nouvelle recherche met la fiche à jour sans toucher au suivi (`status`, `notes`) |
| import_runs | rapports d'import |

Conventions : montants `numeric(14,4)`, coûts unitaires `numeric(16,8)`, quantités en unité de base, UUID partout.
