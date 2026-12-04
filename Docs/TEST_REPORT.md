# Rapport de tests — 2026-12-04

Commandes : `npm test` (Vitest, base `lescale_test` réinitialisée) · `python3 tests/e2e/smoke.py` (Chromium, serveur de production).

## Unitaires (7/7 ✅)
Emmental 3 kg à 20,66 € → 50 g = 0,3443 € · refus g↔ml · rendement + perte · 50 Bangkok (quantités nettes et brutes) · stock de préparation déduit · coût incomplet signalé · régime de franchise.

## Scénarios §28 sur PostgreSQL (14/14 ✅)
| # | Scénario | Résultat |
|---|---|---|
| 1 | Achat → entrée en stock | ✅ |
| 2 | Nouveau prix → food cost actualisé (+0,13825 € exactement) | ✅ |
| 3 | Recette à plusieurs sous-recettes | ✅ |
| 4 | 50 Bangkok : 3,5 kg / 1 kg / 2,5 kg / 2 kg ; cru 4,375 kg | ✅ |
| 5 | Production d'un lot → mouvements, coût réel FEFO, refus si stock insuffisant | ✅ |
| 6 | Vente sans double déduction | ✅ |
| 7 | Annulation tracée, contre-passation, motif obligatoire | ✅ |
| 8 | Perte FEFO, motif obligatoire, pas de négatif | ✅ |
| 10 | Réservation de stock (sans doublon) | ✅ |
| 14 | Vente rejouée + concurrente → aucun doublon | ✅ |
| 18 | Modifier prix/recette ne change pas l'historique ; versions | ✅ |
| — | Inventaire tracé, boucle de sous-recettes refusée, aucun lot négatif | ✅ |

Non couverts (modules des phases suivantes) : 9, 11 (devis/événement), 12, 13, 16, 17 (restauration de sauvegarde : procédure dans DEPLOYMENT.md, test à réaliser sur l'hébergement réel).

## Bout en bout navigateur ✅ — 0 erreur console
Premier lancement, 4 réceptions, perte, refus de production incomplète, plan 50 Bangkok + réservation, fiches, food cost, nouveau prix, inventaire, recherche, création d'équipier, **équipier refusé** sur tableau de bord / paramètres / food cost / journal / import / export (403), redirection des visiteurs non connectés, mode sombre, affichage mobile 390 px.
