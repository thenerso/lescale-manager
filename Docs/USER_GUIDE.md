# Guide d'utilisation

## Premier jour
1. **Premier lancement** : créez votre compte gérant.
2. **Paramètres** : vérifiez objectifs, régime TVA (avec votre comptable), commission SumUp, charges fixes.
3. **Ingrédients** : complétez les prix signalés « à compléter » (ou importez votre Google Sheets via **Import**).
4. **Fiches techniques** : complétez les quantités et mesurez les **rendements** des préparations (ex. poids de poulet pané cuit obtenu pour 1 kg cru). Tant qu'une fiche est incomplète, son food cost n'est pas affiché.

## Au quotidien
- **Réception** (Stocks) : article, quantité, prix total HT, DLC → le lot entre en stock et le prix rejoint l'historique.
- **Production** : tapez le nombre de produits du service → préparations à produire, besoins bruts, manquants, liste de courses, fiche imprimable. « Réserver le stock » bloque les quantités pour ce service.
- **Produire un lot** : consomme les ingrédients (plus courte DLC d'abord) et crée la préparation en stock.
- **Perte** : quantité + motif obligatoire.
- **Inventaire rapide** (téléphone) : saisissez ce que vous comptez ; les écarts sont corrigés et tracés.
- **Food cost** : classement des produits, alertes, prix conseillé ; **simulateur** dans chaque fiche complète.
- **Recherche** : Ctrl/Cmd + K.

## Paiements SumUp
1. Sur me.sumup.com : Paramètres › Pour les développeurs › Clés API › Créer, puis copier la clé secrète.
2. Créer le fichier `donnees-locales/sumup-cle.txt` dans le dossier de l'application et y coller la clé sur la première ligne.
3. Ouvrir **Encaissements** › « Synchroniser maintenant ». Ensuite l'import se fait seul toutes les 5 minutes tant que l'application tourne.

La page Encaissements montre les montants du jour, de la semaine et du mois, le ticket moyen, les heures d'affluence et les moyens de paiement ; le tableau de bord inclut ces paiements dans le chiffre d'affaires. L'import ne modifie rien chez SumUp.

## Demandes de food trucks
La page **Demandes** liste les appels à food trucks repérés en Wallonie (événements, emplacements communaux, plateformes de réservation), avec dates, conditions, contact et lien vers l'annonce. Pour chaque fiche, indiquez votre suivi (à contacter, candidature envoyée, acceptée, refusée, écartée) et vos notes. Les demandes reçues par téléphone s'ajoutent en bas de page. Vérifiez toujours les informations auprès de l'organisateur. La liste se complète en redemandant une recherche.

## Équipe
Paramètres › Équipe : créez un compte **Équipier** (stocks, production, inventaire — sans finances) ou **Responsable** (+ recettes, fournisseurs).

## Installer sur téléphone
iPhone : Safari › Partager › « Sur l'écran d'accueil ». Android : Chrome › menu › « Installer l'application ».
