# Bonus · Déploiement sur le VPS

Étape hors feuille de route, demandée par l'utilisateur après l'étape 4. Guide : [DEPLOY.md](../../DEPLOY.md).

- [x] Images Docker (`server/Dockerfile`, `client/Dockerfile` avec nginx), construites depuis la racine du dépôt ; la base locale et les fichiers `.env` sont exclus des images
- [x] Workflow GitHub Actions (`.github/workflows/deploy.yml`) : type-check et tests, puis construction et envoi des deux images dans le registre privé (secrets `REGISTRY_URL`, `REGISTRY_USERNAME`, `REGISTRY_PASSWORD`)
- [x] Manifestes K3s à compléter (`docs/deploy/`) : serveur (volume persistant pour SQLite, une seule réplique, sonde `/api/health`), client, `IngressRoute` sur un seul domaine avec `/api` vers le serveur
- [x] Configuration réelle du VPS dans `real-deploiement/`, ignoré par git (le dépôt est public)
- [x] Serveur : `tsx` en dépendance de production, arrêt immédiat à la demande du conteneur (`SIGTERM`)
- [x] Vérifié sans Docker (absent de la machine) : les étapes des deux Dockerfiles rejouées à la main (serveur démarré, santé, arrêt ; build du client), type-check et tests sur une copie propre, commandes d'exploitation du guide, syntaxe des manifestes
- [x] Premier passage du workflow sur GitHub : type-check, tests et les deux images construites et poussées
- [x] Mise en ligne sur le VPS (2026-12-13) : `/api/health` répond, la page s'affiche, HTTP redirige vers HTTPS, certificat Let's Encrypt valide
- [ ] Validation de l'utilisateur : créer un compte, publier un château, le piller depuis un second compte, sur ordinateur et téléphone

## À revoir avant d'ouvrir au public

- Pas de limite de débit sur l'inscription ni sur le rejeu des raids.
- Bouclier de 10 minutes (réglage de test ; 8 h prévues pour la bêta).
