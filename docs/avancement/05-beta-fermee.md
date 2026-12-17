# 05 · Bêta fermée communautaire

Statut : En cours

Critère de passage (GDD) : une partie complète sans bug bloquant, sur ordinateur et mobile.

Contenu prévu par le GDD : classement, replays, retours des premiers joueurs. Le découpage commence par les replays, puis le ressenti du raid (son, effets) avant de faire essayer le jeu ; la suite sera planifiée ensuite.

## Décisions actées

- **Replays pour l'attaquant et le défenseur**, depuis le journal.
- **Vue d'ensemble du château réservée au défenseur** : l'attaquant ne revoit que ce que la caméra du héros montre.
- **Replays gardés 14 jours** (`REPLAY_RETENTION_DAYS`), puis les entrées sont effacées ; la ligne du journal reste.
- **Pas de version des règles à tenir à la main** : avant d'envoyer un replay, le serveur le rejoue et compare au résultat enregistré. S'il diffère, le replay est annoncé comme datant d'une ancienne version.
- **Pastille « nouveaux raids »** sur le journal tant que les raids subis n'ont pas été consultés.
- Hors périmètre pour l'instant : partage d'un replay par lien.

## Sous-étapes

### 5a · Replays : simulation et serveur (validée)

- [x] `createReplayPlayer` (`packages/sim/src/replay.ts`) : déroule un replay tick par tick ; `runRaid` s'en sert, le spectateur voit donc exactement ce que le serveur a validé
- [x] `GET /api/raids/:id/replay` : plan du raid, replay, résultat, pseudos et rôle (`attacker` ou `defender`), pour les deux seuls concernés
- [x] Effacement des entrées après 14 jours, fait au fil des appels (pas de tâche planifiée)
- [x] Migration `add-replays` : marque « vu par le défenseur » (les raids d'avant sont considérés comme vus) et index
- [x] `newRaids` dans `GET /api/profile` ; `unread` et `replayable` dans le journal
- [x] Tests : lecteur identique à `runRaid` avec les trois héros, droits d'accès, plan d'origine, replay périmé ou effacé, comptage des nouveaux raids
- [x] Validation de l'utilisateur

| Route | Réponse |
|-------|---------|
| `GET /api/raids/:id/replay` | 200 `{ raidId, role, attacker, target, plan, replay, result, at }` ; 404 raid inconnu, d'un autre joueur ou non terminé ; 409 `outdated-rules` ; 410 `replay-deleted` |
| `GET /api/raids/received` | ajoute `unread` et `replayable` ; la consultation marque tous les raids subis comme vus |
| `GET /api/raids/sent` | ajoute `replayable` |

### 5b · Replays : visionneuse (validée)

- [x] Bouton « Revoir » dans le journal (« Subis » et « Lancés ») ; au retour, l'onglet et les raids signalés « Nouveau » sont retrouvés
- [x] Écran replay (`screens/ReplayScreen.vue`, `game/replay-viewer.ts`) : la scène du raid, PV et chrono, sans commandes de jeu
- [x] Lecture, pause, vitesse ×1 ×2 ×4, barre de progression, recommencer (`game/replay-playback.ts`, `ui/replay-controls.ts`, `replay.css`) ; issue du raid affichée à la fin
- [x] Caméra du héros ; vue d'ensemble cadrée sur les salles pour le défenseur
- [x] Pastille sur le bouton du journal dans le menu
- [x] Avertissement si la lecture ne retrouve pas le résultat enregistré (page restée sur une ancienne version)
- [x] Tests du client, et parcours complet client → serveur (`tests/server/replay-client.test.ts`)
- [x] Essai dans Chrome sans écran (base temporaire), côté défenseur : ordinateur, téléphone en portrait et en paysage
- [x] Validation de l'utilisateur
- [x] Correctif d'interface signalé à la validation : dans « Piller un château », la pastille de niveau débordait des cartes sur téléphone ; les pastilles passent sous le pseudo et « Actualiser » se réduit à son icône

#### Tester
1. `npm run dev`, deux comptes (deux navigateurs, ou ordinateur et téléphone), chacun avec un château publié.
2. Avec le premier, piller le château du second.
3. Avec le second : le menu affiche une pastille sur « Journal des raids » ; ouvrir le journal, « Revoir » ; essayer la pause, ×4, la barre de progression et la vue d'ensemble.
4. Avec le premier : « Journal des raids », « Lancés », « Revoir » : pas de vue d'ensemble.

#### Limites assumées
- La pastille se met à jour au retour sur le menu, pas en temps réel.
- Reculer dans un replay le recalcule depuis le début.

### 5c-1 · Son (validée)

- [x] Événements du raid déduits de deux états successifs (`client/src/game/raid-events.ts`) : la simulation ne change pas, le serveur non plus
- [x] 34 sons fabriqués par le code et rangés en fichiers `.wav` (`client/public/sounds/`, 672 Ko), remplaçables un par un (`client/src/audio/sound-manifest.ts`, [docs/sons.md](../sons.md)) ; `npm run sounds` n'écrase aucun fichier sans qu'on le demande
- [x] Lecteur Web Audio (`client/src/audio/sound-player.ts`) : activé au premier geste, volume selon la distance au héros, anti-empilement
- [x] Son en raid et dans les replays (muet quand on saute dans le temps) ; vibrations du téléphone en raid seulement
- [x] Réglages « Sons » et « Vibrations »
- [x] Tests ; essai dans Chrome sans écran : 34 fichiers décodés et sons déclenchés en raid
- [x] Validation de l'utilisateur (passage à 5c-2) ; sons et volumes restent ajustables au fil des essais

#### Tester
1. `npm run dev`, lancer un raid : le son démarre avec le premier geste.
2. Essayer les trois héros et leurs compétences, des pièges, des gardiens, une victoire et une défaite.
3. Sur téléphone : les vibrations (pas sur iPhone, où le bouton silencieux coupe aussi le son).
4. Menu → Réglages : couper « Sons » et « Vibrations ».

#### Limites assumées
- Pas de musique, ni de sons dans les menus et l'éditeur.
- Pas de bouton muet pendant le raid : le réglage est dans le menu.

### 5c-2 · Effets visuels (validée)

- [x] Effets en formes simples (`client/src/scene/effects.ts`), tirés des mêmes événements que le son ; simulation et serveur inchangés
- [x] Coup reçu : bord rouge, secousse, chiffre, héros écrasé un instant ; barrière : étincelles
- [x] Coups donnés : arc d'épée, chiffres sur les gardiens (**doré** avec l'avantage de classe, **gris** avec le désavantage), gardien écrasé, éclats de bois et de gardiens
- [x] Mine : souffle, onde, flash orange ; brasier, soin, compétences : particules
- [x] Court arrêt sur image aux gros impacts (25 à 120 ms, jamais deux à moins de 160 ms) ; le chrono, compté en ticks, n'en souffre pas
- [x] Victoire : flash doré et pluie de pièces, butin qui se compte ; mort : héros à terre et couleurs éteintes ; le verdict attend 0,8 s
- [x] « Animations réduites » (ou le réglage du système) : ni secousse, ni éclats, ni arrêt sur image ; chiffres fixes et flash atténué
- [x] Replays : mêmes effets (sans arrêt sur image), figés en pause, remis à zéro au retour en arrière
- [x] Tests ; captures dans Chrome sans écran (ordinateur et format téléphone)
- [x] Validation de l'utilisateur (passage à la suite) ; intensités ajustables au fil des essais

#### Tester
1. `npm run dev`, piller un château ou tester le sien : frapper un gardien avec chacun des trois héros (couleur des chiffres), marcher sur une mine, gagner, mourir.
2. Sur téléphone, surveiller le compteur d'images pendant une explosion ou la pluie de pièces.
3. Menu → Réglages → « Animations réduites » : les effets forts disparaissent.
4. Journal → « Revoir » : pause, ×4, retour en arrière.

#### Limites assumées
- Jusqu'à 220 éclats affichés à la fois, un objet chacun : à regrouper (`InstancedMesh`) si un téléphone peine.
- Le compteur de butin n'apparaît que sur un raid réglé par le serveur.

## Retours des premiers joueurs

Des amis de l'utilisateur ont essayé le jeu : bien trop facile (ils n'ont peiné que sur le donjon de niveau 8). Plan validé : difficulté (5d), raid guidé à l'arrivée (5e, abandonné depuis), musique et sons des menus (5f).

### 5d · Difficulté (à valider)

- [x] Niveaux de château (`packages/sim/src/levels.ts`) : 250 à 800 points de défense (au lieu de 60 à 200), 6 à 16 salles (au lieu de 4 à 12)
- [x] Contenus débloqués plus tôt : brasier et archer dès le niveau 1, tout au niveau 5
- [x] Format de château en **version 6** (grille 4 × 4) ; la version 5 reste jouable et se convertit sans perte dans l'éditeur
- [x] Douze faux joueurs refaits, remplis à partir de « postes de défense » (`server/src/seed-data.ts`), du niveau 1 au niveau 10 ; base locale rafraîchie (`npm run seed`)
- [x] Script du VPS (`real-deploiement/`, hors git) : remplace désormais le château des comptes existants ; essayé sur une base neuve
- [x] Tests ; éditeur à 16 salles vérifié dans Chrome sans écran
- [ ] Essai par l'utilisateur et ses amis
- [ ] Mise en ligne (`git push`), puis `creer-comptes.sh`

#### Mesures (robots, 27 essais par château)

| Château | Niveau | Défense | Victoires des robots |
|---|---|---|---|
| Gaspard_Fer | 1 | 174 / 250 | 9 |
| Ysaure_Lune | 1 | 224 / 250 | 7 |
| Bram_Sylve | 2 | 281 / 290 | 5 |
| Les neuf autres | 3 à 10 | remplis | 0 |

#### Tester
1. `npm run dev`, puis piller les faux joueurs dans l'ordre : Gaspard_Fer (le plus simple), Ysaure_Lune, Bram_Sylve, puis les suivants.
2. Éditeur : ajouter des salles sur la quatrième rangée ; un ancien château se charge tel quel.

#### Limites assumées
- **Les châteaux forts n'ont pas été prouvés gagnables** : les robots jouent mal et perdent dès le niveau 3. Seuls des humains diront s'ils sont faisables.
- Les châteaux déjà publiés restent tels quels tant que leur propriétaire ne les republie pas.
- Durée d'un raid inchangée (2 min 30), prix des améliorations inchangés : à revoir si les raids échouent trop souvent.

### 5e · Raid guidé à l'arrivée (abandonné)

Pas jugé nécessaire par l'utilisateur.

### 5f · Musique et sons des menus (à valider)

- [x] Musique en boucle de 45 s fabriquée par le code (`engine/tools/sounds/music.ts`), remplaçable (`music-menu.wav`, 1,4 Mo, chargé à part) ; fondus, coupée en raid et en replay, suspendue quand l'onglet est caché
- [x] Sons de clic, pose, effacement, refus, amélioration et publication
- [x] Deux pistes avec chacune son volume, « Musique » et « Effets sonores » : curseurs dans les réglages et par un haut-parleur en raid, replay et éditeur (ils remplacent les interrupteurs ; à 0, coupé)
- [x] Écran « Mon héros » : retrait de la mention « effet à venir avec les gardiens »
- [x] Tests ; essai dans Chrome sans écran (boucle lancée, clic entendu par le lecteur)
- [ ] Écoute par l'utilisateur

### 5g · Tutoriel d'accueil (à valider)

- [x] Cinq pages à faire défiler (`client/src/components/TutorialModal.vue`) : principe, héros et commandes, forces et faiblesses, construire, publier et améliorer ; aucun choix à faire dedans
- [x] Forces, pourcentages, points de vie, salles et budgets lus dans les règles du jeu
- [x] S'ouvre une fois par compte, les comptes déjà créés compris (migration `add-tutorial-seen`, `PUT /api/profile/tutorial`) ; le « ? » du menu la rouvre
- [x] « Passer », glissement au doigt, flèches et Échap
- [x] Tests ; essai dans Chrome sans écran au format téléphone
- [ ] Relecture des textes par l'utilisateur


### 5h · Retours des joueurs et page admin (validée par l'utilisateur)

Les amis qui testent n'ont aujourd'hui aucun moyen de remonter un bug ou une idée dans le jeu. Cette sous-étape ajoute un formulaire de retour pour les joueurs et une page d'administration pour les lire et les trier. **Plan validé tel qu'écrit (sous-étapes 5h-1 à 5h-3) ; les options de la table ci-dessous ne sont pas faites, à choisir plus tard.**

#### Décisions actées

- **Admin** : le compte `OverAngelix`, un seul admin pour la bêta. Défini par la variable d'environnement `ADMIN_USERNAMES` (liste de pseudos, comparaison sans tenir compte de la casse), sans migration. En production, la valeur se règle sur le VPS par SSH (manifeste K3s ou script de `real-deploiement/`, hors git) ; `docs/deploy/` documente seulement la variable.
- **« Valider »** = « lu et pris en compte » (statut `validated`).
- **Suppression** : définitive, avec un court « Annuler » pendant 3 secondes.
- **Conservation** : 1 an pour tous les retours, validés ou non, puis effacement fait au fil des appels (comme les replays, pas de tâche planifiée).
- Journal des actions admin : écarté (un seul admin).

#### Détail du plan

- **Formulaire de retour** ouvert depuis le menu (icône à côté du « ? » et de l'engrenage), dans la même direction artistique « citadelle » que les autres modales : plaque de métal à coins coupés, lueurs rouges, icônes SVG, bandeaux `Banner.vue` pour les erreurs et la confirmation.
- Un retour = une **catégorie** (Bug, Idée, Équilibrage, Autre) + un **message** (10 à 1 000 caractères) + un **contexte toujours joint** (décision de l'utilisateur : ni case à cocher ni liste affichée dans la fenêtre d'avis, tout part en silence) : tactile ou souris, taille d'écran, version du client, niveau, héros. **Pas d'écran d'origine** : le formulaire s'ouvre toujours depuis le menu, le joueur précise dans son message où il était. Pas d'adresse IP, pas d'e-mail, rien de plus que ce qui sert à reproduire un bug.
- **Quota** : 5 retours par jour et par compte, pas deux messages identiques d'affilée (comme les quotas de raid, l'horloge reste injectée pour les tests).
- **Page admin** réservée au compte admin, avec un bouton dans le menu visible seulement pour eux (pastille avec le nombre de retours non traités). Vérification **toujours côté serveur** : cacher le bouton n'est pas une protection.
- Sur chaque retour, l'admin peut **Valider** ou **Supprimer** (la carte disparaît, une barre « Supprimé · Annuler » reste 3 secondes ; sans annulation, la suppression part au serveur). Filtres : Nouveaux · Validés · Tous, et par catégorie.
- Les messages sont affichés en **texte brut** (jamais `v-html`) : un joueur ne peut pas injecter de HTML dans la page admin.

#### Sous-étapes prévues

**5h-1 · Serveur**
- [x] Migration `add-feedback` : table `feedback` (`id`, `account_id`, `category`, `message`, `context` JSON, `status` : `new` ou `validated`, `created_at`, `handled_at`), index sur `status` et `created_at`
- [x] Rôle admin : variable `ADMIN_USERNAMES` (liste de pseudos), lue au démarrage et passée à `buildApp` pour les tests ; `GET /api/profile` renvoie `isAdmin` et `pendingFeedback` (admin seulement)
- [x] Effacement des retours de plus d'un an (`FEEDBACK_RETENTION_DAYS`, 365 par défaut), au fil des appels admin
- [x] `POST /api/feedback` (connecté) : validation, quota, 201 ; 400 message trop court ou trop long, 429 quota atteint
- [x] `GET /api/admin/feedback?status=&category=` (liste paginée, plus récents d'abord, avec le pseudo de l'auteur)
- [x] `PATCH /api/admin/feedback/:id` (`{ status: 'validated' }`) et `DELETE /api/admin/feedback/:id` ; 403 pour un non-admin, 404 retour inconnu
- [x] Tests (`tests/server/feedback.test.ts`) : création, validation des champs, quota par jour, droits (joueur simple refusé sur les trois routes admin), valider, supprimer, pastille

**5h-2 · Formulaire joueur**
- [x] `components/FeedbackModal.vue` : choix de catégorie en pastilles, zone de texte avec compteur de caractères, infos techniques toujours envoyées, sans rien afficher ni demander, envoi, confirmation « Merci, c'est transmis »
- [x] `client/src/feedback-context.ts` : fabrique le contexte (fonction pure, testable)
- [x] Bouton dans `MenuScreen.vue` (icône à côté du « ? » et de l'engrenage) ; sons existants (clic, `publish` à l'envoi, `error` au refus)
- [x] Tactile : zone de texte et boutons utilisables avec le clavier du téléphone ouvert, cibles ≥ 48 px
- [x] Tests client : contexte construit, envoi, erreurs (quota, message trop court), modale fermée à l'envoi

**5h-3 · Page admin**
- [x] `screens/AdminScreen.vue` (même thème que le journal : décor flou, plaques de métal) : onglets Nouveaux / Validés / Tous, filtre par catégorie, une carte par retour (pastille de catégorie colorée, pseudo, date relative, message, contexte repliable)
- [x] Boutons **Valider** et **Supprimer** ; la suppression est différée de 3 secondes côté client (la carte disparaît avec une transition, « Annuler » la remet, pas de `confirm()` du navigateur) ; si on quitte l'écran pendant le délai, la suppression est envoyée tout de suite
- [x] Navigation depuis le menu (`App.vue`), écran refusé et retour au menu si le serveur répond 403
- [x] Mobile : cartes empilées, boutons d'action en bas de carte
- [x] Tests client : liste, filtres, valider, supprimer, accès refusé

#### Autres options à envisager (à choisir, aucune n'est dans le plan par défaut)

| Option | Intérêt | Coût |
|--------|---------|------|
| **Signaler depuis un raid ou un replay** : le retour embarque l'identifiant du raid, l'admin ouvre directement le replay | Reproduire un bug de simulation ou un château injouable en un clic | Moyen : l'admin n'a pas le droit de voir un replay aujourd'hui (réservé à l'attaquant et au défenseur) |
| **Note interne de l'admin** sur chaque retour | Garder une trace de la décision (« corrigé dans le commit X ») | Faible |
| **Statut « refusé »** en plus de « validé » | Garder la trace d'une idée écartée sans la supprimer | Faible |
| **Notification Discord** (webhook) à chaque nouveau retour | Ne pas avoir à ouvrir la page pour savoir | Faible, mais le webhook est un secret à mettre dans `real-deploiement/` |
| **Réponse au joueur** : message de l'admin affiché dans le jeu (« ton idée est validée ») | Les testeurs voient que leurs retours servent | Moyen : table de réponses, pastille côté joueur |
| **Onglet Statistiques** : comptes, raids par jour, taux de victoire par niveau, retours par catégorie | Voir si la bêta vit, repérer un niveau trop dur | Moyen : requêtes SQL d'agrégation, pas de nouvelle donnée |
| **Gestion des comptes** : liste, bloquer un compte, retirer un château publié | Modérer un pseudo ou un château abusif | Plus lourd : touche à l'économie et aux raids en cours |
| **Erreurs JavaScript remontées automatiquement** (bug détecté sans que le joueur écrive) | Voir les plantages que personne ne signale | Moyen : risque de bruit, à plafonner |
| **Export** des retours (Markdown ou JSON) | Les passer dans le suivi ou à Claude Code | Faible |

Ma suggestion pour rester dans une étape courte : 5h-1 à 5h-3 telles que décrites, plus la **note interne**, le **statut « refusé »** et l'**export** (peu coûteux), et laisser le reste pour plus tard.

#### Tester (une fois fait)
1. Lancer `ADMIN_USERNAMES=OverAngelix npm run dev` (compte créé par `npm run seed:reset`) ; compte joueur simple dans un second navigateur.
2. Compte simple : menu → « Donner mon avis », envoyer un bug avec contexte ; l'essayer 6 fois dans la journée (le dernier est refusé).
3. Compte admin : pastille sur le bouton admin, ouvrir la page, voir le retour avec son contexte, le valider (il passe dans « Validés »), en supprimer un autre, puis essayer « Annuler » dans les 3 secondes.
4. Compte simple : aucun bouton admin ; appeler `/api/admin/feedback` à la main répond 403.
5. Téléphone : formulaire et page admin lisibles, clavier ouvert sans masquer le bouton d'envoi.

#### Points ouverts
- Aucun bloquant. L'utilisateur a validé 5h avec trois changements au plan : pas de case à cocher (le contexte part toujours), rien d'affiché à ce sujet dans la fenêtre, et pas d'écran d'origine dans le contexte. Les options peu coûteuses (note interne, statut « refusé », export) ne sont pas faites.
- Mise en ligne : après le code, ajouter `ADMIN_USERNAMES=OverAngelix` côté VPS (par SSH), puis vérifier le bouton admin en production.

## Commandes clavier sur PC

- [x] Les réglages permettent de réassigner l’attaque et les trois compétences, de conserver les touches sur l’appareil et de rétablir les valeurs par défaut. Le raid et le tutoriel affichent les touches choisies.
