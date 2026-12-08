# 03 · Comptes et boucle asynchrone

Statut : En cours (plan validé, 3a en cours)

Critère de passage (GDD) : deux testeurs s'attaquent mutuellement sans intervention manuelle.

## Décisions actées

- **Compte obligatoire** pour jouer (plus de compte invité) : pseudo + mot de passe, **sans e-mail** (donc pas de récupération de mot de passe, limite assumée en bêta).
- **Jeton de session valable 3 mois** (90 jours), `Authorization: Bearer`, stocké haché côté serveur. Il remplace l'en-tête `x-player-id`.
- **5 tentatives de connexion échouées au maximum** par pseudo, puis blocage de 15 minutes.
- Les châteaux publiés avec l'ancien identifiant anonyme (données de développement) sont supprimés par la migration des comptes.
- **Règles d'économie dans `packages/sim`** (fonctions pures, entiers), jamais dans le serveur ou le client.
- **Or seulement** à cette étape ; les matériaux viennent à l'étape 4.
- Valeurs de départ (réglables, une constante chacune) :
  - Trésor de départ 1000 or ; butin 20 % du trésor, plafonné ; revenu passif +100 or/h jusqu'à 1000 ; un raid raté ne vole rien.
  - Bouclier après un pillage réussi : 10 min pendant les tests, 8 h à la bêta.
  - Quotas : 3 raids par jour par attaquant sur un même château, 15 par jour au total.
  - Trophées : attaquant +25 s'il gagne, −10 s'il perd ; défenseur −15 si pillé, +10 s'il repousse ; jamais sous 0.
  - Republier garde l'or, les trophées et le bouclier ; une republication toutes les 10 min au plus.
- **La graine d'un raid est tirée par le serveur** (3c) pour empêcher d'essayer des graines hors ligne. Le joueur choisit toujours sa cible : l'appariement (3d) propose une courte liste de 3 adversaires de trophées proches, il en choisit un.

## Hors périmètre

Matériaux, héros, pièges et gardiens supplémentaires, classement public, château du jour, lien de partage, visionnage des replays (étapes 4 et 5).

## Sous-étapes

### 3a · Comptes

- [ ] Migration : tables `accounts`, `sessions`, `login_failures` ; suppression des châteaux à propriétaire anonyme
- [ ] Mot de passe haché avec `scrypt` (`node:crypto`), comparaison à temps constant, y compris pour un pseudo inconnu
- [ ] `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`, `POST /api/auth/logout`
- [ ] Jeton valable 90 jours, 5 échecs maximum puis blocage de 15 min (horloge injectée dans les tests)
- [ ] Routes des châteaux protégées par le jeton (propriétaire = compte)
- [ ] Client : écran de connexion / création de compte obligatoire, session conservée, déconnexion, retour à l'écran de connexion si le jeton est refusé
- [ ] Tests serveur et client, test croisé mis à jour
- [ ] Validation de l'utilisateur

### 3b · Règles d'économie dans `packages/sim` + schéma

- [ ] `economy.ts` : butin, trophées, bouclier, quotas (fonctions pures en entiers), constantes dans `config.ts`
- [ ] Migrations : or et trophées par compte, `shield_until` par château, table des raids
- [ ] Tests unitaires et de propriétés (butin plafonné, pas d'or négatif, conservation)
- [ ] Validation de l'utilisateur

### 3c · Raids pilotés par le serveur

- [ ] `POST /api/raids/start` : graine tirée par le serveur, bouclier et quotas vérifiés, quota consommé, jeton de raid à usage unique avec expiration
- [ ] `POST /api/raids/:id/finish` : replay rejoué avec la graine émise, puis butin, trophées, bouclier et enregistrement du replay dans une seule transaction
- [ ] Tests : double envoi, raid expiré, graine falsifiée, bouclier, quota, atomicité, raids simultanés
- [ ] Validation de l'utilisateur

### 3d · Appariement et client

- [ ] `POST /api/raids/match` : 3 adversaires proposés (pas moi, sans bouclier, quota restant, trophées proches)
- [ ] Menu « Piller » : choix parmi les 3 ; or, trophées et bouclier affichés ; butin au verdict
- [ ] Messages clairs : château protégé, quota atteint, aucun adversaire
- [ ] Tests client et test croisé avec comptes
- [ ] Validation de l'utilisateur

### 3e · Journal et clôture

- [ ] `GET /api/raids/received` et `GET /api/raids/sent`, écran « Journal »
- [ ] Scénario à deux comptes qui s'attaquent mutuellement (test de bout en bout, puis vrai navigateur)
- [ ] Docs, `CLAUDE.md`, procédure de test à deux appareils
- [ ] Validation de l'utilisateur
