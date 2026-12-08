# 03 · Comptes et boucle asynchrone

Statut : En cours (3a validée, 3b faite et à valider)

Critère de passage (GDD) : deux testeurs s'attaquent mutuellement sans intervention manuelle.

## Décisions actées

- **Compte obligatoire** pour jouer (plus de compte invité) : pseudo + mot de passe, **sans e-mail** (donc pas de récupération de mot de passe, limite assumée en bêta).
- **Jeton de session valable 3 mois** (90 jours), `Authorization: Bearer`, stocké haché côté serveur. Il remplace l'en-tête `x-player-id`.
- **5 tentatives de connexion échouées au maximum** par pseudo, puis blocage de 15 minutes.
- Les châteaux publiés avec l'ancien identifiant anonyme (données de développement) sont supprimés par la migration des comptes.
- **Règles d'économie dans `packages/sim`** (fonctions pures, entiers), jamais dans le serveur ou le client.
- **Or seulement** à cette étape ; les matériaux viennent à l'étape 4.
- Valeurs de départ (réglables, une constante chacune) :
  - Trésor de départ 1000 or ; butin 20 % du trésor, plafonné ; revenu passif +100 or/h jusqu'à 1000 ; un raid raté ne vole rien.
  - Bouclier après un pillage réussi : 10 min pendant les tests, 8 h à la bêta.
  - Quotas : 3 raids par jour par attaquant sur un même château, 15 par jour au total.
  - Trophées : attaquant +25 s'il gagne, −10 s'il perd ; défenseur −15 si pillé, +10 s'il repousse ; jamais sous 0.
  - Republier garde l'or, les trophées et le bouclier ; une republication toutes les 10 min au plus.
- **La graine d'un raid est tirée par le serveur** (3c) pour empêcher d'essayer des graines hors ligne. Le joueur choisit toujours sa cible : l'appariement (3d) propose une courte liste de 3 adversaires de trophées proches, il en choisit un.

## Hors périmètre

Matériaux, héros, pièges et gardiens supplémentaires, classement public, château du jour, lien de partage, visionnage des replays (étapes 4 et 5).

## Sous-étapes

### 3a · Comptes (validée)

- [x] Migration : tables `accounts`, `sessions`, `login_failures` ; suppression des châteaux à propriétaire anonyme
- [x] Mot de passe haché avec `scrypt` (`node:crypto`), comparaison à temps constant, y compris pour un pseudo inconnu
- [x] `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`, `POST /api/auth/logout`
- [x] Jeton valable 90 jours, 5 échecs maximum puis blocage de 15 min (horloge injectée dans les tests)
- [x] Routes des châteaux protégées par le jeton (propriétaire = compte)
- [x] Client : écran de connexion / création de compte obligatoire, session conservée, déconnexion, retour à l'écran de connexion si le jeton est refusé
- [x] Tests serveur et client, test croisé mis à jour
- [x] Vérifié dans un vrai navigateur : création (erreurs de saisie), session après rechargement, deuxième appareil avec le pseudo en minuscules, déconnexion, 5 échecs puis blocage, jeton refusé au démarrage
- [x] Validation de l'utilisateur

#### API des comptes

| Route | Rôle |
|-------|------|
| `POST /api/auth/register` | `{ username, password }` : 201 + `{ token, expiresAt, username }` ; 400 pseudo (3 à 20 caractères `A-Za-z0-9_-`) ou mot de passe (8 à 128) invalide ; 409 pseudo pris (sans tenir compte des majuscules) |
| `POST /api/auth/login` | 200 + session ; 401 + tentatives restantes ; 429 une fois bloqué (15 min), même avec le bon mot de passe |
| `GET /api/auth/me` | 200 si le jeton est valable, 401 sinon |
| `POST /api/auth/logout` | 204, supprime ce jeton (les autres sessions du compte restent) |

Les routes des châteaux exigent `Authorization: Bearer <jeton>` (401 sinon). `GET /api/castles/:id` reste lisible sans jeton ; `mine` vaut faux dans ce cas. `POST /api/raids/verify` reste ouvert jusqu'à 3c.

Limites assumées : le blocage est par pseudo (quelqu'un peut donc bloquer le compte d'un autre pendant 15 min, acceptable en bêta) ; pas de récupération de mot de passe ; l'inscription n'est pas limitée en débit.

### 3b · Règles d'économie dans `packages/sim` + schéma

- [x] `packages/sim/src/economy.ts` : revenu passif du trésor (`regenerateTreasure`), butin (`lootOf`), règlement d'un raid (`settleRaid` : butin, trophées, bouclier), fin de bouclier (`shieldUntilMs`), autorisation d'un raid (`checkRaidAllowed` : bouclier puis quotas), délai de republication (`republishWaitMs`). Fonctions pures en entiers, l'appelant fournit les instants.
- [x] Constantes dans `config.ts` (une chacune, réglables)
- [x] Migration `add-economy` : `gold` et `trophies` par compte ; `treasure`, `treasure_at`, `shield_until` par château
- [x] `CastleStore.economyOf` (trésor avec revenu passif calculé à la lecture, bouclier) et `AccountStore.profile` (or, trophées)
- [x] Délai de 10 min entre deux publications d'un château (429 avec le temps restant, vérifié avant de rejouer la preuve)
- [x] Tests : unitaires et sur 1000 à 2000 cas tirés au hasard (butin plafonné, jamais plus que le trésor, conservation de l'or, trophées jamais sous 0, revenu identique quelle que soit la fréquence de lecture)
- [ ] Validation de l'utilisateur

#### Modèle de l'or
- **Trésor du château** : plein (1000) à la publication, se reconstitue de 100 or/h, c'est ce qui se vole. Republier ne le remet pas à plein.
- **Bourse du compte** (`gold`) : reçoit le butin, servira aux améliorations (étape 4). Elle part de 0.
- Le butin va de l'un à l'autre sans création ni perte d'or. Le revenu passif est la seule source d'or, plafonnée par le trésor.
- Trophées de départ : 0 (jamais négatifs).

#### Choix faits dans cette sous-étape
- **La table des raids n'est pas créée ici** mais en 3c, avec le déroulement des raids : une migration ne se modifie plus une fois publiée, mieux vaut l'écrire quand sa forme est connue. Les compteurs de quotas sont donc passés à `checkRaidAllowed`, le serveur les calculera en 3c.
- **Quotas en fenêtre glissante de 24 h** (et non « jusqu'à minuit »), plus simple à expliquer et sans effet de bord à minuit.
- Le délai de republication fait qu'on ne peut plus corriger son château plusieurs fois en quelques minutes pendant les tests ; il suffit de changer `REPUBLISH_COOLDOWN_MINUTES`.

### 3c · Raids pilotés par le serveur

- [ ] `POST /api/raids/start` : graine tirée par le serveur, bouclier et quotas vérifiés, quota consommé, jeton de raid à usage unique avec expiration
- [ ] `POST /api/raids/:id/finish` : replay rejoué avec la graine émise, puis butin, trophées, bouclier et enregistrement du replay dans une seule transaction
- [ ] Tests : double envoi, raid expiré, graine falsifiée, bouclier, quota, atomicité, raids simultanés
- [ ] Validation de l'utilisateur

### 3d · Appariement et client

- [ ] `POST /api/raids/match` : 3 adversaires proposés (pas moi, sans bouclier, quota restant, trophées proches)
- [ ] Menu « Piller » : choix parmi les 3 ; or, trophées et bouclier affichés ; butin au verdict
- [ ] Messages clairs : château protégé, quota atteint, aucun adversaire
- [ ] Tests client et test croisé avec comptes
- [ ] Validation de l'utilisateur

### 3e · Journal et clôture

- [ ] `GET /api/raids/received` et `GET /api/raids/sent`, écran « Journal »
- [ ] Scénario à deux comptes qui s'attaquent mutuellement (test de bout en bout, puis vrai navigateur)
- [ ] Docs, `CLAUDE.md`, procédure de test à deux appareils
- [ ] Validation de l'utilisateur
