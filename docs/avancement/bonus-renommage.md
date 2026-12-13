# Bonus : renommage en Pylfaur

Décidé le 2026-12-13 : le jeu s'appelait « Burgle Burg », trop dur à dire. Il s'appelle **Pylfaur** partout, adresse **pylfaur.moonfeather.fr**, base de production comprise (nouveau volume, avec copie des données).

## Suivi

- [x] Code, textes, paquets et documentation
- [x] Manifestes (`docs/deploy/` et `real-deploiement/`, hors git)
- [x] Base locale `server/data/pylfaur.db`
- [x] Tests et type-check
- [x] Dépôt GitHub (renommé par l'utilisateur) et `git remote`
- [x] Dossier de travail `~/Pylfaur`, avec la mémoire de Claude Code (`~/.claude/projects/`)
- [x] Enregistrement DNS `pylfaur` (utilisateur)
- [ ] Migration du VPS (utilisateur, avec `real-deploiement/migrer.sh`)

## Points d'attention

- Rien n'est poussé sans demande : un push sur `main` construit les nouvelles images.
- Sur le VPS, copier la base **avant** de démarrer le nouveau serveur, sinon il en crée une vide.
- Ne pas supprimer l'ancien volume `burgle-burg-db` avant d'avoir vérifié les comptes et les châteaux sur la nouvelle adresse.

La marche à suivre pour le VPS et les suppressions est dans `real-deploiement/MIGRATION.md` (hors git).
