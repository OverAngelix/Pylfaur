# Étape 4g · La mine et la clairière (rétention hors raid)

Chantier **terminé et validé par l'utilisateur**. Ajouté à sa demande, hors feuille de route du GDD (qui prévoit déjà « matériaux : mines et ateliers du château »). Fait **en parallèle de la bêta fermée** (étape 5) : les testeurs l'essaient aussi. Plan validé par l'utilisateur.

## Objectif

Donner une raison de revenir entre deux raids sans clic ni mini-jeu : des mineurs et des bûcherons produisent seuls, le serveur calcule tout depuis la dernière connexion. L'**or** reste le nerf de la guerre (raids) ; les **matériaux** viennent surtout de l'Atelier.

## Décisions de l'utilisateur

- Deux matériaux : **bois** (clairière) et **pierre** (mine). Les ressources rares sont laissées de côté pour l'instant.
- **Aucun clic** : l'Atelier montre une carte 2D vue de dessus, où les mineurs se déplacent et creusent une grille case par case ; quand elle est finie, une nouvelle, plus profonde et plus riche, apparaît. Dans la clairière, les bûcherons coupent du bois.
- **La descente à la grille suivante se paie en or** : une grille finie fait attendre les mineurs au fond jusqu'à ce que le joueur paie. Une grille ne doit pas se finir en une minute : elle prend des heures, ce qui force à revenir.
- Production **calculée à la lecture** depuis la dernière connexion (comme le trésor), **limitée par la taille de l'entrepôt**, qu'on agrandit avec de l'or.
- Raids : peu de matériaux, de l'or non négligeable.
- Les mineurs et bûcherons s'achètent avec de l'or ; leur nombre maximal dépend du niveau du château.

## Découpage

- **4g-1 · Règles, base et API** (sans dessin) : à valider avec le tableau de `npm run economy` avant 4g-2.
- **4g-2 · Atelier en carte 2D** (client).

### 4g-1 · Règles, base et API

- [x] Plan validé
- [x] `packages/sim/src/workshop.ts` : grilles de la mine (profondeur, cases, pierre par case, prix de la descente), production de pierre (mineurs, entrepôt plein = on s'arrête) et de bois (bûcherons), prix des travailleurs, entrepôt (capacité et prix), butin de raid en bois et pierre
- [x] `levels.ts` : les prix d'amélioration du château en or + bois + pierre ; `economy.ts` : l'ancien revenu passif de matériaux disparaît
- [x] `progression.ts` et `npm run economy` : le joueur simulé achète des travailleurs, descend, agrandit l'entrepôt
- [x] Migration `add-workshop` : table `workshops` (travailleurs, profondeur, cases creusées, stocks et instants) ; les matériaux existants sont répartis en bois et pierre
- [x] `server/src/workshop-store.ts` + routes `POST /api/workshop/hire`, `/descend`, `/warehouse` ; profil enrichi (`wood`, `stone`, `workshop`)
- [x] Raids : le butin en bois et pierre arrive dans l'entrepôt ; seed mis à jour
- [x] Client minimal pour que le jeu reste jouable : bois et pierre dans le menu, l'Atelier (prix de l'amélioration), le verdict du raid
- [~] Tests (sim, serveur, client) et type-check : tout est vert sauf `editor-canvas-3d` (éditeur 3D), qui échoue sur des modifications non commitées d'une autre session (`editor-scene.ts`), pas sur ce chantier

#### Valeurs retenues (toutes réglables dans `workshop.ts`, `levels.ts`)

- Mine : première grille 6 × 6 (36 cases), +1 de côté par descente jusqu'à 12 × 12, 20 profondeurs ; un mineur creuse 4 cases par heure ; une case donne `1 + profondeur` pierres ; descendre de la profondeur *p* coûte `100 × p²` or.
- Clairière : un bûcheron coupe 6 bois par heure. Au lieu de modéliser chaque arbre, le nombre de bûcherons est borné par le niveau du château (la clairière « est pleine » au maximum).
- Travailleurs : un mineur et un bûcheron offerts ; le n-ième coûte *n* fois 60 or (mineur) ou 50 or (bûcheron) ; maximum 2 + niveau mineurs et 1 + niveau bûcherons.
- Entrepôt : 10 niveaux, 400 à 13 000 de chaque ressource, 300 à 70 000 or ; plein, les mineurs et bûcherons attendent sans rattraper le temps perdu.
- Raids : 5 + niveau du château pillé, réparti entre bois et pierre (l'or n'a pas changé).
- Améliorations du château : prix en bois et en pierre (anciens « matériaux » × 0,7 puis répartis en 40 % de bois et 60 % de pierre).

#### Rythme obtenu (`npm run economy`, 70 % de victoires, trésors à 60 %)

| Niveau | Or | Bois | Pierre | occasionnel (3/j) | régulier (8/j) | assidu (15/j) |
|---|---|---|---|---|---|---|
| 2 | 600 | 40 | 70 | 2 j | 1 j | 0.7 j |
| 3 | 1000 | 90 | 130 | 7 j | 3 j | 2 j |
| 4 | 3500 | 150 | 240 | 12 j | 5 j | 3 j |
| 5 | 3800 | 240 | 370 | 19 j | 7 j | 4 j |
| 6 | 15000 | 360 | 540 | 30 j | 12 j | 7 j |
| 7 | 22500 | 490 | 740 | 47 j | 18 j | 10 j |
| 8 | 75000 | 670 | 1010 | 78 j | 30 j | 16 j |
| 9 | 88000 | 850 | 1270 | 113 j | 43 j | 23 j |
| 10 | 170000 | 980 | 1470 | 160 j | 61 j | 33 j |

Le rythme du joueur assidu reste proche de la cible d'avant l'Atelier ; les seuils des tests ont été desserrés de peu (niveau 3 : 2,2 jours au plus, niveau 5 : 4,5).

### 4g-2 · Atelier en carte 2D (abandonnée en cours de route)

Plan validé, fait en deux sous-étapes (4g-2a : mine en carte 2D avec mineurs animés, grille propre à chaque compte ; 4g-2b : clairière animée, entrepôt à jauges, onglets, résumé de visite, sons). **Après essai, l'utilisateur a jugé les animations de la mine et de la clairière « pas ouf » : elles ont été retirées** (cartes canevas, onglets, grille propre à chaque compte, graine du compte dans l'API ; code visible dans l'historique git, commits `✨ client : Carte 2D de la mine…` et `✨ client : Clairière animée…`).

Gardé de 4g-2 :
- [x] Compteurs de bois et de pierre en direct (`workshop-live.ts`) : le client rejoue la production avec le code de `packages/sim`, horloge recalée sur celle du serveur ; le profil est relu chaque minute sur l'écran
- [x] Durées annoncées : « Grille finie dans… », « Entrepôt plein de bois dans… » (`mineRemainingMs`, `stockFullMs`)
- [x] Entrepôt : deux jauges (bois, pierre) avec sa taille, et l'agrandissement
- [x] Résumé « Depuis ta dernière visite » (`workshop-visit.ts`)
- [x] Sons de l'Atelier : `hire`, `descend`, `warehouse`
- [x] Mise en page : deux colonnes sur ordinateur (Atelier à gauche, château et amélioration à droite), une colonne sur téléphone

- [x] Essayée en vrai par l'utilisateur et validée
