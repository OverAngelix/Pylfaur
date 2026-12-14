# Direction artistique et modèles 3D

Demandée par l'utilisateur, en parallèle de la bêta fermée. Remplace la règle « design brut » au fil des lots. Modèles et animations fabriqués par des scripts Blender dans `engine/`, mode d'emploi : [modeles.md](../modeles.md).

## Lot 1 · Lecteur et essai de style (à valider)

- [x] Outils de sons déplacés dans `engine/tools/sounds/`, à côté de `engine/tools/models/`
- [x] Commande `npm run models` (Blender sans interface), fichiers GLB dans `client/public/models/`
- [x] Cinq styles : A figurine, B facettes, C carton découpé, D donjon sombre, E béton futuriste (assorti à l'image de référence donnée par l'utilisateur : personnages à l'encre, futuristes)
- [x] Par style : coin de salle, coffre (avec ouverture), mur, sol, barricade
- [x] Lecteur `/model` et `/model/<identifiant>` : vignettes, vues, animations, poids de chaque modèle
- [x] Tests ; essai dans Chrome sans écran (ordinateur et format téléphone)
- [x] Choix de l'utilisateur : E, le côté futuriste et le coffre avec son ouverture ; les petits blocs flottants sont retirés
- [x] Styles A à D écartés et supprimés à la demande de l'utilisateur
- [x] Quatre nouveaux styles atypiques à la place : A rétro-futur 1979, B carte mère, C vitrail, D kintsugi (coin de salle, coffre avec ouverture, mur, sol, barricade)
- [x] L'utilisateur garde B (carte mère) et E (béton futuriste) ; A, C et D supprimés
- [x] Nouvelle série : A station orbitale, C néon arcade, D vivant et mécanique
- [ ] Choix final de l'utilisateur, avec B et E

## Lots suivants (plan à valider)

- [ ] 2 · Château : murs, sol, coffre, barricade et pièges, branchés dans le jeu et l'éditeur
- [ ] 3 · Héros et leurs animations (attente, marche, attaque, mort)
- [ ] 4 · Gardiens et leurs animations
- [ ] 5 · Effets visuels, dans le code du jeu
