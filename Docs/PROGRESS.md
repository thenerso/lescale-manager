# Avancement

## 2026-12-04 — Phases 1 et 2 (cœur)
**Terminé et testé**
- Base PostgreSQL (22 tables), migration versionnée `0000_init`, données initiales réelles (carte, préparations, prix connus).
- Authentification (premier lancement → compte gérant), rôles Gérant / Responsable / Équipier, journal d'audit.
- Moteur de calcul : conversions g/kg/ml/L/pc, rendements et pertes, sous-recettes imbriquées (anti-boucle), food cost vs coût complet, TVA assujetti/franchise, prix conseillé, seuil de rentabilité.
- Stocks : réceptions (lot, DLC, prix → historique), FEFO, pertes motivées, inventaire rapide mobile, réservations, valorisation, interdiction des stocks négatifs.
- Production : planification (ex. 50 Bangkok → 3,5 kg poulet pané, 1 kg oignons, 2,5 kg fromage, 2 kg poivrons cuits), conversion cuit → cru, manquants, liste de courses, fiche imprimable J-2/J-1/J/après ; production de lots.
- Ventes (moteur) : idempotence hors ligne, coûts figés, annulation tracée — interface caisse en phase 4.
- Écrans : tableau de bord, stocks, mouvements, inventaire, production, fiches techniques (éditeur + simulateur + versions), food cost, ingrédients, fournisseurs (comparateur), import CSV (analyse à blanc), paramètres & équipe, journal, export JSON complet, PWA installable.

**Bugs détectés et corrigés pendant les tests** : coût « 0 € » et marge gonflée affichés quand une fiche est incomplète (désormais « non calculable ») ; débordement horizontal du planificateur sur téléphone ; ouverture de la recherche avant hydratation.

**Limitations** : voir DECISIONS.md et la section « À compléter » de l'application (16 prix et toutes les quantités non communiquées).
