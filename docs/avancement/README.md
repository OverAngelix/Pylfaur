# Suivi d'avancement

Une ligne par étape de la feuille de route du [GDD](../Projet%20Castle%20Raid%20-%20GDD%20et%20choix%20de%20stack.md). Chaque étape a son fichier (créé quand son plan est validé) avec ses sous-tâches : cocher `[x]` quand c'est fait, `[~]` quand c'est en cours, `[ ]` sinon. Mis à jour au fil du développement.

Statuts : À faire · Plan à valider · En cours · À valider (fait, attend la relecture) · Terminé · V2 (reporté).

| # | Étape | Critère de passage (GDD) | Statut | Fichier |
|---|-------|--------------------------|--------|---------|
| 0 | Socle du dépôt (git, CLAUDE.md, suivi, commandes) | Dépôt prêt, conventions écrites | Terminé | (ce fichier) |
| 1 | Prototype du raid | Résultat identique des deux côtés (client / serveur) et fluidité acceptable sur mobile | Terminé | [01-prototype-raid.md](01-prototype-raid.md) |
| 2 | Éditeur de château | Un château publié est jouable par un autre compte | Terminé | [02-editeur-de-chateau.md](02-editeur-de-chateau.md) |
| 3 | Comptes et boucle asynchrone | Deux testeurs s'attaquent mutuellement sans intervention manuelle | Terminé | [03-comptes-et-boucle-asynchrone.md](03-comptes-et-boucle-asynchrone.md) |
| 4 | Contenu du MVP | Aucune classe ne domine dans les tests | En cours (4a, 4b et 4c validées, 4d faite et à valider) | [04-contenu-du-mvp.md](04-contenu-du-mvp.md) |
| 5 | Bêta fermée communautaire | Une partie complète sans bug bloquant, sur ordinateur et mobile | À faire | — |
| 6 | Ouverture publique (PWA) | — | À faire | — |

## Étape 0 · Socle du dépôt

- [x] `git init` (branche `main`), `.gitignore`
- [x] GDD versionné dans `docs/`
- [x] `CLAUDE.md` (façon de travailler, architecture cible, règles techniques, tests, commits)
- [x] Commande `/commit` (gitmoji, scopes `sim` / `server` / `client` / `conf`)
- [x] Suivi d'avancement (cette page)
- [x] Validation de l'utilisateur

## Décisions actées

- Identité git du dépôt : OverAngelix. Pas de remote ni de push tant que l'utilisateur ne le demande pas.
- Code : identifiants en anglais, commentaires en français et rares, UI / docs / commits en français.
- Base de données : SQLite (`node:sqlite`), volume persistant en production (remplace PostgreSQL du GDD). La base arrive à l'étape 2b (châteaux publiés).
- Pas de commande `/etape` pour l'instant.
- Design brut (formes primitives) jusqu'à nouvel ordre ; les assets Synty viennent plus tard.
- Travail par étapes : plan validé avant chaque étape, compte rendu et mode d'emploi du test à la fin.
- Tests dans `/tests` (`sim`, `server`, `client`).
- Tout en français.
- Étape 2 : éditeur au niveau des cases (les modèles de salle viennent à l'étape 4) ; propriétaire = identifiant anonyme du navigateur jusqu'aux comptes (étape 3) ; SQLite dès 2b ; Vue 3 à partir de 2d.
