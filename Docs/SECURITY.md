# Sécurité

- Aucun secret dans le code : `DATABASE_URL`, `AUTH_SECRET` via variables d'environnement (`.env*` ignorés par Git ; modèle `.env.example`).
- Mots de passe bcrypt (coût 12), 10 caractères minimum ; limitation des tentatives de connexion (5 / 5 min).
- Session JWT HS256 en cookie httpOnly, SameSite=Lax, Secure en production, 7 jours ; un compte désactivé perd l'accès immédiatement (vérification en base à chaque requête).
- Middleware : toute page hors connexion/premier lancement exige une session ; API → 401.
- Permissions vérifiées côté serveur dans chaque page ET chaque action (un équipier n'accède jamais aux finances, paramètres, exports).
- Premier lancement : création du gérant possible uniquement si aucun utilisateur n'existe.
- Journal d'audit de toutes les opérations sensibles ; mouvements de stock et prix jamais modifiés ni supprimés.
- En-têtes : X-Frame-Options DENY, nosniff, Referrer-Policy.
- Limite connue : l'export JSON exporte toute la base (déploiement mono-entreprise). À filtrer par entreprise avant un usage multi-clients/franchise.
- RGPD : données clients (phase 3) minimisées, export et suppression sur demande à prévoir.
