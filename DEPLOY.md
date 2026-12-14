# Déploiement sur un VPS (K3s)

GitHub Actions vérifie le dépôt, construit deux images et les pousse dans un registre privé ; Keel les voit changer et relance les pods ; Traefik sert le tout en HTTPS sur un seul domaine.

```
git push main
   └─ GitHub Actions : type-check, tests, docker build, docker push (:latest)
         └─ Keel (VPS) relance le pod
               └─ K3s : Deployment → Service → IngressRoute (Traefik, Let's Encrypt)
```

Dans ce document, `<REGISTRE>` est l'adresse du registre privé et `<DOMAINE>` le domaine du jeu.

## Prérequis sur le VPS

- K3s avec Traefik (fourni), le résolveur de certificats `letsencrypt`, et Keel.
- Le namespace `dev`.
- Le secret `registry-pull-secret` (accès au registre privé) et le middleware Traefik `https-redirect` dans ce namespace.

```bash
kubectl -n dev get secret registry-pull-secret
kubectl -n dev get middleware https-redirect
```

S'ils manquent :

```bash
kubectl -n dev create secret docker-registry registry-pull-secret \
  --docker-server=<REGISTRE> --docker-username='<identifiant>' --docker-password='<mot de passe>'

kubectl apply -f - <<'EOF'
apiVersion: traefik.io/v1alpha1
kind: Middleware
metadata:
  name: https-redirect
  namespace: dev
spec:
  redirectScheme:
    scheme: https
    permanent: true
EOF
```

## Images et dépôt

| Image | Contenu | Construite par |
| --- | --- | --- |
| `<REGISTRE>/pylfaur-client:latest` | nginx + build Vite | `client/Dockerfile` |
| `<REGISTRE>/pylfaur-server:latest` | Node 24, Fastify, SQLite | `server/Dockerfile` |

Les deux se construisent **depuis la racine du dépôt** (`docker build -f server/Dockerfile .`) : client et serveur partagent `packages/sim`.

Le workflow [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) se lance à chaque poussée sur `main` (sauf documentation) et à la main (onglet Actions, « Run workflow »). Il attend trois **secrets du dépôt GitHub** (Settings → Secrets and variables → Actions → New repository secret) :

| Secret | Valeur |
| --- | --- |
| `REGISTRY_URL` | adresse du registre, sans `https://` |
| `REGISTRY_USERNAME` | identifiant |
| `REGISTRY_PASSWORD` | mot de passe |

Le workflow ne touche jamais au VPS : il s'arrête au `docker push`.

## Mise en place (une seule fois)

1. **DNS** : faire pointer `<DOMAINE>` vers le VPS **avant** d'appliquer l'`IngressRoute`, sinon Let's Encrypt refuse le certificat.
2. **Images** : pousser sur `main` (ou lancer le workflow à la main) et attendre qu'il soit vert.
3. **Manifestes** : copier [`docs/deploy/`](docs/deploy/) sur le VPS en remplaçant `<REGISTRE>` et `<DOMAINE>`, puis :

```bash
cd ~/apps-k3s/pylfaur-server && kubectl apply -f .
cd ~/apps-k3s/pylfaur-client && kubectl apply -f .
```

## Contrôles

```bash
kubectl -n dev get pods | grep pylfaur
kubectl -n dev get pvc pylfaur-db                 # Bound
kubectl -n dev logs deploy/pylfaur-server         # « Base … schéma à jour » ou « migrations appliquées »
curl https://<DOMAINE>/api/health                     # {"ok":true,"tickRate":30}
curl -I http://<DOMAINE>/                             # 301/308 vers https
```

Puis, dans le navigateur : créer un compte, publier un château, le piller depuis un second compte.

## Base de données

Un fichier SQLite `/app/db/pylfaur.db` sur le volume `pylfaur-db`, créé au premier démarrage avec ses tables (les migrations suivantes s'appliquent seules à chaque nouvelle version).

**Le volume survit aux déploiements.** Il n'est perdu que s'il est supprimé (`kubectl delete pvc`, `kubectl delete -f .` dans le dossier qui contient `pvc.yaml`, ou suppression du namespace). Pour appliquer, toujours `kubectl apply`.

**Sauvegarde** (copie cohérente, le jeu peut tourner) — à faire régulièrement, les comptes n'existent que là :

```bash
kubectl -n dev exec deploy/pylfaur-server -- node --disable-warning=ExperimentalWarning -e \
  "new (require('node:sqlite').DatabaseSync)('/app/db/pylfaur.db').exec(\"VACUUM INTO '/app/db/sauvegarde.db'\")"
POD=$(kubectl -n dev get pod -l app=pylfaur-server -o jsonpath='{.items[0].metadata.name}')
kubectl -n dev cp "$POD":/app/db/sauvegarde.db ./pylfaur-$(date +%F).db
kubectl -n dev exec deploy/pylfaur-server -- rm /app/db/sauvegarde.db
```

**Qui joue** (ne jamais sélectionner `password_hash`) :

```bash
kubectl -n dev exec deploy/pylfaur-server -- node --disable-warning=ExperimentalWarning -e "
const db = new (require('node:sqlite').DatabaseSync)('/app/db/pylfaur.db', { readOnly: true })
console.table(db.prepare('SELECT username, level, gold, trophies, created_at FROM accounts ORDER BY created_at').all())
console.log(db.prepare('SELECT status, COUNT(*) AS raids FROM raids GROUP BY status').all())
"
```

**Mot de passe perdu** (pas d'e-mail : le joueur vous contacte). Le nouveau fait 8 caractères au moins ; ses sessions sont fermées :

```bash
kubectl -n dev exec deploy/pylfaur-server -- env PSEUDO='<pseudo>' NOUVEAU='<nouveau mot de passe>' \
  node --disable-warning=ExperimentalWarning --import tsx -e "
const { DatabaseSync } = require('node:sqlite')
import('./src/passwords.ts').then(async ({ hashPassword }) => {
  const db = new DatabaseSync('/app/db/pylfaur.db')
  const u = db.prepare('SELECT id, username FROM accounts WHERE username = ?').get(process.env.PSEUDO)
  if (!u) throw new Error('Aucun compte à ce pseudo')
  db.prepare('UPDATE accounts SET password_hash = ? WHERE id = ?').run(await hashPassword(process.env.NOUVEAU), u.id)
  db.prepare('DELETE FROM sessions WHERE account_id = ?').run(u.id)
  db.prepare('DELETE FROM login_failures WHERE username = ?').run(u.username.toLowerCase())
  console.log('Mot de passe changé pour', u.username)
})
"
```

## Faux joueurs (facultatif)

Pour que les premiers testeurs aient des châteaux à piller :

```bash
kubectl -n dev exec deploy/pylfaur-server -- env SEED_PASSWORD='<mot de passe long>' \
  node --disable-warning=ExperimentalWarning --import tsx src/seed.ts
```

- **Toujours donner `SEED_PASSWORD`** : le mot de passe par défaut est écrit dans le dépôt, qui est public.
- **Ne jamais ajouter `--reset`** en production : il efface tous les comptes et châteaux.
- Relancer la commande remplace les châteaux des faux joueurs par ceux de la version en ligne (niveau relevé si besoin, progression conservée).

## Mettre à jour, revenir en arrière

Pousser sur `main` suffit. Sans attendre Keel :

```bash
kubectl -n dev rollout restart deploy/pylfaur-server deploy/pylfaur-client
```

Les images sont toujours taguées `latest` : pour revenir à une version précédente, annuler le commit (`git revert`) et pousser. Une migration de base ne se défait pas : sauvegarder avant une version qui en ajoute une.

## Points d'attention

- **Une seule réplique** (`strategy: Recreate`) : SQLite est un fichier local. Chaque nouvelle image coupe le service quelques secondes ; un raid en cours reste enregistré et peut être terminé dans les 5 minutes.
- **`keel.sh/match-tag: "true"`** est indispensable avec le seul tag `latest`, sinon Keel ne relance jamais le pod.
- **Accès public** : n'importe qui connaissant l'adresse peut créer un compte, et il n'y a pas de limite de débit. Si Traefik en ajoute une par adresse IP, vérifier d'abord qu'il voit l'IP réelle des joueurs, sinon la limite s'appliquerait à tous ensemble.
- **Réglages de test à revoir avant d'ouvrir** (`packages/sim/src/config.ts`) : le bouclier après un pillage dure 10 minutes (`SHIELD_MINUTES`, 8 h prévues pour la bêta).
