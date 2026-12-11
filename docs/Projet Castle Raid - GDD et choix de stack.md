# Projet Castle Raid - GDD et choix de stack

Dec 5, 2026 · @Steven Copin

## Résumé et décisions clés

Le projet vise un jeu gratuit en 3D, jouable dans le navigateur sur ordinateur et sur mobile, inspiré de l'idée d'un jeu de donjon construit par les joueurs et pillé par les autres. La stack retenue est entièrement en TypeScript : client 3D Three.js et serveur Node.js.

- **Pourquoi le web.** Le même code tourne sur ordinateur, sur mobile et en PWA, et un paquet de simulation unique, partagé par le client et le serveur, permet de valider les raids.
- **Pourquoi Three.js.** Le jeu est en 3D et les assets Synty se convertissent en GLB. PokéBonk, un jeu 3D de navigateur très joué, suit cette approche d'après les fichiers qu'il charge.
- **Interface.** HTML/CSS superposé au canvas 3D ; Vue 3 est recommandé pour les menus et l'éditeur de château, sans être obligatoire.
- **Points à vérifier.** La licence Synty pour des fichiers visibles dans le navigateur, et la performance sur téléphone.
- **Prochaine étape.** Un prototype de deux jours (une salle Synty en GLB, un piège, un replay vérifié par le serveur) testé sur téléphone.

## Analyse du jeu de référence

The Mighty Quest for Epic Loot (MQ) tenait sur une idée forte : chaque joueur est à la fois concepteur de donjon et pilleur du donjon des autres. Il a échoué à cause de sa monétisation et de ses équilibrages, pas à cause du concept. Cette analyse sert uniquement à comprendre ce qui marchait, sans rien copier de son contenu.

**Faits clés**

- Free-to-play de [Ubisoft Montréal](https://en.wikipedia.org/wiki/The_Mighty_Quest_for_Epic_Loot) : bêta fermée le 10 juin 2013, sortie le 5 février 2015, fermeture des serveurs le 25 octobre 2016.
- Ubisoft a justifié l'arrêt par un [succès inférieur aux attentes](https://gameinformer.com/b/news/archive/2016/08/28/two-free-to-play-ubisoft-games-are-shutting-down.aspx). Une version mobile sans construction de château est sortie ensuite.

**Deux jeux en un**

- Construction : le joueur [place des salles et les remplit de pièges, de monstres et d'obstacles](https://en.wikipedia.org/wiki/The_Mighty_Quest_for_Epic_Loot).
- Assaut : une [action-RPG façon Diablo avec quatre capacités interchangeables et une limite de temps](https://www.gamesradar.com/uk/mighty-quest-epic-loot-two-games-one) ; réussir donne de l'or, de l'XP et de l'équipement.
- Économie : on construit et on améliore des bâtiments qui [produisent des ressources et débloquent de nouveaux pièges et monstres](https://mobygames.com/game/63777).
- Validation : le joueur doit [terminer son propre château pour le valider](https://tvtropes.org/pmwiki/pmwiki.php/VideoGame/TheMightyQuestForEpicLoot) ; cela empêche les donjons impossibles.

**Ce qui fonctionnait**

- La boucle croisée : les récompenses de l'attaque financent la défense, et la défense crée le contenu des autres joueurs.
- Le plaisir du design : [exploiter les forces relatives des monstres et pièges de niveau équivalent](https://www.pcgamer.com/the-mighty-quest-for-epic-loot-hands-on-diablo-meets-dungeon-keeper-in-ubisofts-f2p-brawler) et exprimer sa personnalité dans le plan du château.
- L'humour et la direction artistique, salués par la presse.

**Ce qui a posé problème**

- La monétisation : le jeu a pris [une odeur de pay-to-win](https://www.mmobomb.com/news/mighty-quest-for-epic-loot-rolls-back-controversial-monetization/) avant un retour en arrière, et la progression [dépendait fortement de la boutique](https://mmohuts.com/review/the-mighty-quest-for-epic-loot).
- La construction, jugée [plus restrictive que Dungeon Keeper](https://www.cubed3.com/games/reviews/pc/the-mighty-quest-for-epic-loot), avec une classe de héros nettement meilleure qu'une autre.
- Des [problèmes d'exécution dans les niveaux avancés](https://www.gamespot.com/articles/the-mighty-quest-for-epic-loot-open-beta-review/1100-6418382).

**Leçons pour ce projet**

1. Le cœur (concevoir un piège ou un plan que d'autres subissent) est gratuit à reprendre et reste très attractif.
2. Un projet gratuit et communautaire évite le piège principal de MQ : l'argent comme moteur de progression.
3. Il faut un équilibrage simple et des rôles de héros comparables dès le départ.

## Game Design Document (GDD)

Castle Raid (titre de travail, à remplacer) est un jeu gratuit où chaque joueur conçoit un château piégé, puis pille ceux des autres lors de raids courts en temps réel. Tous les noms, héros, monstres et univers ci-dessous sont originaux et proposés à titre de base de travail.

### Vision et piliers

1. **Tu conçois, ils subissent.** Le plaisir principal est de voir un inconnu tomber dans le piège que vous avez imaginé.
2. **Raids courts.** Un raid dure 2 à 3 minutes, jouable sur une pause.
3. **Équité sans argent.** La progression vient du jeu, jamais d'un achat. Le projet reste gratuit et communautaire.
4. **Lisibilité.** Chaque piège et chaque monstre se comprend à l'œil ; le défenseur peut donc raisonner sur son plan.

### Boucle de jeu

Le joueur raide pour gagner de l'or et des matériaux, investit dans son château, puis son château attire des raids qui lui font gagner ou perdre des points de classement. Le plan est ainsi le contenu : les joueurs fournissent le niveau de jeu des autres joueurs.

&#91;embedded content: boucle de jeu · 5 étapes, 1 effet des raids subis\]

Chaque étape alimente la suivante : le butin finance l'amélioration, et le plan publié devient le niveau que d'autres joueurs attaquent.

### Construction du château

- Un château est une grille de salles reliées, avec une entrée et une salle au trésor. Chaque salle est un modèle prédéfini (murs fixes) ; pièges, gardiens et barricades se posent sur n'importe quel sol, limités par le budget, et tout mur ajouté coûte des points, pour éviter les labyrinthes.
- Un budget de défense (points) limite ce qu'on place ; il augmente avec le niveau du château.
- Chaque salle reçoit des pièges, des gardiens et des obstacles débloqués par la progression.
- Règle de validité : un chemin doit exister de l'entrée au trésor, et le propriétaire doit réussir son propre château avant de le publier. Cela évite les donjons impossibles.

### Raid (attaque)

- Vue 3D de dessus ou isométrique, à caméra rapprochée qui suit le héros (le château et le trésor se découvrent en avançant), déplacement et attaque en temps réel, trois compétences par héros ; commandes clavier et souris sur ordinateur, tactiles sur mobile.
- Trois classes à valeur équivalente en triangle : **épéiste (mêlée) > mage > archer (distance) > épéiste**, pour qu'aucune classe ne domine (chacune a une contre). Le soutien magique initialement prévu est remplacé par le mage : un soutien n'a pas d'intérêt dans un raid solo. Le héros se choisit depuis le menu, pour tous les raids suivants.
- Objectif : atteindre le trésor avant la fin du chrono. Les points de vie ne se régénèrent pas, sauf via des fontaines placées par le défenseur.
- Le butin volé est plafonné à un pourcentage du trésor, et un bouclier court protège le château après une attaque réussie.

### Progression, économie et social

- Deux ressources : l'or (butin) et les matériaux (mines et ateliers du château) servent à améliorer bâtiments, héros et défenses.
- L'équipement a des raretés, mais l'écart de puissance est borné pour que le plan du défenseur reste déterminant.
- Appariement par niveau de château et classement ; nombre de raids par jour limité sur un même château.
- Social : classement, replays de raids, château du jour, partage d'un château par lien.
- Soutien du projet : dons et cosmétiques uniquement. Aucun avantage de puissance à l'achat.

### Contenu cible du MVP (proposition)

| Élément | Quantité | Rôle |
| --- | --- | --- |
| Héros | 3 | Épéiste, archer, mage : trois styles de raid en triangle |
| Pièges | 6 | Dégâts de zone, ralentissement, blocage, mur mobile |
| Gardiens | 5 | Mêlée, distance, soigneur, bloqueur, mini-boss |
| Salles | 8 modèles | Tailles et formes variées |
| Niveaux de château | 10 | Budget, nombre de salles (4 à 12, disposition libre), plafond du trésor et déblocages croissants |
| Ressources | 2 | Or et matériaux |

### Direction artistique, plateformes et interface

- **Style.** 3D low-poly stylisée, caméra fixe de dessus ou isométrique, avec la lisibilité avant tout (pilier 4).
- **Assets.** Packs Synty convertis en GLB, chargés à la demande par salle ou par ensemble de modèles. Le contrat Synty est à vérifier avant publication, car les fichiers sont visibles dans le navigateur.
- **Plateformes.** Navigateur sur ordinateur et sur mobile avec le même code, puis PWA ; emballage pour les stores en option plus tard.
- **Contrôles.** Clavier et souris sur ordinateur ; sur mobile, joystick virtuel et boutons de compétences. L'éditeur de château doit se manier au doigt : glisser-déposer et zoom par pincement.
- **Interface.** Menus, éditeur de château, classement et inventaire en HTML/CSS superposé au canvas 3D, avec Vue 3 recommandé pour ces écrans.
- **Performance mobile.** Un budget de polygones et de textures par salle, à fixer en testant sur un téléphone dès le prototype.

## Exigences techniques déduites du GDD

Ce jeu est asynchrone : le défenseur est hors ligne pendant le raid. Il n'a donc pas besoin d'un serveur temps réel multijoueur, ce qui simplifie fortement le choix de stack. Le vrai enjeu est la confiance dans le résultat d'un raid.

- **Raid contre un instantané.** Le client joue le raid contre une copie du plan du château ; le trafic est surtout de type requête/réponse (HTTP), avec WebSocket facultatif pour les notifications.
- **Simulation déterministe.** Un raid doit être rejouable à partir d'une graine aléatoire et des entrées du joueur. Le serveur rejoue la simulation pour valider le score et le butin : c'est la base de l'anti-triche.
- **Code de simulation partagé.** Plus le client et le serveur exécutent le même code, moins il y a de risque d'écart entre les deux.
- **Persistance.** Comptes, châteaux (données versionnées), ressources, classement, replays (entrées compressées). Une base relationnelle suffit.
- **Appariement.** Choisir un château adverse par niveau et classement, avec boucliers et quotas : de simples requêtes de base de données.
- **Charge.** Projet gratuit et communautaire : un seul petit serveur au départ, avec un coût d'hébergement minimal.
- **Plateforme.** Navigateur sur ordinateur et sur mobile avec le même code (aucune installation, partage par lien), puis PWA.
- **Mode de travail.** Développeur seul, assisté par IA : un projet fait de fichiers texte et de code est plus simple à faire modifier par un agent qu'un projet centré sur un éditeur graphique.

## Stack retenue

La stack retenue est entièrement en TypeScript : client 3D Three.js, serveur Node.js et un paquet de simulation partagé. Elle tourne sur ordinateur et sur mobile avec le même code. Les choix de bibliothèques ci-dessous sont des propositions.

| Couche | Choix | Rôle |
| --- | --- | --- |
| Rendu 3D | Three.js | Affichage des châteaux et des raids dans le navigateur |
| Interface | HTML/CSS, Vue 3 | Menus, éditeur de château, classement |
| Empaquetage | Vite | Découpage du code par écran, chargement à la demande |
| Serveur | Node.js (Fastify) | API, appariement, validation des raids |
| Base de données | PostgreSQL | Comptes, châteaux, replays |
| Simulation | Paquet TypeScript partagé | Mêmes règles dans le navigateur et sur le serveur |

**Pourquoi le web convient mieux ici.** Un agent IA modifie du code texte sans pont vers un éditeur, et le même paquet de simulation sert au client et au serveur. Le serveur peut donc rejouer chaque raid avec exactement les mêmes règles. Le client se partage par simple lien.

**Three.js : ce que cela implique.** [Three.js est une bibliothèque de rendu 3D](https://cortance.com/answers/phaser-js/what-is-the-difference-between-phaser-js-and-three-js) qui n'embarque ni physique ni gestion de scènes de jeu ; elle pèse [environ 168 ko compressés](https://blog.logrocket.com/three-js-vs-babylon-js/). Il faut donc coder soi-même la boucle de jeu, les entrées, l'audio et l'interface. La simulation étant séparée du rendu, le serveur ne change pas.

**Exemple : PokéBonk.** D'après les outils de développement du navigateur, ce jeu 3D charge des fichiers `.glb` et un fichier `three-…` partagé par plusieurs morceaux de code découpés par zone et par fonction. C'est la même approche que celle retenue ici. [Il se joue dans le navigateur sans téléchargement](https://www.dexerto.com/pokemon/pokemon-fan-game-turns-kanto-into-megabonk-in-your-browser-3419791/), et [ses serveurs ont cédé dès le lendemain du lancement](https://webiano.digital/pokebonks-creator-says-an-ai-model-helped-build-the-3d-pokemon-models/) : servez le jeu en fichiers statiques via un CDN et gardez l'API légère.

**Assets Synty.** [Synty autorise l'usage commercial et la modification avec n'importe quel logiciel 3D](https://syntystore.com/community/faq). Il faut convertir les modèles en GLB, par Blender par exemple, et reconstruire les matériaux. Comme les fichiers GLB sont téléchargeables depuis le navigateur, vérifiez le contrat sur la redistribution ou demandez au support Synty avant de publier.

**Interface : un framework est utile, pas obligatoire.** Three.js ne fournit aucune interface. Pour les menus, l'éditeur de château, le classement et l'inventaire, utilisez du HTML/CSS superposé au canvas. Vue 3 convient bien dès que les écrans se multiplient, et [d'autres jeux Three.js utilisent React pour cela](https://itch.io/post/7310305). Le rendu 3D et la simulation ne doivent pas dépendre du framework d'interface, et l'état de la simulation ne doit pas passer par son système de réactivité, pour éviter des ralentissements.

## Recommandation et architecture

Je recommande une stack web en TypeScript de bout en bout : client 3D Three.js empaqueté avec Vite, interface en Vue 3, serveur Node.js (Fastify, par exemple), base PostgreSQL, et un paquet de simulation partagé entre client et serveur. Ces choix de bibliothèques sont des propositions ; le principe décisif est le code de simulation unique.

&#91;embedded content: architecture cible · client, serveur, base de données\]

Le client envoie la graine et les actions d'un raid ; le serveur les rejoue avec le même code de simulation avant d'enregistrer le butin.

**Test pour valider en deux jours.** Construisez la plus petite version du raid (une salle Synty convertie en GLB, un piège, un héros) avec Three.js, et un replay rejoué par le serveur. Ouvrez-la sur votre téléphone. Si le résultat est identique des deux côtés, que la fluidité sur mobile est acceptable et que le jeu vous plaît, la stack est validée.

### Risques et parades

| Risque | Parade |
| --- | --- |
| Simulation qui diverge entre client et serveur | Pas de temps fixe, générateur aléatoire à graine, calculs en entiers ou virgule fixe, tests de replays croisés |
| Triche sur les scores et le butin | Le serveur rejoue chaque raid, plafonne le butin et limite les raids par jour |
| Projet trop vaste | MVP limité au contenu cible du GDD, un seul mode de raid |
| Performance sur mobile | Budget de polygones et de textures par salle, chargement à la demande, test sur téléphone dès le prototype |
| Licences d'assets (Synty et autres) | Lire le contrat Synty, car les fichiers sont visibles dans le navigateur ; vérifier chaque pack libre ; contrôler l'usage commercial si des dons arrivent |
| Ressemblance avec le jeu d'origine | Nom, univers, héros et visuels originaux ; aucune extraction de fichiers |
| Contrôles tactiles et éditeur au doigt | Prévus dès le départ : joystick virtuel, glisser-déposer et zoom par pincement testés sur téléphone |

## Feuille de route et points juridiques

Le plan avance par étapes, chacune avec un critère de passage. Aucune date n'est fixée : elles dépendent de votre temps disponible.

1. **Prototype du raid.** Une salle Synty convertie en GLB, un héros et un piège dans Three.js, un replay rejoué par le serveur, le tout testé sur téléphone. Passage : résultat identique des deux côtés et fluidité acceptable sur mobile.
2. **Éditeur de château.** Grille, budget de défense, validation par le propriétaire, utilisable au doigt. Passage : un château publié est jouable par un autre compte.
3. **Comptes et boucle asynchrone.** Persistance, appariement, boucliers, butin plafonné. Passage : deux testeurs s'attaquent mutuellement sans intervention manuelle.
4. **Contenu du MVP.** Trois héros, six pièges, cinq gardiens, huit modèles de salles, équilibrage. Passage : aucune classe ne domine dans les tests.
5. **Bêta fermée communautaire.** Classement, replays, retours des premiers joueurs. Passage : une partie complète sans bug bloquant, sur ordinateur et sur mobile.
6. **Ouverture publique.** Publication en application web (PWA), emballage pour les stores en option, dons et cosmétiques si souhaité.

**Points juridiques à garder en tête** (information générale, pas un avis juridique) :

- Reprendre l'idée et la boucle de jeu est autorisé ; copier le nom, les personnages, les illustrations, le code ou les fichiers du jeu d'origine ne l'est pas.
- La gratuité ne protège pas d'une plainte pour contrefaçon ou atteinte à une marque.
- Ne vous présentez pas comme successeur officiel du jeu d'origine et n'utilisez pas sa marque dans votre nom ou vos mots-clés.
- Vérifiez la licence de chaque pack d'assets, surtout si vous ajoutez des dons ou des achats cosmétiques.
- Si le projet grandit, une courte consultation avec un avocat en propriété intellectuelle reste utile.

## Sources

Résultats de recherche consultés le 5 décembre 2026.

- [The Mighty Quest for Epic Loot, Wikipédia](https://en.wikipedia.org/wiki/The_Mighty_Quest_for_Epic_Loot) et [Game Informer, fermeture des serveurs](https://gameinformer.com/b/news/archive/2016/08/28/two-free-to-play-ubisoft-games-are-shutting-down.aspx)
- [GamesRadar, deux jeux en un](https://www.gamesradar.com/uk/mighty-quest-epic-loot-two-games-one), [PC Gamer, prise en main](https://www.pcgamer.com/the-mighty-quest-for-epic-loot-hands-on-diablo-meets-dungeon-keeper-in-ubisofts-f2p-brawler), [MobyGames](https://mobygames.com/game/63777), [TV Tropes](https://tvtropes.org/pmwiki/pmwiki.php/VideoGame/TheMightyQuestForEpicLoot)
- [MMOBomb, monétisation](https://www.mmobomb.com/news/mighty-quest-for-epic-loot-rolls-back-controversial-monetization/), [MMOHuts](https://mmohuts.com/review/the-mighty-quest-for-epic-loot), [Cubed3](https://www.cubed3.com/games/reviews/pc/the-mighty-quest-for-epic-loot), [GameSpot](https://www.gamespot.com/articles/the-mighty-quest-for-epic-loot-open-beta-review/1100-6418382)
- [Synty, questions fréquentes](https://syntystore.com/community/faq)
- [Dexerto, PokéBonk](https://www.dexerto.com/pokemon/pokemon-fan-game-turns-kanto-into-megabonk-in-your-browser-3419791/) et [Webiano, PokéBonk](https://webiano.digital/pokebonks-creator-says-an-ai-model-helped-build-the-3d-pokemon-models/)
- [Three.js, bibliothèque de rendu 3D](https://cortance.com/answers/phaser-js/what-is-the-difference-between-phaser-js-and-three-js), [poids de Three.js](https://blog.logrocket.com/three-js-vs-babylon-js/), [jeu 3D en TypeScript avec Three.js et React](https://itch.io/post/7310305)
