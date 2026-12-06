# Suivi d'avancement

Une ligne par étape de la feuille de route du [GDD](../Projet%20Castle%20Raid%20-%20GDD%20et%20choix%20de%20stack.md). Chaque étape a son fichier (créé quand son plan est validé) avec ses sous-tâches : cocher `[x]` quand c'est fait, `[~]` quand c'est en cours, `[ ]` sinon. Mis à jour au fil du développement.

Statuts : À faire · Plan à valider · En cours · À valider (fait, attend la relecture) · Terminé · V2 (reporté).

| # | Étape | Critère de passage (GDD) | Statut | Fichier |
|---|-------|--------------------------|--------|---------|
| 0 | Socle du dépôt (git, CLAUDE.md, suivi, commandes) | Dépôt prêt, conventions écrites | À valider | (ce fichier) |
| 1 | Prototype du raid | Résultat identique des deux côtés (client / serveur) et fluidité acceptable sur mobile | Plan à valider | — |
| 2 | Éditeur de château | Un château publié est jouable par un autre compte | À faire | — |
| 3 | Comptes et boucle asynchrone | Deux testeurs s'attaquent mutuellement sans intervention manuelle | À faire | — |
| 4 | Contenu du MVP | Aucune classe ne domine dans les tests | À faire | — |
| 5 | Bêta fermée communautaire | Une partie complète sans bug bloquant, sur ordinateur et mobile | À faire | — |
| 6 | Ouverture publique (PWA) | — | À faire | — |

## Étape 0 · Socle du dépôt

- [x] `git init` (branche `main`), `.gitignore`
- [x] GDD versionné dans `docs/`
- [x] `CLAUDE.md` (façon de travailler, architecture cible, règles techniques, tests, commits)
- [x] Commande `/commit` (gitmoji, scopes `sim` / `server` / `client` / `conf`)
- [x] Suivi d'avancement (cette page)
- [ ] Validation de l'utilisateur

## Décisions actées

- Design brut (formes primitives) jusqu'à nouvel ordre ; les assets Synty viennent plus tard.
- Travail par étapes : plan validé avant chaque étape, compte rendu et mode d'emploi du test à la fin.
- Tests dans `/tests` (`sim`, `server`, `client`).
- Tout en français.
