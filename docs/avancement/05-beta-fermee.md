# 05 · Bêta fermée communautaire

Statut : En cours

Critère de passage (GDD) : une partie complète sans bug bloquant, sur ordinateur et mobile.

Contenu prévu par le GDD : classement, replays, retours des premiers joueurs. Le découpage commence par les replays ; la suite sera planifiée ensuite.

## Décisions actées

- **Replays pour l'attaquant et le défenseur**, depuis le journal.
- **Vue d'ensemble du château réservée au défenseur** : l'attaquant ne revoit que ce que la caméra du héros montre.
- **Replays gardés 14 jours** (`REPLAY_RETENTION_DAYS`), puis les entrées sont effacées ; la ligne du journal reste.
- **Pas de version des règles à tenir à la main** : avant d'envoyer un replay, le serveur le rejoue et compare au résultat enregistré. S'il diffère, le replay est annoncé comme datant d'une ancienne version.
- **Pastille « nouveaux raids »** sur le journal tant que les raids subis n'ont pas été consultés.
- Hors périmètre pour l'instant : partage d'un replay par lien.

## Sous-étapes

### 5a · Replays : simulation et serveur (à valider)

- [x] `createReplayPlayer` (`packages/sim/src/replay.ts`) : déroule un replay tick par tick ; `runRaid` s'en sert, le spectateur voit donc exactement ce que le serveur a validé
- [x] `GET /api/raids/:id/replay` : plan du raid, replay, résultat, pseudos et rôle (`attacker` ou `defender`), pour les deux seuls concernés
- [x] Effacement des entrées après 14 jours, fait au fil des appels (pas de tâche planifiée)
- [x] Migration `add-replays` : marque « vu par le défenseur » (les raids d'avant sont considérés comme vus) et index
- [x] `newRaids` dans `GET /api/profile` ; `unread` et `replayable` dans le journal
- [x] Tests : lecteur identique à `runRaid` avec les trois héros, droits d'accès, plan d'origine, replay périmé ou effacé, comptage des nouveaux raids
- [ ] Validation de l'utilisateur

| Route | Réponse |
|-------|---------|
| `GET /api/raids/:id/replay` | 200 `{ raidId, role, attacker, target, plan, replay, result, at }` ; 404 raid inconnu, d'un autre joueur ou non terminé ; 409 `outdated-rules` ; 410 `replay-deleted` |
| `GET /api/raids/received` | ajoute `unread` et `replayable` ; la consultation marque tous les raids subis comme vus |
| `GET /api/raids/sent` | ajoute `replayable` |

### 5b · Replays : visionneuse

- [ ] Bouton « Revoir » dans le journal (« Subis » et « Lancés »)
- [ ] Écran replay : scène du raid, PV et chrono, sans commandes de jeu
- [ ] Lecture, pause, vitesse ×1 ×2 ×4, barre de progression, recommencer
- [ ] Caméra du héros ; vue d'ensemble pour le défenseur
- [ ] Pastille sur le bouton du journal dans le menu, nouveaux raids signalés dans la liste
- [ ] Boutons tactiles, tests du client, essai à deux comptes
