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
| 4a | Moteur d'arbre : nœuds en données, modificateurs, scellement automatique, 4 points par niveau, écran adapté | Fait, à valider |
| 4b | Statuts de gardien (immobilisé, ralenti, étourdi, empoisonné) et zones au sol | À faire |
| 4c | Les 6 compétences de l'archer et leurs nœuds numériques | À faire |
| 4d | Notables et clés de voûte de l'archer (comportements propres) | À faire |
| 4e | Client et rendu : icônes, textes, barre de compétences par compétence équipée, effets, sons, statuts visibles, animations | À faire |
| 4f | Équilibrage de l'archer (`npm run balance`) | À faire |

Validation prévue après 4a, 4c et 4e.

## 4a · Moteur d'arbre

- [x] `packages/sim/src/trees/{sword,archer,mage}.ts` : l'arbre de chaque héros en **données** (117 nœuds achetables, parent, type, étiquette, compétence, bras, texte, modificateurs, liens de réseau), tirées de la maquette puis tenues à la main : **ce sont elles, pas la maquette, la source de vérité**
- [x] `talents.ts` réécrit : `TalentNode` (`kind` petit bonus / notable / clé de voûte / compétence, `skill`, `unlock`, `mods`), `TalentMod` (bonus de héros : vie, vitesse, dégâts, recharge, dégâts reçus, portée ; bonus de compétence : recharge, dégâts, rayon, portée, distance, durée, invulnérabilité, charge, absorption), `isSealed` automatique, `applyBuild` qui n'applique les bonus d'une compétence que si elle est équipée (les autres **dorment**)
- [x] `POINTS_PER_LEVEL` 2 → 4, `KEY_COST` 4 ; dégâts reçus (`damageTakenPercent`) dans `hurtHero` ; bonus de dégâts négatif géré dans `damageGuardian`
- [x] Client : disposition en rayons calculée depuis les parents (`talent-layout.ts`), formes selon le type (octogone, hexagone, étoile), compétences plus grosses avec leur nom, zoom de départ sur le centre et « Tout voir », bonus qui dort signalé, textes tirés des nœuds (`talent-text.ts`)
- [x] Tests : arbre (117 nœuds, 321 points, deux clés de voûte par compétence, scellement, validation, achat, `applyBuild`), disposition (écart minimal entre nœuds, secteurs), écran, textes, serveur adapté ; 2 729 tests verts, type-check propre
- [ ] Essai en vrai par l'utilisateur (PC et téléphone)

État jouable au sortir de 4a : les bonus généraux (vie, vitesse, dégâts, recharges, dégâts reçus, portée de l'archer, quatre clés de voûte à compromis) et la recharge, la puissance et quelques notables des 9 compétences de base. Les compétences à débloquer, les soins et les statuts restent scellés.

Reste côté interface, pour 4e : les filtres « Allumer une compétence » de la maquette ne sont pas encore dans l'écran.
