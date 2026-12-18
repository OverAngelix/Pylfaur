# Étape 6 · Le mage

Catalogue : Boule de feu · Nova de givre · Chaîne d'éclair ; **Flash** (ex-Éclair) · Faille · Emprise ; Barrière · Sanctuaire · Brise-temps.
Même méthode que l'archer et l'épéiste ([09-archer.md](09-archer.md), [10-epeiste.md](10-epeiste.md)).

> Travail fait pendant que l'utilisateur dormait, avec son accord. L’utilisateur a ensuite confirmé sa validation.

## Les six compétences

| Compétence | Emplacement | Ce qu'elle fait | Recharge |
|---|---|---|---|
| **Nova de givre** | 1 | Onde de 2,5 cases autour du héros : 2 dégâts, gardiens ralentis de moitié 3 s. Ne part pas sans gardien à portée | 10 s |
| **Chaîne d'éclair** | 1 | Foudroie le gardien le plus proche (4 dégâts, 5 cases), puis rebondit sur 2 voisins à 3 cases (3 puis 2) | 9 s |
| **Faille** | 2 | Attire pendant 2 s, à 80 unités par tick, les gardiens à moins de 4,5 cases | 12 s |
| **Emprise** | 2 | Prend le contrôle d'un gardien en vue (7 cases) pendant 10 s : il va vers le gardien hostile le plus proche et le frappe de sa force habituelle, jamais le héros ; le héros ne le vise plus | 25 s |
| **Sanctuaire** | 3 | Zone de 2 cases pendant 5 s : le héros s'y soigne de 1 PV toutes les 0,5 s, les gardiens y sont ralentis | 18 s |
| **Brise-temps** | 3 | Fige (étourdit) tous les gardiens dans 8 cases pendant 3 s ; ils peuvent subir des dégâts | 30 s |

**Flash** reste la compétence de base du deuxième emplacement (téléportation de 4 cases) : seul son nom change.

## Ce qui a été ajouté dans la simulation

- **`mage-skills.ts`** (nouveau) : les six compétences ci-dessus et les effets de durée du mage (recharge accélérée pendant le Brise-temps, Barrière qui se reforme, gardiens contrôlés, explosions de brûlés).
- **Gardiens contrôlés** : trois champs sur `Guardian` (`dominateTicks`, `dominateBlast`, `dominatePower`), absents de l'empreinte tant qu'aucun gardien n'est contrôlé. Un gardien contrôlé n'attaque plus le héros, n'est plus une cible de ses compétences ni de son attaque.
- **Zones** : une zone peut **suivre le héros** (`follow`) ou **le protéger des projectiles** (`shield`).
- **Projectiles** : ils gardent le rang de leur tireur (`from`), ce qui permet à la Barrière de les lui renvoyer.
- **Boule de feu** : zone de feu au sol, brûlure, bonus contre un gardien ralenti ou gelé, bonus dans une faille, explosion d'un brûlé qui meurt.
- **Flash** : à travers les murs, dégât aux gardiens frôlés (à une case du trajet), image qui attire.
- **Barrière** : renvoie les projectiles à leur tireur, onde et soin quand elle cède, plus rapide, se reforme seule, ou 80 PV d'absorption sans aucun sort.
- **Arbre** : zone des sorts (`zone`), durée des zones et barrières (`span`), durée des statuts posés (`status`).
- Chaîne d'éclair : le tracé est enregistré sur le héros (`fxPath`, rendu seulement, hors empreinte) pour que le client dessine les traits.

## Les nœuds de l'arbre

**Les 117 nœuds sont actifs** et atteignables depuis le centre (testé). Adaptations de sens :
- `blink.nC` : « traverses » → **frôles** (tous les gardiens sont solides, on ne peut pas en traverser un) ;
- `frostnova.s2`, `sanctuary.s2` : « ralentissement plus fort » n'existe pas (un seul niveau de ralentissement) → **plus long** ;
- `dominate.nA` : « attire l'attention des autres » → **ralentit les gardiens à 2 cases du gardien contrôlé**.

## Côté client

- Six icônes (`snow`, `chain`, `rift`, `mind`, `sanctuary`, `clock`), six textes, six événements, six sons.
- `scene/effects.ts` : givre (anneaux, flocons), traits de foudre de saut en saut, anneau qui se resserre, halo violet **qui reste** sur le gardien contrôlé, cercle de lumière, grand anneau pâle du temps figé ; `archer-effects.ts` passe de 4 à 8 traits de foudre pour la chaîne.
- Six démonstrations dans `/model/effets`.
- **Gestes** : six clips de la bibliothèque (`Spell_Simple_Enter`, `Spell_Simple_Shoot`, `Spell_Simple_Idle_Loop`, `Interact`, `Fixing_Kneeling`, `Idle_Rail_Call`) ; le modèle passe de 9 à 15 clips. **Je ne les ai pas vus jouer** : à juger dans `/model/e-hero-mage`.

## Tests

`tests/sim/mage-skills.test.ts` (39 tests) et `tests/client/mage-effects.test.ts`. Les tests qui fabriquent des gardiens ou des projectiles à la main ont reçu les nouveaux champs.

## Équilibrage

Même banc que l'épéiste (robots qui jouent les compétences équipées, trois builds types, niveaux 10, 25, 50). Résultats (10 graines) :

| Build | Niveau | Points | Combat | Rush | Durs |
|---|---|---|---|---|---|
| mage sans build | 1 | 0 | 86 % | 29 % | 0 % |
| Orage (chaîne d'éclair, faille, brise-temps) | 10 / 25 / 50 | 40 / 100 / 145 | 100 / 100 / 100 % | 29 % | 20 / 0 / 37 % |
| Contrôle (nova de givre, emprise, sanctuaire) | 10 / 25 / 50 | 39 / 100 / 136 | 93 / 100 / 100 % | 29 % | 0 / 3 / 0 % |
| Feu (boule de feu, flash, barrière améliorés) | 10 / 25 / 50 | 40 / 99 / 99 | 100 / 100 / 100 % | 29 % | 7 / 100 / 100 % |

**À retenir** :
- Le mage sans aucune nouvelle compétence (remplissage de bonus généraux seul) bat déjà 100 % des châteaux durs au niveau 25, après 11 à 22 % entre les niveaux 12 et 20 : un palier net, dû à sa boule de feu et à son attaque en zone face à des gardiens immobiles.
- Le build « Orage » est le seul qui bat un château dur dès le niveau 10 (20 %) : l'enchaînement chaîne d'éclair + faille est puissant sur des gardiens alignés.
- Le build « Contrôle » plafonne à 0 % : le robot n'utilise l'Emprise et le Sanctuaire que dans des cas étroits ; ça dit surtout que **le robot joue mal le contrôle**, pas que le contrôle est faible.
- Rien n'a été retouché ; c'est à régler à la main à l'étape 7. Bornes verrouillées dans `tests/sim/class-balance.test.ts`.

## Points de validation de la classe

- Les six compétences à la main (surtout l'Emprise et la Faille, les plus neuves)
- Les six gestes et leurs durées
- Le Flash : le nom et les dégâts de Trace électrique.

## Flash à travers les gardiens

- [x] Dès le build de base, Flash traverse les gardiens et s’arrête sur une position libre. Flash spectral permet aussi de traverser les murs.
- [x] Trace électrique blesse les gardiens traversés ou frôlés. Les replays versions 1 à 3 gardent l’ancien déplacement.
- [ ] Revoir l’équilibrage après ce changement. Sur le banc d’essai, le mage gagne 91 % des raids sur les châteaux gardés et remporte les 10 essais de « Mur de boucliers » en mode combat.

## Rayon d’impact du tir de base

- [x] Deux petits nœuds à 2 points chacun, sur une branche latérale qui part de Grand mage. Éclat élargi porte le rayon à 1,25 case, puis Onde arcanique à 1,5 case.
- [x] La fiche du mage affiche la valeur effective avec ses autres stats.
