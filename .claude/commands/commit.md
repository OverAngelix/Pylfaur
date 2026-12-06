---
description: "Crée les commits git au format du projet <gitmoji> <scope> : <description>"
argument-hint: "[consigne facultative]"
---

# Commit

Rédige et crée les commits du projet selon la nomenclature ci-dessous. Consigne éventuelle de l'utilisateur : $ARGUMENTS

## Format

```
<gitmoji> <scope> : <description courte>

- <fichier ou zone> : <ce qui a changé>
- <fichier ou zone> : <ce qui a changé>
```

- `<gitmoji>` : l'emoji (le caractère, pas le code `:sparkles:`) en tout début de titre, suivi d'une espace. **C'est lui qui donne le type du commit**, il n'y a pas d'autre étiquette de type :
  - ✨ nouvelle fonctionnalité
  - 🐛 correction de bug
  - ♻️ refactor (même comportement)
  - 📝 documentation
  - ✅ tests
  - 🔧 maintenance, dépendances, configuration
  - et, quand il décrit mieux le changement : 🎨 style de l'interface, ⚡️ performance, 🔒️ sécurité, 🗃️ base de données, 🚚 déplacement ou renommage, 🔥 suppression de code, 🚧 travail en cours.
- `<scope>` : `sim` (paquet de simulation partagé), `server`, `client` ou `conf` (outillage, configuration racine, `CLAUDE.md`, `.claude/`, `.gitignore`, `docs/`). Les tests prennent le scope du code qu'ils testent. Deux scopes au plus, séparés par une virgule sans espace (`sim,server`) ; au-delà, scinder le commit.
- Pas de crochets, pas de `#-`. Le numéro de ticket n'est écrit que s'il existe, en fin de titre : `(#12)`.
- Titre : 72 caractères au plus, emoji et scope compris, au présent ou à l'infinitif, en français, sans point final. Il doit se lire tel quel dans `git log --oneline`.
- Corps : séparé du titre par une ligne vide, une ligne `- <fichier ou zone> : <changement>` par élément modifié.
- Aucune signature ni ligne `Co-Authored-By`.

Exemple :

```
✨ sim : Générateur aléatoire à graine et pas de temps fixe

- packages/sim/src/rng.ts : ajouté (mulberry32, sans Math.random)
- packages/sim/src/step.ts : boucle de simulation à pas fixe
- tests/sim/rng.test.ts : mêmes graines, mêmes suites
```

## Procédure

1. Lancer `git status` et `git diff` (y compris `git diff --staged`) pour voir ce qui change.
2. Regrouper les changements par sujet. Des changements sans rapport font des commits séparés.
3. Pour chaque commit, indexer uniquement ses fichiers (`git add <fichiers>`, jamais `git add -A` à l'aveugle) et ne pas embarquer de fichier généré ni de secret (`.env`, `node_modules`, `dist`).
4. Créer le commit avec le message au format ci-dessus (`git commit` avec le message en entrée, corps compris).
5. Afficher `git log --oneline` des commits créés. Ne jamais pousser (`git push`) sans demande explicite.
