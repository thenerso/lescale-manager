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
