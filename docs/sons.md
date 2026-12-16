# Sons et musique

Les sons du raid, des menus et la musique sont des fichiers de `client/public/sounds/`. La table `client/src/audio/sound-manifest.ts` associe chaque son à son fichier et à son volume. Le jeu ne connaît que ces fichiers : on peut les remplacer un par un.

## Remplacer un son

1. Déposer le nouveau fichier dans `client/public/sounds/`.
2. Même nom (`hurt.wav`) : rien d'autre à faire. Autre nom ou autre format (`mp3`, `ogg`…) : changer la ligne du son dans `sound-manifest.ts`, en écrivant `file: 'cri.mp3'`.
3. Ajuster `volume` (de 0 à 1) dans la même table si besoin.

Préférer `wav` ou `mp3`, lus partout (l'iPhone ne lit pas toujours l'`ogg`). Un fichier absent ou illisible rend seulement ce son muet. Vérifier la licence de tout son venu d'ailleurs.

## Sons de départ

Ils sont fabriqués par le code (`engine/tools/sounds/`), donc sans licence tierce.

```bash
npm run sounds                    # crée les fichiers manquants, ne touche à aucun fichier présent
npm run sounds -- hurt victory    # régénère ces sons-là (écrase)
npm run sounds -- --all           # régénère tout (écrase aussi les remplacements)
```

Pour retoucher un son de départ : modifier sa recette dans `recipes.ts` (la musique : `music.ts`), puis le régénérer. Pour mettre une autre musique, choisir un morceau qui boucle bien : le jeu le répète sans fondu entre deux tours. Sa ligne est `MUSIC` dans `sound-manifest.ts`. Pour les écouter : ouvrir le dossier dans le Finder et appuyer sur Espace.

## Les 46 sons et la musique

| Fichier | Quand |
|---|---|
| `swing` `arrow` `bolt` | Attaque de l'épéiste, de l'archer, du mage |
| `whirlwind` `guard` `charge` | Compétences de l'épéiste |
| `roll` `volley` `disarm` | Compétences de l'archer |
| `retreat` `camouflage` `bind` `thunder` `huntertrap` `poison` | Compétences à débloquer de l'archer : repli, camouflage, flèche entravante, colère de foudre, piège de chasseur, flèche de poison |
| `fireball` `blink` `barrier` | Compétences du mage |
| `hurt` `barrier-hit` | Le héros perd de la vie ; sa barrière encaisse |
| `wood-hit` `wood-break` | Barricade touchée, détruite |
| `enemy-hit` `enemy-down` `alert` | Gardien touché, vaincu, qui repère le héros |
| `enemy-swing` `enemy-arrow` `enemy-bolt` `heal` | Coup, flèche, trait magique et soin des gardiens |
| `spikes` `fire` `blade` `explosion` | Pointes, brasier, lame, mine |
| `gate-close` `gate-open` `glue` | Herse, toile collante |
| `victory` `defeat` `timeout` `countdown` | Fin du raid ; tic des 10 dernières secondes |
| `click` | Tout bouton des menus et de l'éditeur sans son propre |
| `select` `toggle` | Choix d'un outil, d'un héros ou d'un onglet ; interrupteur des réglages |
| `raid` | Raid lancé : château choisi dans la liste, ou test de son château |
| `place` `erase` | Éditeur : pose et effacement |
| `upgrade` `publish` `error` | Amélioration du château, publication, refus |
| `hire` `descend` `warehouse` | Atelier : un mineur ou un bûcheron embauché, la mine qui descend d'une grille, l'entrepôt agrandi |
| `music-menu` | Musique en boucle des menus et de l'éditeur (45 s), coupée en raid et en replay : la citadelle la nuit, en ré mineur (nappe, tambours lents, cloche, cor) |

Le son d'un bouton est choisi dans `client/src/audio/ui-sounds.ts` d'après ce qu'il est (table `BUTTON_SOUNDS`), sans rien à ajouter dans les écrans ; il n'y a aucun son au survol. Les sons d'interface sont en métal et en pierre.

Le joueur règle deux volumes, « Musique » et « Effets sonores » ; à 80 %, les fichiers jouent au niveau de la table.

Ce qui se passe loin du héros s'entend moins fort, puis plus du tout (au-delà de 7 cases).
