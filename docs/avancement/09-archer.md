# Étape 4 · L'archer, et le moteur d'arbre commun

Suite de [08-heros-competences.md](08-heros-competences.md). Plan validé par l'utilisateur. L'archer devient jouable de bout en bout : ses 9 compétences, son arbre de 121 nœuds, l'équipement depuis « Mon héros », effets, sons, animations. L'étape pose aussi le moteur d'arbre commun aux trois héros.

Catalogue de l'archer : Roulade · Repli · Camouflage ; Salve · Flèche entravante · Colère de foudre ; Désamorçage · Piège de chasseur · Flèche de poison (détail et valeurs dans [08-heros-competences.md](08-heros-competences.md) et la maquette [arbres-de-talents.html](../maquettes/arbres-de-talents.html)).

## Décisions

- Les trois héros passent au **nouvel arbre dès 4a** ; un nœud est **scellé automatiquement** tant que son effet n'est pas dans la simulation (aucun point n'est perdu).
- Rien de tout cela n'est en ligne : les identifiants de nœuds changent sans migration, les anciens builds retombent sur le build de base.
- **4 points par niveau** de héros (200 au niveau 50).
- Camouflage : un tir le brise, sauf avec le nœud « Ombre longue ». Colère de foudre : la flèche **s'arrête au premier mur**. Piège de chasseur : cases libres de la pièce du héros (salles de 7 × 5), positions tirées avec la graine du raid.
- Côté archer, seule la Salve change de valeur de base dans cette étape (1 → 2). Tourbillon et Boule de feu changent dans leurs étapes.
- Les notables et clés de voûte les plus exotiques arrivent en 4d, pas à l'équilibrage.
- Animations : d'abord les clips existants (choisis par compétence), puis les nouveaux gestes (`hero_archer.py`) montrés dans `/model` avant d'être branchés ; possibilité d'en faire une sous-étape 4e-2.

## Sous-étapes

| | Contenu | Statut |
|---|---|---|
| 4a | Moteur d'arbre : nœuds en données, modificateurs, scellement automatique, 4 points par niveau, écran adapté | Terminé (validé) |
| 4b | Statuts de gardien (immobilisé, ralenti, étourdi, empoisonné, brûlé) et zones au sol | Terminé (validé) |
| 4c | Les 6 compétences de l'archer et leurs nœuds numériques | Terminé (validé en raid) |
| 4d | Notables et clés de voûte de l'archer (comportements propres) | Terminé (validé) |
| 4e | Client et rendu, en trois temps : **4e-1** sélecteur de compétences, icônes, filtres de l'arbre ; **4e-2** effets visuels, statuts et zones visibles, sons ; **4e-3** nouveaux gestes (animations) | Terminé (validé) |
| 4f | Équilibrage de l'archer (`npm run balance`) | Faite, à valider |

Validation prévue après 4a, 4c et 4e.

## 4a · Moteur d'arbre

- [x] `packages/sim/src/trees/{sword,archer,mage}.ts` : l'arbre de chaque héros en **données** (117 nœuds achetables, parent, type, étiquette, compétence, bras, texte, modificateurs, liens de réseau), tirées de la maquette puis tenues à la main : **ce sont elles, pas la maquette, la source de vérité**
- [x] `talents.ts` réécrit : `TalentNode` (`kind` petit bonus / notable / clé de voûte / compétence, `skill`, `unlock`, `mods`), `TalentMod` (bonus de héros : vie, vitesse, dégâts, recharge, dégâts reçus, portée ; bonus de compétence : recharge, dégâts, rayon, portée, distance, durée, invulnérabilité, charge, absorption), `isSealed` automatique, `applyBuild` qui n'applique les bonus d'une compétence que si elle est équipée (les autres **dorment**)
- [x] `POINTS_PER_LEVEL` 2 → 4, `KEY_COST` 4 ; dégâts reçus (`damageTakenPercent`) dans `hurtHero` ; bonus de dégâts négatif géré dans `damageGuardian`
- [x] Client : disposition en rayons calculée depuis les parents (`talent-layout.ts`), formes selon le type (octogone, hexagone, étoile), compétences plus grosses avec leur nom, zoom de départ sur le centre et « Tout voir », bonus qui dort signalé, textes tirés des nœuds (`talent-text.ts`)
- [x] Tests : arbre (117 nœuds, 321 points, deux clés de voûte par compétence, scellement, validation, achat, `applyBuild`), disposition (écart minimal entre nœuds, secteurs), écran, textes, serveur adapté ; 2 729 tests verts, type-check propre
- [x] Essai en vrai par l'utilisateur ; arbre espacé à sa demande (compétences de base à 190 du moyeu, pas de 76 par profondeur)

État jouable au sortir de 4a : les bonus généraux (vie, vitesse, dégâts, recharges, dégâts reçus, portée de l'archer, quatre clés de voûte à compromis) et la recharge, la puissance et quelques notables des 9 compétences de base. Les compétences à débloquer, les soins et les statuts restent scellés.

Reste côté interface, pour 4e : les filtres « Allumer une compétence » de la maquette ne sont pas encore dans l'écran.

## 4b · Statuts de gardien et zones au sol

Moteur seulement : aucune compétence ne les pose encore (4c), les tests les posent à la main.

- [x] `statuses.ts` : étourdi (le gardien ne fait rien : ni vue, ni mouvement, ni coup, ni soin), immobilisé (ne bouge plus mais attaque encore, un archer tire toujours), ralenti (avance deux fois moins vite), empoisonné (`poisonTenths` dixièmes de vie perdus chaque seconde, sans triangle des affinités, il alerte le gardien). Un nouveau statut garde le plus long, il ne s'ajoute pas. Le décompte se fait en fin de tick : un statut de N ticks pèse sur N ticks.
- [x] `zones.ts` : un disque posé au sol (`spawnZone`, 16 au plus, la plus ancienne part la première) qui agit tout de suite puis toutes les `period` ticks : dégâts aux gardiens dedans (bonus du héros et de la compétence compris, triangle compris), ralentissement, immobilisation, étourdissement, soin du héros s'il est dedans (jamais au-delà de sa vie maximale) ; attraction vers le centre à chaque tick (sans traverser un mur ni entrer dans le héros) ; mode piège : agit une seule fois sur le premier gardien qui entre, puis disparaît.
- [x] Dans l'empreinte seulement quand un statut ou une zone est actif : les raids d'avant gardent la leur (replays de référence inchangés)
- [x] Tests : `tests/sim/statuses.test.ts` (19), `zones.test.ts` (16) : durée exacte, plus long gagne, chaque effet, empreinte et déterminisme ; 2 764 tests verts, type-check propre
- [x] Validation par l'utilisateur ; à sa demande, **brûlé** ajouté (un minuteur à part, comme le poison) : des statuts différents se cumulent et leurs dégâts s'additionnent, le même statut posé deux fois se renouvelle sans se doubler

Les statuts et les zones ne sont pas encore dessinés : teinte et icône sur le gardien, disque au sol, viennent en 4e.

## 4c · Les six compétences de l'archer

- [x] `content.ts` : six nouveaux effets (`backshot`, `camouflage`, `bind`, `thunder`, `huntertrap`, `poison`) et leurs compétences (`HERO_EXTRA_SKILLS`) : Repli, Camouflage, Flèche entravante, Colère de foudre, Piège de chasseur, Flèche de poison ; les emplacements de l'archer ont maintenant trois choix chacun
- [x] **Repli** : 5 dégâts sur la cible la plus proche (gardien, sinon barricade), puis recul de 3 cases à l'opposé ; sans cible, il ne part pas et ne se recharge pas. **Camouflage** : 4 s où les gardiens qui n'ont pas vu le héros ne le voient pas (un gardien déjà alerté le poursuit encore) ; un tir, une salve, une foudre, un poison ou un repli le brise, pas une roulade. **Flèche entravante** : donne 5 flèches (relancer remet à 5) ; chaque flèche immobilise sa cible 1 s. **Colère de foudre** : flèche en ligne droite dans le sens du regard, qui **s'arrête au premier mur ou à la première barricade** : 10 dégâts à chaque gardien sur la ligne, recharge 30 s. **Piège de chasseur** : 3 pièges sur des cases libres de la pièce du héros (7 × 5 cases), tirées avec la graine du raid ; chacun inflige 5 dégâts et ralentit 3 s le premier gardien qui le touche, puis disparaît ; jamais sur le départ, le trésor, un piège ou une barricade. **Flèche de poison** : 3 flèches sur les 3 gardiens les plus proches, à portée et en vue : 1 dégât par seconde pendant 4 s.
- [x] Nouveaux paramètres de nœuds : nombre (`count`) et largeur de la foudre ; les nœuds numériques des six compétences sont actifs (recharge, dégâts, portée, durée, distance de recul, nombre de flèches ou de pièges, durée d'immobilisation, largeur) ; le reste attend 4d
- [x] **Arbre de l'archer retouché** : les deux compétences de chaque bras étaient accrochées derrière des nœuds scellés (Double roulade, Zone persistante, Pièges retournés) et donc inaccessibles. La première est maintenant accrochée au premier palier de puissance, la seconde au notable de recharge de puissance (`roll.nB`, `volley.nB`, `disarm.nB`) : profondeurs différentes, atteignables dès 4c. Liens de réseau recalculés pour l'archer. L'épéiste et le mage gardent l'accrochage de la maquette, à revoir à leur étape.
- [x] Client : la barre de compétences montre la compétence équipée (nom et icône provisoire) ; textes de chaque compétence dans `hero-info.ts` (`skillInfo`)
- [x] Tests : `tests/sim/archer-skills.test.ts` (41 : chaque compétence, ses bonus d'arbre, replays rejoués avec empreinte identique), arbre, barre de compétences, textes
- [x] **Salve : pas de changement de valeur dans 4c.** J'avais prévu de la doubler sur les gardiens ; le robot archer battait alors à 60 % un donjon censé être très dur (35 % au plus). Ce réglage se fait avec `npm run balance` à l'étape 4f.
- [x] Validation par l'utilisateur (essayé en raid sur un château de la liste)
- [x] **Le test du château se joue avec le héros et le build du joueur** (décision de l'utilisateur : on prouve son château avec le héros qu'on joue, à son niveau, sinon aucun château complexe ne se publierait). Avant, le test jouait toujours le héros de base. Le serveur vérifie à la publication que le build de la preuve est celui du compte pour ce héros (`build-mismatch` sinon), pour qu'on ne prouve pas avec un build qu'on n'a pas.

Pas encore de rendu propre : les compétences utilisent l'éclat générique, le clip d'animation de leur emplacement et des icônes provisoires ; effets, sons, statuts visibles et nouveaux gestes viennent en 4e. Pour les essayer : `npm run seed:reset`, « Mon héros » → archer → arbre, débloquer une compétence (par exemple Repli : Recharge, Dégâts, puis Repli) et l'équiper, puis un raid sur un château de la liste ou le test de son propre château.

À faire en 4e : sélecteur de compétences sur « Mon héros » (les 3 compétences équipées, un bouton « Changer » par emplacement).

## 4d · Notables et clés de voûte de l'archer

Les 49 nœuds qui restaient scellés sont ouverts : **l'arbre de l'archer est entièrement jouable** (117 nœuds, tous atteignables depuis le centre). Livré en deux lots.

**Mécanisme** : un nœud peut poser un « bonus propre » à sa compétence (`param: 'extra'` avec une clé, voir `extras.ts`), que la simulation lit là où il compte ; il ne compte que si la compétence est équipée. Un nœud dont la clé n'est pas dans `IMPLEMENTED_EXTRAS` reste scellé : c'est ce qui a permis de livrer par lots.

- [x] **Lot 1 (27 nœuds)** : vitesse en plus 2 s après une roulade, un repli ou un désamorçage ; prochaine flèche plus forte après une roulade ; camouflage (tir sans le briser, vitesse en plus, premier tir ×2 / +1 dégât / ×4, Chasseur invisible : 8 s mais plus de tir) ; flèche entravante (+1 dégât, gardien immobilisé +20 % de dégâts, dernière flèche +8, +10 % de portée, filet : 3 flèches qui immobilisent aussi les voisins) ; Salve +10 % ; colère de foudre (barricades traversées et détruites, étourdissement, bonus sur un gardien étourdi, chaîne, Jugement ×3, Tempête : 5 éclairs au hasard) ; poison (contagion, poison mortel qui ne se soigne plus, épidémie) ; Maître des pièges, rayon du désamorçage.
- [x] **Lot 2 (22 nœuds)** : roulade à charges (Double roulade, Danse du vent : 3 roulades, recharge et distance divisées par deux), poussière qui ralentit, Fantôme (traverse les gardiens, recharge ×1,5) ; repli (invulnérable pendant le recul, cible ralentie, piège laissé sur place, recul explosif de 6 cases sans flèche) ; Disparition (les gardiens alertés perdent le héros 1 s) ; salve (zone persistante au sol, instantanée −30 %, tir en mouvement à demi-vitesse, tir de barrage ×3 à moitié, tireur d'élite : une flèche de 10 dégâts à portée doublée, sans barricades) ; pièges de chasseur (étourdissement, ralentissement plus long, Chasseur de primes : un seul piège énorme, Réseau : tous se déclenchent ensemble) ; désamorçage (pièges retournés : ils blessent les gardiens et plus le héros, Bricoleur : −30 % de recharge s'il coupe au moins 2 pièges, Reprogrammation : pièges à 1,5 case retournés 10 s) ; Chasseur solitaire (+20 % de dégâts s'il n'y a qu'un gardien en vue, −10 % sinon).
- [x] Nouveaux états dans la simulation, dans l'empreinte seulement quand actifs : charges de compétence, salves de barrage restantes, vitesse temporaire, prochaine flèche, camouflage frais, pièges retournés. Les gardiens en vue sont comptés à chaque tick (hors empreinte).
- [x] Deux textes de nœuds ajustés pour coller au comportement : dernière flèche (Chasseur de têtes), recharge du Bricoleur ; le nœud « coupe aussi les lames » du désamorçage devient « +10 % de rayon » (le désamorçage coupait déjà les lames).
- [x] Tests : `archer-notables.test.ts` (33) et `archer-notables-2.test.ts` (32) : chaque comportement, les replays rejoués avec empreinte identique ; arbre de l'archer entièrement ouvert et atteignable ; 2 879 tests verts, type-check propre
- [x] Validation par l'utilisateur, avec une demande : **rembourser un talent à l'unité** (voir ci-dessous)

Points d'attention : plusieurs de ces nœuds sont forts (Tempête, Jugement, Tir de barrage) ; leur réglage fin se fait en 4f avec `npm run balance`. Les pièges retournés frappent les gardiens par petits coups pendant la fenêtre dangereuse du piège (un dégât toutes les 10 ticks) : à juger au jeu.

### Remboursement d'un talent à l'unité (demandé à la validation de 4d)

- [x] `refundTalent` (simulation) : permis pour un nœud acquis dont aucun autre nœud acquis ne dépend ; le build rendu est canonique ; si le nœud débloquait la compétence équipée à son emplacement, la compétence de base se rééquipe. Prix : `REFUND_GOLD_PER_POINT` = 10 or par point rendu (20 pour un petit bonus, 30 un notable, 40 une clé de voûte ou une compétence), bien moins cher que la remise à zéro mais pas gratuit.
- [x] Serveur : `POST /api/heroes/:hero/refund` `{ id }`, dans une transaction (or débité une seule fois si deux demandes arrivent ensemble) ; 409 si d'autres talents en dépendent (`needed`), si le talent n'est pas acquis ou s'il manque de l'or.
- [x] Écran : bouton « Rembourser · N or » sur un nœud acquis, bloqué avec sa raison (« Rembourse d'abord les talents qui en dépendent », « Il te manque N or »).
- [x] Tests : règle (feuille, chaîne remboursée de bout en bout, échelle entre bras, refus, compétence équipée), route serveur (or, dépendances, concurrence), appel client et écran.

## 4e-1 · Sélecteur de compétences, icônes, filtres de l'arbre

- [x] **« Mon héros »** : chaque carte montre les compétences **équipées** (nom, recharge, description) et trois boutons d'emplacement « N · Changer » sous la carte. Toucher un emplacement ouvre une fenêtre avec les trois compétences de l'emplacement : équipée (cochée), **Équiper** si elle est débloquée, **À débloquer dans l'arbre** (renvoie à l'arbre de ce héros), ou **Bientôt** pour une compétence qui n'existe pas encore (épéiste, mage ; le nom vient du nœud de l'arbre). Équiper ne passe plus par l'arbre ; ça marche pour n'importe quel héros, pas seulement le choisi.
- [x] **Six icônes** pour les compétences de l'archer (repli, camouflage, flèche entravante, colère de foudre, piège de chasseur, flèche de poison), dessinées dans le style des autres (segments droits, pas de cercle), utilisées par la barre de compétences du raid, « Mon héros » et le choix.
- [x] **Filtres « Allumer »** dans l'arbre : un bouton par compétence (neuf) et un pour les bonus généraux ; un appui éteint tout le reste (un second rallume), sur téléphone la rangée défile de côté.
- [x] Tests : emplacements, fenêtre de choix et chacun de ses états, équipement, renvoi vers l'arbre, filtres.
- [x] Validation par l'utilisateur

Reste de 4e : **4e-2** effets visuels des six compétences (éclat propre à chacune, flèche en ligne de la foudre, disque des zones et des pièges posés, brume du camouflage), statuts visibles sur les gardiens (teinte et petite icône : étourdi, immobilisé, ralenti, empoisonné, brûlé), six sons ; **4e-3** nouveaux gestes de l'archer (`hero_archer.py`) jugés dans `/model` avant d'être branchés.

## 4e-2 · Effets, statuts et zones visibles, sons

- [x] **Six sons** fabriqués par le synthétiseur (`engine/tools/sounds/recipes.ts`) : repli (tir et bond), camouflage (brume qui se referme), flèche entravante (clou), colère de foudre (éclair et grondement), piège de chasseur (mâchoires qui claquent), flèche de poison (bouillonnement). Nouveaux événements du raid du même nom que les compétences.
- [x] **Effets de chaque compétence** (`effects.ts`, `archer-effects.ts`) : repli (poussière et étincelles là d'où il s'est élancé), camouflage (brume verte, et le héros devient **translucide** tant qu'il est camouflé), flèche entravante (fil d'ocre et étincelles), colère de foudre (**trait de lumière du héros au bout de la ligne**, secousse, flash vert, déchirure à l'arrivée), piège de chasseur (onde ambre à chaque piège posé), flèche de poison (lueur verte sur chaque gardien empoisonné).
- [x] **Zones au sol visibles** : chaque zone de la simulation a son disque et son contour qui respirent, colorés selon ce qu'elle fait (piège ambre, soin vert, attraction violette, ralentissement bleu, dégâts orange) ; un piège qui se déclenche **claque** (onde et étincelles).
- [x] **Statuts visibles sur les gardiens** : étoiles jaunes au-dessus de la tête (étourdi), poussière brune aux pieds (immobilisé), lueur bleue au sol (ralenti), gouttes vertes (empoisonné), braises (brûlé). Ce sont des marques de particules, pas une teinte du modèle. Rien avec « Animations réduites » (les disques de zone, eux, restent).
- [x] **Démonstrations** dans `/model/effets` : six nouvelles pour l'archer, jouées avec la compétence équipée.
- [x] Tests : `archer-effects.test.ts` (10), démonstrations, sons.
- [ ] Validation par l'utilisateur

## 4e-3 · Nouveaux gestes de l'archer

- [x] **Six clips** composés dans `engine/tools/models/hero_archer.py` (Blender, `npm run models -- e-hero-archer`), sur les poses de tir existantes et quelques clips de la bibliothèque : **repli** (tir, puis bond en arrière sur un saut de ninja), **camouflage** (accroupi sous la capuche, qui se tasse), **flèche entravante** (tir sec, l'arc s'abaisse comme pour clouer), **colère de foudre** (longue visée, buste rejeté en arrière à la décoche), **piège de chasseur** (le geste de la bibliothèque pour planter quelque chose en terre), **flèche de poison** (trois tirs en éventail). Le modèle passe de 2,5 à 2,8 Mo.
- [x] Les gestes de tir démarrent près de la corde tendue pour que la flèche parte presque tout de suite après l'appui ; chaque geste a sa durée à l'écran (`SKILL_TIMINGS`).
- [x] Le client joue le clip **de la compétence équipée** ; un modèle qui ne l'aurait pas joue celui de l'emplacement.
- [x] Le lecteur `/model/e-hero-archer` liste les six gestes, nommés comme leurs compétences, pour les juger un par un.
- [x] Contrôle : une planche d'images de chaque clip (sept instants) rendue avec le vrai lecteur dans Chrome sans interface, pour vérifier les poses avant de les brancher.
- [x] Tests : clip propre à chaque compétence, secours, couches (haut du corps en courant), calage de la décoche, translucidité du camouflage ; le modèle a quinze clips.
- [ ] Validation par l'utilisateur (à juger dans `/model/e-hero-archer`, puis en raid)

À retoucher si un geste déplaît : sa composition dans `hero_archer.py` (puis `npm run models -- e-hero-archer`) ou son passage joué dans `SKILL_TIMINGS`. Retirer une compétence de `SKILL_CLIPS` la remet sur le clip de son emplacement.


## 4f · Équilibrage de l'archer

Travail fait pendant que l'utilisateur dormait, avec son accord (« je te laisse prévoir le reste »). Rien de poussé.

- [x] **Les robots jouent un build.** `playStyled(room, seed, hero, style, build)` : le robot choisit ses compétences d'après le **type d'effet de la compétence équipée** (plus d'après le numéro d'emplacement) : désarmer devant un piège, se camoufler avant des gardiens qui ne l'ont pas vu, se tourner vers la cible pour la foudre, etc. Sans build, les résultats sont **identiques** à ceux d'avant (86 / 79 / 86 %).
- [x] **`planBuild(hero, niveau, objectifs)`** (dans `balance.ts`) fabrique le build d'un joueur type : plus court chemin vers chaque objectif dans l'arbre, puis le reste des points sur les bonus généraux et ceux des compétences équipées (jamais ceux d'une compétence qui dort, jamais une clé de voûte à compromis). Trois archétypes de l'archer dans `archetypes.ts` : **Chasseur** (foudre, poison, repli), **Piégeur** (camouflage, entrave, pièges), **Mobile** (roulade, salve, désamorçage), à trois niveaux de héros : 10, 25 et 50 (soit les niveaux 2, 5 et 10 du château).
- [x] **Trois châteaux « durs »** (`HARD_SCENARIOS` : bastion, couloir de la mort, citadelle), réservés à la mesure des builds : le héros de base ne bat aucun des trois.
- [x] **`npm run balance -- --builds`** : tableau des archétypes à chaque niveau (combat, rush, durs).
- [x] **Réglages décidés** : Colère de foudre **6 dégâts, recharge 40 s** (10 et 30 s avant : une seule foudre dans un couloir faisait basculer à elle seule la Forteresse dès le niveau 10) ; Flèche entravante **2 s d'immobilisation** par flèche (1 s ne compensait pas la Salve qu'elle remplace) ; **Salve inchangée** (un seul nœud de Salve suffit déjà à faire basculer la Forteresse à 8/10).
- [x] Tests : `tests/sim/archer-balance.test.ts` (builds valides, rejeu identique, châteaux durs hors de portée du héros de base et du niveau 10, progression par niveau, foncer ne gagne pas).

Résultats (10 graines par cas) :

| Build | Niveau | Points | Combat | Rush | Durs |
|---|---|---|---|---|---|
| archer sans build | 1 | 0 | 79 % | 29 % | 0 % |
| Chasseur | 10 / 25 / 50 | 40 / 99 / 147 | 100 / 92 / 100 % | 29 / 21 / 29 % | 0 / 0 / 50 % |
| Piégeur | 10 / 25 / 50 | 40 / 100 / 136 | 93 / 100 / 100 % | 29 % | 0 / 27 / 70 % |
| Mobile | 10 / 25 / 50 | 39 / 100 / 111 | 86 / 95 / 100 % | 29 % | 0 / 3 / 23 % |

Limites connues : les robots sont déterministes, un scénario bascule d'un bloc (10/10 ou 0/10), donc la mesure est grossière ; ils jouent le Chasseur moins bien que le Piégeur (le Chasseur passe de 100 % au niveau 10 à 92 % au niveau 25, parce qu'il n'exploite pas bien les nœuds de foudre et de poison). À l'équilibrage global (étape 7), il faudra juger au jeu. Les points du Mobile ne sont pas tous dépensés (111 sur 200) : les bonus utiles aux compétences de base s'épuisent, il faudra des nœuds supplémentaires ou un autre chemin.
