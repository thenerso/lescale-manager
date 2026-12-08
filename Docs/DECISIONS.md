# Décisions et limitations

1. **Pas de Supabase imposé** : auth et données fonctionnent sur tout PostgreSQL. Supabase (ou Neon) peut fournir la base gérée ; aucun verrouillage fournisseur.
2. **Hébergement** : Hostinger Business/Cloud exécute Next.js, mais l'hébergement web Hostinger fournit MySQL, pas PostgreSQL → base PostgreSQL externe (Supabase/Neon) ou VPS Hostinger. Voir DEPLOYMENT.md.
3. **Préparations = articles de stock.** Évite toute double déduction (production consomme les matières, vente consomme les préparations).
4. **Vente jamais bloquée par un stock théorique insuffisant** pendant un rush : le disponible est prélevé et le manquant est tracé comme « écart de stock » dans le journal, à régulariser par inventaire. Toutes les autres sorties (production, perte) refusent un stock négatif.
5. **Food cost = coût matière ÷ prix HT** (assujetti). En franchise de TVA, la TVA d'achat est intégrée aux coûts et le prix encaissé est le revenu. NB : l'ancien calcul (2,55 € ≈ 20,4 % sur 12,50 €) était exprimé sur le prix TTC.
6. **Écarts de données à confirmer** : Saint-Malo 10 € (cahier des charges) vs 8,50 € (menu V4) ; composition Santorini différente sur lescale.be ; Bangkok « fromage râpé 50 g » vs emmental du menu V4 ; prix des crêpes repris du menu V4 (4 € / 7 €).
7. **Caisse et SCE (« caisse blanche »)** : un système de caisse certifié est obligatoire en horeca dès 25 000 € HT annuels de repas consommés sur place ; la vente à emporter est réputée exclue. La caisse interne (phase 4) ne sera pas présentée comme certifiée ; statut exact de L'ESCALE à valider avec le comptable.
8. **Anciens outils et Google Sheets** : accès protégé par connexion → non audités. Import CSV prévu (Fichier › Télécharger › CSV).
9. **Logo** : non téléchargeable depuis l'environnement de développement ; marque typographique provisoire.
10. **shadcn/ui** non utilisé : composants équivalents écrits sur mesure.
11. **SumUp : import en lecture seule, sans notification.** SumUp ne prévient pas des paiements sur terminal (webhooks réservés aux paiements en ligne) : le site interroge l'historique (`/v2.1/merchants/{code}/transactions/history`) toutes les 5 minutes et sur demande. Le chiffre d'affaires du tableau de bord additionne les ventes de la caisse interne et les paiements SumUp ; la marge brute reste calculée sur les seules ventes détaillées (un paiement SumUp n'a pas de coût de revient) et la TVA des paiements SumUp est estimée au taux par défaut. **À la mise en service de la caisse interne (phase 4), rattacher chaque paiement SumUp à sa vente pour ne pas compter deux fois.**
12. **Clé API SumUp hors base** : lue dans `SUMUP_API_KEY` ou dans `donnees-locales/sumup-cle.txt` (2e ligne facultative : code marchand). Jamais stockée en base, exportée ni affichée.
