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

### 5c-2 · Effets visuels (à valider)

- [x] Effets en formes simples (`client/src/scene/effects.ts`), tirés des mêmes événements que le son ; simulation et serveur inchangés
- [x] Coup reçu : bord rouge, secousse, chiffre, héros écrasé un instant ; barrière : étincelles
- [x] Coups donnés : arc d'épée, chiffres sur les gardiens (**doré** avec l'avantage de classe, **gris** avec le désavantage), gardien écrasé, éclats de bois et de gardiens
- [x] Mine : souffle, onde, flash orange ; brasier, soin, compétences : particules
- [x] Court arrêt sur image aux gros impacts (25 à 120 ms, jamais deux à moins de 160 ms) ; le chrono, compté en ticks, n'en souffre pas
- [x] Victoire : flash doré et pluie de pièces, butin qui se compte ; mort : héros à terre et couleurs éteintes ; le verdict attend 0,8 s
- [x] « Animations réduites » (ou le réglage du système) : ni secousse, ni éclats, ni arrêt sur image ; chiffres fixes et flash atténué
- [x] Replays : mêmes effets (sans arrêt sur image), figés en pause, remis à zéro au retour en arrière
- [x] Tests ; captures dans Chrome sans écran (ordinateur et format téléphone)
- [ ] Essai par l'utilisateur, sur ordinateur et téléphone (intensités à régler, fluidité sur téléphone)

#### Tester
1. `npm run dev`, piller un château ou tester le sien : frapper un gardien avec chacun des trois héros (couleur des chiffres), marcher sur une mine, gagner, mourir.
2. Sur téléphone, surveiller le compteur d'images pendant une explosion ou la pluie de pièces.
3. Menu → Réglages → « Animations réduites » : les effets forts disparaissent.
4. Journal → « Revoir » : pause, ×4, retour en arrière.

#### Limites assumées
- Jusqu'à 220 éclats affichés à la fois, un objet chacun : à regrouper (`InstancedMesh`) si un téléphone peine.
- Le compteur de butin n'apparaît que sur un raid réglé par le serveur.
