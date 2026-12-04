# Design system

- **Couleurs** : bleu marine `#19354A` (marque), beige crème `#F5EFE4`, blanc cassé `#FAF8F3` (fond), bleu secondaire `#53758D` (accent), vert discret (positif), rouge doux (alertes), ambre (à compléter). **Aucun doré.**
- **Mode sombre** : variables CSS inversées (`.dark`), choix mémorisé ; suit le système par défaut.
- **Typographie** : Fraunces (titres, chiffres clés — caractère éditorial), Manrope (interface), chiffres tabulaires. Polices auto-hébergées (aucun appel externe).
- **Composants** (`globals.css`, `components/ui.tsx`) : `card`, `btn` / `btn-lg` (56 px, utilisable en service), `input`, `chip-good|bad|warn|muted`, `table`, `Stat`, `Section`, `Empty`, `Todo`.
- **Navigation** : menu latéral (ordinateur), barre basse + menu (téléphone), recherche globale Ctrl/Cmd + K.
- **Logo** : marque typographique provisoire (`components/Logo.tsx`) — le vrai logo de lescale.be n'a pas pu être téléchargé depuis l'environnement de développement. Déposer `public/logo.png` et l'utiliser dans `Logo.tsx`.
- **Impression** : `@media print` masque la navigation (fiches de production, fiches techniques).
