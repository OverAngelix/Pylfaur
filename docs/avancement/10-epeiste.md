# Étape 5 · L'épéiste

Catalogue : Tourbillon · Séisme · Frappe fatale ; Garde · Second souffle · Soif de sang ; Charge · Fureur · Éveil des sentinelles.
Même méthode que l'archer ([09-archer.md](09-archer.md)) : le moteur d'arbre, les statuts et les zones existaient déjà.

> Travail fait pendant que l'utilisateur dormait, avec son accord (« je te laisse prévoir le reste pour Épée et magie, les animations, et tu me feras un gros rapport »). Aucune validation intermédiaire : tout est à relire. Rien n'est poussé.

## Les six compétences

| Compétence | Emplacement | Ce qu'elle fait | Recharge |
|---|---|---|---|
| **Séisme** | 1 | Onde de choc de 3 cases autour du héros : 2 dégâts, gardiens étourdis 1,5 s ; casse aussi les barricades proches | 9 s |
| **Frappe fatale** | 1 | Le héros reste planté 0,4 s, puis un coup immense sur le gardien en face : 12 dégâts (seul le chef y survit). Rien devant : elle ne part pas | 10 s |
| **Second souffle** | 2 | Rend 30 % de la vie maximale (sans la dépasser) | 20 s |
| **Soif de sang** | 2 | Pendant 8 s, chaque coup donné rend 2 PV | 16 s |
| **Fureur** | 3 | Pendant 6 s : attaque 60 % plus rapide et +1 dégât par coup | 14 s |
| **Éveil des sentinelles** | 3 | Éveille une petite sentinelle de béton qui marche vers le gardien le plus proche et le frappe, 10 s | 20 s |

## Ce qui a été ajouté dans la simulation

- **`hero-skills.ts`** (nouveau) : la charge de la Frappe fatale, les soins (avec `healPercent` de l'arbre), les effets de durée, les alliés. Ces effets vivent dans un bloc `hero.buffs` (nul au départ, **absent de l'empreinte tant qu'il l'est** : les anciens replays gardent la leur) et dans `state.allies`.
- **Alliés** (`state.allies`) : une sentinelle va vers le gardien le plus proche en vue (à 7 cases), le frappe toutes les 0,8 s, suit le héros s'il n'y a personne, disparaît à la fin de sa durée. Il n'a pas de points de vie : les gardiens l'ignorent.
- **Garde** : riposte (une part des coups de mêlée est renvoyée pendant l'invulnérabilité), « Mur de fer » (cloué mais invulnérable 3 s), onde de fin de garde.
- **Charge** : traverse désormais les gardiens (même les solides) et leur inflige des dégâts ; un héros resté dans un gardien peut en sortir.
- **Tourbillon** : achève les gardiens sous 30 % de vie, frappe deux fois sur trois, vole de la vie.
- **Arbre** : soins plus forts (`heal`), survie à un coup mortel une fois par raid (« Acharnement »).
- **Empreinte** : `hash.ts` ajoute `buffs` et alliés seulement quand ils sont actifs.

## Les nœuds de l'arbre

114 nœuds sur 117 sont actifs ; chaque nœud actif est atteignable depuis le centre par des nœuds actifs (testé). **Trois restent scellés** :

- `whirlwind.k1` (Danse des lames) : un Tourbillon qui dure 3 s en continu ;
- `guard.k2` (Miroir) : la Garde renvoie les projectiles des gardiens ;
- `fury.k2` (Rage sans fin) : la Fureur se prolonge à chaque coup et s'arrête après 1 s sans frapper.

Nœuds dont le sens a été **adapté** pour correspondre au jeu :
- `deathblow.nB` : « ignore le bouclier » n'avait pas de sens (aucun gardien n'a d'armure) → le coup **transperce et touche aussi le gardien juste derrière** ;
- `divine.p2` : « +25 % de vie de la sentinelle » (il n'a pas de vie) → **la sentinelle frappe 25 % plus fort** ;
- `bloodlust.s1`, `charge.k1`, `secondwind.s1`, `divine.k2` : texte ajusté aux valeurs retenues.

## Côté client

- Six icônes à facettes (`quake`, `deathblow`, `heal`, `drop`, `fury`, `halo`), six textes, six événements, six sons du synthétiseur.
- `scene/effects.ts` : un effet par compétence ; `scene/sword-effects.ts` dessine les alliés depuis `state.allies` : la Sentinelle, un petit automate de béton doré (`scene/ally-view.ts`, modèle `e-ally-sentinel`, voir [docs/modeles.md](../modeles.md)), à la place du cône de lumière flottant.
- Six démonstrations dans `/model/effets`.
- **Gestes** : six clips pris dans la bibliothèque de Quaternius (`Jump_Land`, `Sword_Heavy_Combo`, `Consume`, `Idle_Rail_Call`, `Sword_Regular_Combo`, `Yes`), nommés comme les compétences ; le modèle passe de 9 à 15 clips. **Je ne les ai pas vus jouer** : les passages joués dans le jeu (`SKILL_TIMINGS`) sont calés d'après la durée des clips, pas d'après leur image. À juger dans `/model/e-hero-sword`.

## Tests

`tests/sim/sword-skills.test.ts` (44 tests : catalogue, arbre atteignable, chaque compétence et ses principaux bonus, survie, rejeux identiques) et `tests/client/sword-effects.test.ts`.

## Équilibrage

Les robots d'équilibrage jouent maintenant les 12 nouvelles compétences d'après leur effet équipé (`bots.ts`) ; trois builds types par classe (`archetypes.ts`), à trois niveaux de héros (10, 25, 50) ; `npm run balance -- --builds`. Résultats (10 graines) :

| Build | Niveau | Points | Combat | Rush | Durs |
|---|---|---|---|---|---|
| épéiste sans build | 1 | 0 | 86 % | 21 % | 0 % |
| Bretteur (frappe fatale, soif de sang, fureur) | 10 / 25 / 50 | 39 / 100 / 145 | 93 / 100 / 100 % | 21 % | 0 / 67 / 100 % |
| Rempart (séisme, second souffle, éveil des sentinelles) | 10 / 25 / 50 | 39 / 100 / 136 | 100 / 100 / 100 % | 21 % | 0 / 67 / 100 % |
| Classique (tourbillon, garde, charge améliorés) | 10 / 25 / 50 | 40 / 99 / 99 | 94 / 100 / 100 % | 21 % | 0 / 67 / 67 % |

**À retenir** : l'épéiste franchit le palier des châteaux durs vers le niveau 25 de héros, l'archer vers le 50. Le build « Classique » (aucune nouvelle compétence) fait le même score que les deux autres : l'écart vient du kit de base et des bonus généraux, face à des gardiens immobiles que les robots n'esquivent pas, pas des nouvelles compétences. Rien n'a été retouché ; c'est à régler à la main à l'étape 7. Bornes verrouillées dans `tests/sim/class-balance.test.ts`.

## À valider par l'utilisateur

- [ ] Les six compétences à la main (règles, valeurs, sensations)
- [ ] Les six gestes et leurs durées
- [ ] Le choix de laisser trois nœuds scellés
