# CLAUDE.md

Ce fichier guide Claude Code (claude.ai/code) pour travailler dans ce dépôt.

## Projet

Castle Raid (titre de travail) : jeu gratuit en 3D, dans le navigateur (ordinateur et mobile). Chaque joueur conçoit un château piégé, puis pille ceux des autres lors de raids courts (2 à 3 minutes). Jeu **asynchrone** : le défenseur est hors ligne pendant le raid, le client joue contre un instantané du plan et le serveur **rejoue le raid** pour valider score et butin.

Référence complète : [docs/Projet Castle Raid - GDD et choix de stack.md](docs/Projet%20Castle%20Raid%20-%20GDD%20et%20choix%20de%20stack.md) (GDD, stack, risques, feuille de route en 6 étapes). En cas de doute sur une règle de jeu, le GDD fait foi ; si on s'en écarte, le dire et mettre le GDD ou [docs/avancement/](docs/avancement/README.md) à jour.

## Façon de travailler (à respecter)

- **Toujours répondre et écrire en français** (messages, commentaires, docs, commits).
- **Par étapes, avec validation.** Avant chaque nouvelle étape : présenter un **plan** (ce qui sera fait, fichiers prévus, comment ce sera testé, points ouverts) et **attendre la validation** de l'utilisateur. Pas de code d'une étape non validée. Le découpage doit rester lisible en relecture ; si l'utilisateur dit que c'est trop court ou trop long, adapter la taille des étapes.
- **Fin d'étape** : dire ce qui a été fait, expliquer les fichiers et fonctionnalités importants, et **comment le tester** (commande, URL, scénario) quand c'est testable.
- **Commits** : on peut commiter en avance, au fil de l'étape, avec `/commit` (voir plus bas). Ne jamais pousser sans demande explicite.
- **Suivi** : tenir [docs/avancement/](docs/avancement/README.md) à jour au fur et à mesure (cases `[x]` / `[~]` / `[ ]`, statut dans le tableau). Un fichier par étape, créé quand son plan est validé.
- **Design brut pour l'instant** : formes primitives Three.js (boîtes, cylindres, couleurs unies), HTML/CSS minimal. Pas d'assets Synty ni de travail de style avant que l'utilisateur le décide. Garder le chargement de modèles remplaçable (un identifiant d'asset → un modèle) pour brancher les vrais GLB plus tard.

## Stack et architecture cible

TypeScript partout. Monorepo npm (workspaces) :

| Dossier | Rôle |
| --- | --- |
| `packages/sim/` | Simulation déterministe **partagée** client et serveur : règles, entités, pièges, validation d'un plan, rejeu d'un raid. Aucune dépendance au rendu, au DOM, à Node ni à Vue. |
| `client/` | Three.js (rendu, caméra, entrées clavier/souris/tactile), Vite ; interface en HTML/CSS, Vue 3 quand les écrans se multiplient. |
| `server/` | Node.js + Fastify : API, appariement, **rejeu et validation des raids**. PostgreSQL à partir de l'étape 3 (comptes, châteaux, replays). |
| `tests/` | Tous les tests : `tests/sim/`, `tests/server/`, `tests/client/` (voir plus bas). |
| `docs/` | GDD, suivi d'avancement (`docs/avancement/`). |

Outils retenus (à confirmer dans le plan de l'étape 1) : Vitest pour tous les tests, jsdom pour le client, Playwright seulement si un test de bout en bout devient utile.

## Règles techniques non négociables

- **Déterminisme de `packages/sim`** : pas de pas de temps variable (pas fixe), pas de `Math.random()` (générateur à graine), pas de `Date.now()` / `performance.now()`, pas d'itération dépendant de l'ordre d'objets non maîtrisé, calculs en entiers ou virgule fixe pour tout ce qui influe sur le résultat. Le rendu peut interpoler en flottants, la simulation non.
- **Séparation simulation / rendu** : le client lit l'état de la simulation pour dessiner, jamais l'inverse. L'état de la simulation ne passe pas par la réactivité de Vue.
- **Le serveur ne fait pas confiance au client** : il reçoit graine + entrées, rejoue avec le même code `packages/sim`, plafonne le butin, limite les raids par jour. Toute règle de jeu vit dans `packages/sim`, jamais dupliquée dans le client ou le serveur.
- **Mobile dès le départ** : toute fonctionnalité d'interaction est pensée tactile (joystick virtuel, glisser-déposer, pincement), pas seulement clavier/souris.
- **Données de château versionnées** (champ de version dans le format), pour pouvoir migrer.
- **Originalité** : noms, héros, monstres, univers et visuels originaux ; ne rien copier de The Mighty Quest for Epic Loot ni de son contenu.

## Tests

- Tous dans `/tests`, un sous-dossier par paquet : `tests/sim/`, `tests/server/`, `tests/client/`. Nommage `*.test.ts`.
- Le code livré doit avoir ses tests, **backend comme frontend** : logique du client (entrées, caméra, conversion état → scène, éditeur) testée sans navigateur autant que possible ; rendu Three.js vérifié par des tests sur la scène construite, pas sur des pixels.
- Tests clés à toujours garder verts : **replays croisés** (même graine + mêmes entrées → même résultat côté client et côté serveur) et déterminisme de la simulation.
- Avant de dire qu'une étape est terminée : lancer toute la suite et le type-check, et le dire honnêtement s'il reste un échec.

## Commandes

À remplir à l'étape 1 (installation, `dev`, `build`, `test`, `typecheck`). Environnement : Node 24, npm 11 ; PostgreSQL n'est pas installé en local (nécessaire seulement à partir de l'étape 3).

## Conventions de commit

Définies dans [.claude/commands/commit.md](.claude/commands/commit.md) (commande `/commit`) :

- Titre : `<gitmoji> <scope> : <description courte>`, 72 caractères au plus (emoji et scope compris), en français, au présent ou à l'infinitif, sans point final.
- `<gitmoji>` : l'emoji lui-même en tête du titre ; **il porte le type du commit**, il n'y a pas d'autre étiquette (✨ fonctionnalité, 🐛 bug, ♻️ refactor, 📝 documentation, ✅ tests, 🔧 maintenance et configuration ; 🎨, ⚡️, 🔒️, 🗃️, 🚚, 🔥, 🚧 quand ils décrivent mieux).
- `<scope>` : `sim`, `server`, `client` ou `conf` (outillage, configuration racine, `CLAUDE.md`, `.claude/`, `.gitignore`, `docs/`). Deux scopes au plus, séparés par une virgule ; au-delà, scinder le commit.
- Corps : une ligne `- <fichier ou zone> : <changement>` par élément modifié, séparé du titre par une ligne vide.
- Aucune signature ni ligne `Co-Authored-By`.
- Indexer les fichiers explicitement (jamais `git add -A` à l'aveugle), ne pas embarquer de fichier généré ni de secret (`.env`, `node_modules`, `dist`), ne jamais pousser sans demande explicite.
