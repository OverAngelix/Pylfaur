# Succès et récompenses

- [x] Tous les paliers figurent dans Menu → Succès, avec leur icône, leur condition, la progression et le montant d’or.
- [x] La [palette des 38 succès de Pylfaur](../38%20succès%20Pylfaur.png) présente chaque icône avec sa catégorie et son nom. Les fichiers WebP du jeu se trouvent dans `client/public/achievements/`. Deux angles dorés accompagnent les annonces et signalent les récompenses disponibles dans la liste.
- [x] Le serveur vérifie la condition au clic sur « Récupérer » et crédite une seule fois chaque récompense par compte.
- [x] Les annonces montrent le nom et l’icône durant 2,6 secondes chacune. Elles se règlent dans Affichage.
- [x] Les niveaux, les victoires et les défenses reprennent les données existantes. Les faits détaillés de combat et de visionnage sont enregistrés à partir de cette version. Les compétences déjà présentes dans l’arbre comptent et un remboursement conserve les compétences découvertes.
- [x] Essai dans Chromium sur ordinateur et en émulation mobile. Vérification des icônes, de l’annonce de « Fortin », du gain de 50 or et de la disparition des angles dorés après récupération et rechargement.
- [ ] Essai sur téléphone physique.

Le catalogue et les montants se trouvent dans `packages/sim/src/achievements.ts`. Pour essayer, publier un château, ouvrir Succès et récupérer « Le maître des lieux ». Vérifier le gain de 25 or puis recharger la page.
