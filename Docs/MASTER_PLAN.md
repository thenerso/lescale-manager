# L'ESCALE MANAGER — Plan directeur

Logiciel de gestion professionnel pour L'ESCALE (food truck de galettes et crêpes, Braine-l'Alleud).
**Une seule source de vérité** : la base PostgreSQL. Les anciens outils (sites ChatGPT, Google Sheets) sont repris par import CSV puis abandonnés pour éviter les conflits de synchronisation.

## Principes non négociables
1. Aucune donnée inventée : prix et quantités inconnus restent « à compléter » et sont signalés partout.
2. Le stock n'est jamais un nombre modifiable : c'est la somme de mouvements tracés.
3. Aucun calcul approximatif masqué : un coût incomplet est affiché comme tel et les marges ne sont pas présentées.
4. L'historique ne change jamais : ventes et productions figent leur coût.
5. Aucune intégration ni module déclaré terminé sans tests.

## Phases (cf. ROADMAP.md)
1. Fondations ✅ · 2. Gestion alimentaire ✅ (cœur) · 3. Commercial · 4. Opérationnel (caisse) · 5. Finances · 6. Avancé · 7. Validation finale.
