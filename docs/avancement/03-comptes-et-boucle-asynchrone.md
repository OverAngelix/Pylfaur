# 03 · Comptes et boucle asynchrone

Statut : Terminé (3a à 3e validées)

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
- **La graine d'un raid est tirée par le serveur** (3c) pour empêcher d'essayer des graines hors ligne. Le joueur choisit toujours sa cible dans une liste (3d) : les 10 meilleurs châteaux, disponibles d'abord, trophées proches en premier.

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

### 3b · Règles d'économie dans `packages/sim` + schéma (validée)

- [x] `packages/sim/src/economy.ts` : revenu passif du trésor (`regenerateTreasure`), butin (`lootOf`), règlement d'un raid (`settleRaid` : butin, trophées, bouclier), fin de bouclier (`shieldUntilMs`), autorisation d'un raid (`checkRaidAllowed` : bouclier puis quotas), délai de republication (`republishWaitMs`). Fonctions pures en entiers, l'appelant fournit les instants.
- [x] Constantes dans `config.ts` (une chacune, réglables)
- [x] Migration `add-economy` : `gold` et `trophies` par compte ; `treasure`, `treasure_at`, `shield_until` par château
- [x] `CastleStore.economyOf` (trésor avec revenu passif calculé à la lecture, bouclier) et `AccountStore.profile` (or, trophées)
- [x] Délai de 10 min entre deux publications d'un château (429 avec le temps restant, vérifié avant de rejouer la preuve)
- [x] Tests : unitaires et sur 1000 à 2000 cas tirés au hasard (butin plafonné, jamais plus que le trésor, conservation de l'or, trophées jamais sous 0, revenu identique quelle que soit la fréquence de lecture)
- [x] Validation de l'utilisateur

#### Modèle de l'or
- **Trésor du château** : plein (1000) à la publication, se reconstitue de 100 or/h, c'est ce qui se vole. Republier ne le remet pas à plein.
- **Bourse du compte** (`gold`) : reçoit le butin, servira aux améliorations (étape 4). Elle part de 0.
- Le butin va de l'un à l'autre sans création ni perte d'or. Le revenu passif est la seule source d'or, plafonnée par le trésor.
- Trophées de départ : 0 (jamais négatifs).

#### Choix faits dans cette sous-étape
- **La table des raids n'est pas créée ici** mais en 3c, avec le déroulement des raids : une migration ne se modifie plus une fois publiée, mieux vaut l'écrire quand sa forme est connue. Les compteurs de quotas sont donc passés à `checkRaidAllowed`, le serveur les calculera en 3c.
- **Quotas en fenêtre glissante de 24 h** (et non « jusqu'à minuit »), plus simple à expliquer et sans effet de bord à minuit.
- Le délai de republication fait qu'on ne peut plus corriger son château plusieurs fois en quelques minutes pendant les tests ; il suffit de changer `REPUBLISH_COOLDOWN_MINUTES`.

### 3c · Raids pilotés par le serveur (validée)

- [x] Migration `create-raids` (graine, plan copié au lancement, statut, résultat, butin, variations de trophées, replay) et `inTransaction` (écriture immédiate, annulation si erreur)
- [x] `POST /api/raids/start` : château connu, pas le sien, bouclier puis quotas vérifiés, graine tirée par le serveur, raid valable 5 min (`RAID_VALIDITY_MINUTES`)
- [x] `POST /api/raids/:id/finish` : replay rejoué avec la graine émise sur le plan copié, puis butin, trophées, bouclier et enregistrement du replay dans une seule transaction
- [x] Raid expiré ou abandonné : compté comme un échec pour l'attaquant (−10 trophées), sans effet sur le défenseur
- [x] Client : `raids-api.ts`, la graine du serveur pilote le raid, le verdict affiche butin et trophées, pas de bouton « Rejouer » sur un raid serveur, messages de refus du serveur dans la liste
- [x] `POST /api/raids/verify` ne sert plus que la démo (plus de `castleId`)
- [x] Tests : unitaires serveur (raids, double envoi, expiration, graine falsifiée, bouclier, quotas, deux raids simultanés, plan republié en cours de raid, atomicité), client (API, verdict, écran), test croisé mis à jour
- [x] Vérifié dans un vrai navigateur : Alice publie, Bob (téléphone émulé) pille, « Butin : +200 or · Trophées : +25 », pas de « Rejouer », second raid refusé « Ce château est protégé encore 10 min. »
- [x] Validation de l'utilisateur

#### API des raids

| Route | Rôle |
|-------|------|
| `POST /api/raids/start` | `{ castleId }` : 201 `{ raidId, seed, castleId, plan, expiresAt }` ; 404 château inconnu ; 400 son propre château ; 409 château protégé (`retryAfterMs`) ; 429 quota (3 par château, 15 au total sur 24 h) |
| `POST /api/raids/:id/finish` | `{ replay, claimed? }` : 200 `{ result, match, settlement }` ; 400 replay invalide ou graine différente ; 404 raid inconnu ou d'un autre joueur ; 409 déjà terminé ; 410 expiré |
| `POST /api/raids/verify` | Démo seulement : rejoue et compare, sans butin ni trophées |

`settlement` : `{ loot, attackerDelta, attackerTrophies, gold, shielded }`. Le résultat du serveur fait foi : un résultat annoncé falsifié donne `match: false` et le règlement suit ce que le serveur a rejoué.

#### Choix faits dans cette sous-étape
- **Un seul raid ouvert à la fois par joueur** : en lancer un autre abandonne le précédent (−10 trophées). Sans cela on pourrait regarder plusieurs graines et ne terminer que la meilleure. Un raid lancé compte dans les quotas même s'il n'est pas terminé, et recharger la page en plein raid coûte donc un raid et 10 trophées.
- **Plan copié au lancement** : si le défenseur republie pendant le raid, l'attaquant est jugé sur ce qu'il a réellement joué.
- **Trésor relu au règlement** : deux raids ouverts en même temps sur un château ne volent pas deux fois le même or (le second prend 20 % de ce qui reste).
- **Un raid gagné après qu'un autre a déjà posé le bouclier** reste valable : il avait été lancé avant. Le bouclier repart de ce moment.
- Le test de son propre château reste local (graine du client, « Rejouer » disponible) : il n'y a ni butin ni enjeu.
- Les replays sont stockés (jusqu'à 94 Ko chacun) pour un futur visionnage ; une purge viendra à l'étape 5.

### 3d · Liste des adversaires et profil du joueur (validée)

- [x] Liste des châteaux avec l'état de chacun pour le joueur : **disponible** (rouge, épée ⚔️) ou **indisponible** (grisé, bouclier 🛡️ avec le temps restant, ou quota atteint) ; un château indisponible ne se choisit pas
- [x] Butin estimé, pseudo et trophées du défenseur affichés sur chaque ligne
- [x] `GET /api/profile` (or, trophées, état de mon château : trésor, bouclier) et affichage dans le menu, relu à chaque retour au menu
- [x] Appariement : les 10 meilleurs châteaux, disponibles d'abord, puis trophées les plus proches des miens, puis publication la plus récente
- [x] Trophées de départ : 100 (`START_TROPHIES`)
- [x] Règles des pseudos (voir plus bas), message d'aide sur l'écran de création de compte
- [x] Message « Aucun château n'est attaquable pour l'instant » quand tous sont grisés
- [x] Tests serveur (état par appelant, bouclier, quotas, tri, limite, profil, pseudos) et client (liste, menu, API)
- [x] Vérifié dans un vrai navigateur : pseudo « Admin » refusé, menu 🏆 100 · 💰 0, liste rouge ⚔️ pour Bob, verdict « Butin : +200 or · Trophées : +25 », liste grisée 🛡️ « Protégé encore 10 min », menu de Bob 🏆 125 · 💰 200, menu d'Alice « protégé encore 10 min · trésor du château : 800 or »
- [x] Validation de l'utilisateur

#### Choix faits dans cette sous-étape
- **Liste triée plutôt que 3 propositions** (décision de l'utilisateur) : `MATCH_CHOICES` est devenu `MATCH_LIST_SIZE = 10`.
- **Ton propre château n'apparaît jamais** dans la liste.
- **Économie conservée telle quelle** (décision de l'utilisateur) : deux stocks distincts, le trésor du château (volable) et la bourse du compte (l'or volé). Seuls les trophées donnent donc un enjeu au défenseur. Piste alternative écartée pour l'instant : un seul or, stocké dans le coffre et dépensé pour les améliorations (à rouvrir au plan de l'étape 4 si besoin).
- Le **pseudo et les trophées du défenseur sont publics** ; son identifiant de compte et le plan restent cachés.
- Les comptes créés **avant** cette sous-étape gardent leurs 0 trophée : seuls les nouveaux partent à 100.
- **Deux « or » à ne pas confondre** : le **trésor du château** est l'or de ton château, c'est ce que les autres peuvent te voler (plein à 1000, +100 or/h) ; ta **bourse** (💰 dans le menu) est l'or que tu as volé, à toi seul, pour les améliorations de l'étape 4. Le menu et ses infobulles le disent maintenant.
- Le temps de bouclier affiché est celui du chargement de la liste ; « Actualiser » le recalcule.

#### Règles des pseudos (à la création du compte uniquement)
- 3 à 20 caractères parmi lettres, chiffres, `_` et `-` ; commence et finit par une lettre ou un chiffre ; pas deux `_` ou `-` de suite ; au moins 2 lettres.
- Mots réservés interdits dans le pseudo (admin, modérateur, support, staff, system, officiel, pylfaur…), repérés même écrits en « leet » ou avec des séparateurs (`Ad_m1n`).
- Mots génériques ou techniques refusés seuls, avec ou sans chiffres et séparateurs : `null`, `undefined`, `unknown`, `none`, `nan`, `root`, `guest`, `anonyme`, `bot`… (comparés en entier : « Banane » reste permis).
- Liste courte de mots injurieux interdits, à compléter pendant la bêta (`server/src/usernames.ts`).
- Les comptes existants ne sont pas touchés, la connexion ne revérifie pas le pseudo.

### 3e · Journal et clôture (validée)

- [x] `GET /api/raids/received` (raids terminés contre mon château) et `GET /api/raids/sent` (mes raids terminés ou abandonnés, les 20 plus récents) ; un raid expiré y apparaît dès la consultation
- [x] Écran « Journal » (onglets « Subis » et « Lancés », vert ou rouge selon l'effet) et bouton dans le menu
- [x] Scénario à deux comptes qui s'attaquent mutuellement : test serveur de bout en bout (journaux, trophées, or, boucliers, liste, reprise après le bouclier) et vérifié dans de vrais navigateurs
- [x] Docs, `CLAUDE.md`, procédure de test à deux appareils (ci-dessous)
- [x] Validation de l'utilisateur

#### Journal
| Route | Rôle |
|-------|------|
| `GET /api/raids/received` | `{ raids: [{ id, attacker, outcome, loot, trophies, at }] }` : or perdu par mon château et variation de mes trophées |
| `GET /api/raids/sent` | `{ raids: [{ id, target, status, outcome, loot, trophies, at }] }` : `status` vaut `finished`, `expired` ou `abandoned` (alors `outcome` est null) |

Le défenseur voit le pseudo de l'attaquant, jamais son identifiant de compte, ni le plan, ni le replay (à l'étape 5, le replay et son plan lui sont ouverts : voir [05-beta-fermee.md](05-beta-fermee.md)).

#### Tester à deux appareils (Mac + téléphone)
1. `npm run dev`, ouvrir `http://localhost:5190` sur le Mac et l'adresse « Network » de Vite sur le téléphone.
2. Sur chaque appareil, créer un compte (pseudos différents), puis « Éditer mon château », dessiner, « Tester mon château », le gagner, « Publier mon château ». Attention : republier n'est possible que 10 min après la dernière publication.
3. Sur le Mac : « Piller un château » : le château du téléphone est en rouge ⚔️. Le jouer jusqu'au verdict : « Butin : +200 or · Trophées : +25 ».
4. Sur le téléphone : « Piller un château » : le château du Mac est en rouge (il n'est pas protégé, il n'a rien subi). Le jouer. Chacun a maintenant +200 or, 110 trophées et un château protégé 10 min.
5. Sur chacun, « Journal des raids » : un raid subi, un raid lancé. Le menu affiche « protégé encore 10 min · trésor du château : 800 or ».
6. Dans la liste, les deux châteaux sont grisés 🛡️ « Protégé encore X min » ; après 10 min ils redeviennent rouges. Le quota est de 3 raids par château et 15 au total sur 24 h.
7. Pour voir un abandon : lancer un raid puis recharger la page, ou attendre 5 minutes : −10 trophées, ligne « Raid abandonné » dans « Lancés ».

#### Limites assumées de l'étape 3
- Pas de récupération de mot de passe (pas d'e-mail) ; le blocage après 5 échecs est par pseudo.
- Recharger la page en plein raid abandonne ce raid (idée de reprise notée plus bas).
- Le défenseur n'est pas prévenu d'un raid subi tant qu'il n'ouvre pas le journal (pas de pastille ni de notification).
- Les replays sont stockés sans purge ; le journal n'a pas de pagination (20 dernières lignes).
- Les 8 h de bouclier prévues pour la bêta sont à régler (`SHIELD_MINUTES`, 10 min aujourd'hui).

## Idées pour plus tard (hors étape 3)

- **Reprendre un raid interrompu** (rechargement de la page, coupure réseau) là où on en était, au lieu de compter un échec : il faudrait garder les entrées jouées et la position côté client, ou sauvegarder régulièrement l'état. Aujourd'hui, recharger en plein raid l'abandonne (−10 trophées). Demandé par l'utilisateur, à faire plus tard.
