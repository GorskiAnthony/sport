# Déploiement en production avec Dokploy

Ce guide déploie les 4 services (Postgres, backend, frontend, mobile) sur une instance [Dokploy](https://dokploy.com/)
en utilisant les images Docker déjà construites et versionnées par la CI/CD (`ghcr.io/gorskianthony/sport-backend`,
`sport-frontend` et `sport-mobile`), via `docker-compose.prod.yml`.

## Vue d'ensemble

```
Internet ─▶ Dokploy (Traefik, SSL auto) ─▶ frontend (nginx, port 80) ─┬─▶ /api/*        → backend:3000 (réseau interne)
                                                                       └─▶ pages HTML   → serveur Node Angular SSR
                                                                              (127.0.0.1:4000, même conteneur)
                                                                              backend ─▶ postgres (5432)
```

- Le conteneur **frontend** fait tourner nginx **et** un serveur Node (Angular SSR) côte à côte (voir
  `docker-entrypoint-ssr.sh`) : nginx sert les assets statiques et les pages prérendues au build, proxie `/api/*`
  vers le backend comme avant, et proxie tout le reste vers le serveur Node qui rend les pages à la demande
  (classement/organisateur/tournoi public — voir `frontend/src/app/app.routes.server.ts`). Limite connue : si le
  process Node plante, nginx reste up mais ces pages répondent en 502 (pas de superviseur de process).

- **frontend**, **backend** et **mobile** : images publiées automatiquement par `.github/workflows/release-*.yml`
  à chaque release (voir README.md pour la stratégie de branches `dev`/`main`). Le conteneur **mobile** sert le
  build web (SPA, pas de SSR) de l'app Ionic sur son propre domaine (`MOBILE_URL`) : c'est lui qui répond à
  `/join/:token`, le lien du QR code d'invitation arbitre (voir `mobile/nginx.conf`, même logique de reverse
  proxy `/api/*` que le frontend).
- **postgres** : conteneur géré directement dans le compose (pas besoin du service "Database" natif de Dokploy).
- Rien n'est buildé sur le serveur de prod — Dokploy ne fait que `docker pull` + `docker compose up`.
- Le frontend appelle l'API en chemin relatif (`/api/...`) — nginx la relaie en interne vers le conteneur
  `backend` (`proxy_pass` dans `frontend/nginx.conf`). Le navigateur ne parle donc jamais directement au
  domaine du backend : pas de CORS à configurer côté navigateur, et le même build d'image fonctionne derrière
  n'importe quel domaine sans reconstruction. Le domaine du backend reste utile pour un accès API direct
  (Postman, future app mobile) mais n'est pas requis pour que le site fonctionne.

## Pré-requis

1. Une instance Dokploy déjà installée et accessible (voir [docs Dokploy](https://docs.dokploy.com/)).
2. Un nom de domaine (ou sous-domaine) pointant vers le serveur Dokploy, par ex. :
   - `sport.example.com` → frontend
   - `api.sport.example.com` → backend
3. Avoir mergé au moins une fois `dev` → `main` pour obtenir une image `:latest` stable (sinon utilise le tag
   `:dev` en attendant, cf. README.md).

## 1. Rendre les images GHCR accessibles

Par défaut, les packages GHCR créés par une Action GitHub sont **privés**. Deux options :

**Option A — rendre les packages publics (le plus simple)**
Sur GitHub : `github.com/GorskiAnthony?tab=packages` → `sport-backend` → *Package settings* → *Change visibility*
→ **Public**. Répéter pour `sport-frontend` et `sport-mobile`.

**Option B — garder privé et donner l'accès à Dokploy**
Dans Dokploy, section *Registry* (ou *Docker* selon la version) : ajouter un registry privé avec :
- Registry URL : `ghcr.io`
- Username : ton nom d'utilisateur GitHub
- Password : un [Personal Access Token](https://github.com/settings/tokens) avec le scope `read:packages`

## 2. Créer le projet dans Dokploy

1. **Create Project** → nom libre, ex. `tournoi-center`.
2. Dans le projet, **Create Service** → **Compose**.
3. Source : connecte le repo Git `GorskiAnthony/sport`, branche `main` (prod) **ou** `dev` (préprod/staging).
4. **Compose Path** : `docker-compose.prod.yml` (pas `docker-compose.yml`, qui est pour le dev local).
5. **Compose Type** : `docker-compose` (pas Stack/Swarm).

⚠️ **La branche choisie ici et les tags d'image (`BACKEND_TAG`/`FRONTEND_TAG`/`MOBILE_TAG`, section suivante)
doivent correspondre**, sinon un déploiement peut sembler réussir (bon commit affiché dans l'onglet Deployments)
tout en tournant avec l'ancienne image : la branche ne détermine que le contenu du repo (donc de
`docker-compose.prod.yml`) que Dokploy lit, **pas** l'image Docker réellement tirée — ça, c'est uniquement les
variables d'environnement `BACKEND_TAG`/`FRONTEND_TAG`/`MOBILE_TAG` qui le décident, indépendamment de la
branche source. Concrètement :
- Service sur branche `main` → `BACKEND_TAG=latest` / `FRONTEND_TAG=latest` / `MOBILE_TAG=latest` (le tag
  stable, mis à jour par une release sur `main`).
- Service sur branche `dev` → `BACKEND_TAG=dev` / `FRONTEND_TAG=dev` / `MOBILE_TAG=dev` (le tag pre-release,
  mis à jour par *chaque* push sur `dev` — pas besoin de merger vers `main` pour tester).

Si un environnement de préprod pointe sur `dev` mais garde `BACKEND_TAG`/`FRONTEND_TAG`/`MOBILE_TAG` à leur
valeur par défaut (`latest`), il restera bloqué sur le dernier `main` publié, même après un redeploy — voir
"Dépannage" plus bas.

## 3. Variables d'environnement

Dans l'onglet **Environment** du service Compose, colle et complète (voir `.env.prod.example` dans le repo pour
la liste commentée) :

```env
POSTGRES_DB=matchday
POSTGRES_USER=postgres
POSTGRES_PASSWORD=<généré avec: openssl rand -base64 24>

JWT_SECRET=<généré avec: openssl rand -base64 32>
JWT_EXPIRATION_DAYS=7
CLIENT_URL=https://sport.example.com
MOBILE_URL=https://m.sport.example.com
CORS_ADDITIONAL_ORIGINS=https://m.sport.example.com

STRIPE_SECRET_KEY=
STRIPE_WEBHOOK_SECRET=
STRIPE_PRICE_CLASSIC=
STRIPE_PRICE_PRO=

BACKEND_TAG=latest    # dev si ce service suit la branche dev — voir l'avertissement de l'étape 2
FRONTEND_TAG=latest   # idem
MOBILE_TAG=latest     # idem
```

**Important** : `CLIENT_URL` doit être l'URL exacte (avec `https://`) du domaine du frontend. Le backend s'en
sert pour construire les URLs de redirection Stripe (checkout success/cancel) — une valeur incorrecte casse
ces redirections. C'est aussi la seule origine autorisée par défaut en CORS : même si l'appel `/api/*` d'un
domaine donné (frontend ou mobile) passe par un reverse proxy nginx sur le *même* domaine que la page, Traefik
termine le TLS en amont — le backend voit donc un hop interne en HTTP, perd la trace du HTTPS d'origine, et
traite l'appel comme cross-origin. Sans l'origine exacte du domaine appelant dans `CLIENT_URL` (déjà couvert
pour le frontend) ou `CORS_ADDITIONAL_ORIGINS`, ces appels échouent en `403 Forbidden`.

`MOBILE_URL` est requis en profil `prod` (pas de valeur par défaut, le backend refuse de démarrer sans elle) :
c'est le domaine du build web de l'app mobile, utilisé pour construire le lien du QR code d'invitation arbitre
(`{MOBILE_URL}/join/{token}`).

`CORS_ADDITIONAL_ORIGINS` doit inclure `MOBILE_URL` (même valeur), sans quoi les appels `/api/*` faits depuis
l'app mobile web échouent en 403 — voir "Dépannage" plus bas. Plusieurs origines séparées par des virgules si
besoin.

Ne jamais committer ce fichier rempli — `.env.prod.example` (le template vide) est le seul versionné.

## 4. Domaines et SSL

Toujours dans le service Compose, onglet **Domains** :

| Service (container) | Port interne | Domaine |
|---|---|---|
| `frontend` | 80 | `sport.example.com` |
| `backend` | 3000 | `api.sport.example.com` |
| `mobile` | 80 | `m.sport.example.com` (doit correspondre à `MOBILE_URL`) |

Active **HTTPS** sur les trois — Dokploy provisionne et renouvelle les certificats Let's Encrypt automatiquement
via Traefik, aucune config manuelle nécessaire. Assure-toi juste que le DNS pointe déjà vers le serveur avant
d'activer HTTPS (sinon la validation Let's Encrypt échoue).

## 5. Premier déploiement

Clique **Deploy**. Dokploy va :
1. Pull `postgres:16-alpine`, `ghcr.io/gorskianthony/sport-backend:latest`, `sport-frontend:latest`,
   `sport-mobile:latest`.
2. Démarrer `postgres`, attendre son healthcheck.
3. Démarrer `backend` (qui applique automatiquement les migrations Flyway au démarrage).
4. Démarrer `frontend` et `mobile`.

Suis les logs dans l'onglet **Logs** du service. Le backend est prêt quand tu vois `Started MatchdayApplication`.

## 6. Vérification post-déploiement

```bash
curl https://api.sport.example.com/health
# {"status":"ok","ts":"..."}

curl -X POST https://api.sport.example.com/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{"name":"Test Prod","email":"test-prod@example.com","password":"password123"}'
# doit renvoyer un token + user
```

Puis ouvre `https://sport.example.com` dans le navigateur : inscription → connexion → redirection vers le
dashboard/espace spectateur selon le rôle.

## Compte administrateur

Le rôle `ADMIN` (tableau de bord `/admin` : vue d'ensemble, clients, tournois, localisations) n'a **aucune
voie self-service** — l'inscription ne peut créer que `ORGANIZER`/`SPECTATOR` (`RegisterRequest.resolveRole`),
par design, pour qu'aucun endpoint public ne permette de devenir admin. Pour obtenir un premier compte admin
en prod : crée un compte normal via `/register`, puis promeus-le directement en base, par ex. depuis le
serveur :

```bash
docker exec -it <conteneur_postgres> psql -U postgres -d matchday \
  -c "UPDATE users SET role = 'ADMIN' WHERE email = 'ton-email@exemple.com';"
```

Le tableau de bord `/admin` est en lecture seule (aucune action de modification) — voir le code de
`AdminController`/`AdminService` pour son périmètre exact.

## Emails de réinitialisation de mot de passe (EmailJS)

Le "mot de passe oublié" envoie l'email **depuis le backend**, via l'API REST serveur-à-serveur
d'[EmailJS](https://www.emailjs.com/) (pas le SDK navigateur — celui-ci aurait obligé à renvoyer le
token de réinitialisation dans la réponse de l'API pour que le frontend puisse l'envoyer lui-même,
ce qui aurait permis à n'importe qui connaissant un email de récupérer le token directement sans
jamais recevoir le mail). L'appel serveur-à-serveur utilise la **clé privée** du compte EmailJS
(distincte de la clé publique), qui contourne la vérification d'origine navigateur d'EmailJS.

Comme pour Stripe, ce sont des variables d'environnement Dokploy classiques (voir `.env.prod.example`) :

```env
EMAILJS_SERVICE_ID=
EMAILJS_TEMPLATE_ID=
EMAILJS_PUBLIC_KEY=
EMAILJS_PRIVATE_KEY=   # dashboard.emailjs.com > Account > API Keys — à garder secrète, jamais côté frontend
```

Le template EmailJS doit définir les variables `{{to_email}}` et `{{reset_link}}`. Tant que
`EMAILJS_PRIVATE_KEY` n'est pas renseignée, `/forgot-password` continue de répondre normalement (succès
générique) mais l'envoi échoue silencieusement côté serveur (visible dans les logs backend) — le compte
n'est jamais bloqué, seul l'email n'part pas.

## Capacité et supervision

Réglages pensés pour **une seule instance backend, dimensionnée un peu plus large** (pas de scaling horizontal —
voir plus bas pourquoi ça changerait des choses). Tous ajustables sans rebuild via les variables d'environnement
du service (voir `.env.prod.example`) :

| Variable | Défaut | Rôle |
|---|---|---|
| `DB_POOL_MAX_SIZE` | `20` | Taille max du pool de connexions Postgres (HikariCP). Le défaut Spring Boot (10) est un goulot d'étranglement sous charge réelle — quasi chaque requête fait un aller-retour DB. |
| `TOMCAT_MAX_THREADS` | `400` | Threads HTTP max côté backend. Le vrai plafond reste le pool DB ci-dessus ; cette marge sert juste à laisser les pics de connexions attendre gentiment plutôt que d'être refusés direct. |
| `CACHE_TTL_SECONDS` | `3` | Durée du cache en mémoire (Caffeine) sur la liste des tournois publics et le détail d'un tournoi. Absorbe une rafale de spectateurs qui rafraîchissent la même page en même temps (ex. juste après un but) en une seule requête DB au lieu de N. |

**Monitoring** : Spring Boot Actuator tourne sur un **port séparé** (`MANAGEMENT_PORT`, défaut `8081`), jamais
proxifié par nginx ni exposé publiquement — c'est la vraie barrière de sécurité, pas l'auth applicative. Pour le
consulter :
```bash
# Depuis le serveur (SSH), ou via docker exec dans le conteneur backend
curl http://localhost:8081/actuator/health
curl http://localhost:8081/actuator/metrics/hikaricp.connections.active
```
Si tu veux y accéder depuis un navigateur, ajoute un domaine Dokploy dédié pointant vers le port `8081` du
service `backend`, protégé par une **Basic Auth** au niveau de Traefik (middleware Dokploy) — ne l'expose jamais
sans ça, les métriques et l'état interne de l'appli ne sont pas destinés au public.

**Avant un pic de trafic annoncé** (ex. un beta testeur qui prévoit ~250 req/s) :
1. Simule-le d'abord avec un outil de test de charge (ex. [`k6`](https://k6.io/), `autocannon`) contre un
   environnement de staging plutôt que de deviner — ça dit précisément ce qui plie en premier.
2. Si besoin de plus de marge que les défauts ci-dessus, **augmente d'abord les ressources du serveur** (CPU/RAM)
   plutôt que de multiplier les instances : passer à plusieurs instances backend en parallèle demande de
   remplacer le rate-limiter (`RateLimitingFilter`, en mémoire — voir sa javadoc) et le broker WebSocket
   (`SimpleBrokerMessageHandler`, également en mémoire) par des versions partagées (Redis) puisque chaque
   instance a aujourd'hui son propre état ; un vrai chantier, à ne lancer que si le trafic doit rester élevé
   durablement, pas pour un pic ponctuel.

## Analytics (Umami)

Mesure d'audience auto-hébergée (pas de bannière cookie RGPD nécessaire : Umami ne pose pas de
cookie de tracking). Volontairement **hors de `docker-compose.prod.yml`** : ce n'est pas une
ressource par environnement (comme `backend`/`postgres`) mais une instance unique, partagée par
tous les environnements de ce serveur (dev, prod, autres domaines sur ce VPS) — Umami distingue
les sites via son rapport "Hostname", pas via des instances séparées.

**Où ça tourne** : `~/umami/docker-compose.yml` sur le VPS (2 conteneurs, `umami` +
`umami-postgres`, réseau dédié `umami_default` + `dokploy-network` en commun). Non exposé
publiquement ni via Traefik — atteint uniquement en interne, par nom de conteneur, depuis
n'importe quel service déjà attaché à `dokploy-network` (donc depuis `frontend`).

**Câblage** : `frontend/nginx.conf` proxifie tout `/stats/**` vers `http://umami:3000/` (voir le
commentaire dans le fichier). Ça sert à la fois le script de tracking (`/stats/script.js`, chargé
depuis `frontend/src/index.html`) et le dashboard Umami lui-même — accessible depuis un navigateur
sur `https://<domaine>/stats/`. Comme ce chemin est public (pas de sous-domaine ni de VPN dédié),
**le mot de passe admin Umami doit rester fort** (changé par défaut à la création, ne jamais
remettre `admin`/`umami`).

**Si le serveur est reconstruit** : recréer `~/umami/docker-compose.yml` (service `umami-postgres`
+ `umami`, image `docker.umami.is/umami-software/umami:postgresql-latest` — pas `ghcr.io`, qui
retourne `denied`), `docker compose up -d`, puis créer un site via l'UI (`https://<domaine>/stats/`)
ou l'API (`POST /api/websites`) et reporter son `id` dans `data-website-id` de `index.html`.

## Rotation des logs

`docker-compose.prod.yml` plafonne les logs des 3 services (ancre YAML `x-default-logging`,
driver `json-file`, `max-size: 10m` / `max-file: 5`, soit 50 Mo max par service). Sans ça, le
driver `json-file` par défaut de Docker n'a **aucune limite** — sur un serveur qui tourne des
mois sans interruption, les logs (nginx access logs côté `frontend`, logs Spring Boot côté
`backend`) grossissent indéfiniment et peuvent finir par saturer le disque (même symptôme qu'un
disque plein en local, mais côté serveur).

Rien à faire côté Dokploy pour ça, c'est géré directement par le compose. Pour consulter les
anciens logs déjà tournés manuellement (debug) :
```bash
docker inspect --format='{{.LogPath}}' <conteneur>
```

## Sauvegardes

Le backup natif de Dokploy (onglet *Backups* d'une ressource **Database**) ne s'applique **pas**
ici : Postgres tourne comme un service classique du compose, pas comme une ressource "Database"
gérée par Dokploy. Le mécanisme natif ne sauvegarde que la base interne de Dokploy lui-même
(`/etc/dokploy` + sa propre DB), jamais les services d'un compose applicatif — confirmé par le
mainteneur du projet ([discussion #1772](https://github.com/Dokploy/dokploy/discussions/1772)).
Le "Volume Backups" (aussi natif à Dokploy) fonctionnerait techniquement sur le volume
`postgres-data`, mais nécessite de couper le conteneur pendant le backup pour garantir la
cohérence (sinon risque d'incohérence sur un fichier en cours d'écriture) — pas adapté à un
service qui doit rester up.

À la place, `docker-compose.prod.yml` déclare un service `postgres-backup`
([`eeshugerman/postgres-backup-s3`](https://github.com/eeshugerman/postgres-backup-s3), tag `16`
pour matcher la version de `postgres:16-alpine`) qui fait un `pg_dump` planifié (cron) et
l'envoie directement vers un stockage S3-compatible, sans jamais toucher au conteneur `postgres`
ni exiger de coupure.

### Configuration

Variables à renseigner dans Dokploy (voir `.env.prod.example`, section *Sauvegarde Postgres*) :

| Variable | Rôle |
|---|---|
| `BACKUP_S3_REGION` | Région du bucket (requis même chez un provider non-AWS, ex. `us-east-1` par convention chez certains) |
| `BACKUP_S3_ENDPOINT` | Vide pour AWS S3 ; sinon l'URL de l'API S3 du provider (Backblaze B2, Scaleway Object Storage, OVH, MinIO auto-hébergé...) |
| `BACKUP_S3_BUCKET` | Bucket dédié aux backups (à créer chez le provider avant le premier déploiement) |
| `BACKUP_S3_PREFIX` | Sous-dossier dans le bucket (`tournoi-center` par défaut) |
| `BACKUP_S3_ACCESS_KEY_ID` / `BACKUP_S3_SECRET_ACCESS_KEY` | Identifiants S3, à générer chez le provider avec un accès limité à ce bucket |
| `BACKUP_SCHEDULE` | Syntaxe go-cron, ex. `@daily` (par défaut, ~minuit UTC) ou `0 3 * * *` pour 3h du matin |
| `BACKUP_KEEP_DAYS` | Rétention en jours (14 par défaut) — les backups plus anciens sont supprimés automatiquement par le conteneur |

Choix du provider S3 : n'importe lequel fait l'affaire (Backblaze B2 et Scaleway sont bon marché
pour ce volume de données). Prends un bucket séparé de tout autre usage S3 du projet, avec des
clés d'accès dédiées et limitées à ce seul bucket.

### Vérifier qu'un backup a bien lieu

```bash
docker logs <conteneur_postgres-backup>   # doit montrer un "Backup complete" après chaque run planifié
```
Vérifie aussi côté provider que des fichiers `.sql.gz` apparaissent bien sous
`<bucket>/<BACKUP_S3_PREFIX>/`.

### Restauration

⚠️ Écrase la base actuelle — à ne faire que sur un incident confirmé ou un test en environnement
séparé, jamais en aveugle sur la prod :
```bash
# Dernier backup disponible :
docker exec -it <conteneur_postgres-backup> sh restore.sh

# Un backup précis (timestamp visible dans le nom de fichier sur le bucket) :
docker exec -it <conteneur_postgres-backup> sh restore.sh <timestamp>
```
Recommandé : tester une restauration au moins une fois avant d'en avoir besoin en urgence (ex.
sur un service Dokploy de staging séparé, pointé vers un bucket/backup de test).

## Mises à jour

- Un push sur `dev` publie une pre-release (`:dev`) — utile pour tester en staging avant de promouvoir.
- Une PR mergée `dev` → `main` publie une release stable et met à jour le tag `:latest`.
- `docker-compose.prod.yml` déclare `pull_policy: always` sur `backend`/`frontend` : un simple **Redeploy**
  (ou un `docker compose up`) revérifie donc toujours le registre, même si le nom du tag (`:latest`) n'a pas
  changé. Sans ça, Docker réutilise silencieusement l'image déjà présente en local sur le serveur et une
  nouvelle release ne se déploie jamais tant qu'on n'a pas fait un `pull` explicite — c'est le piège classique
  à connaître si un service semble "en retard" après une release.
- **Ne pas activer "Autodeploy" (Trigger Type "On Push" ou "On Tag") dans Dokploy sur le service de prod.**
  Les deux réagissent à un événement Git (le push de la branche ou du tag) qui arrive *avant* que la CI ait
  fini de construire et publier la nouvelle image (2-3 min) : "On Push" parce que le workflow de release
  démarre après coup, et "On Tag" parce que semantic-release pousse le tag pendant sa phase *prepare*, qui se
  termine avant la phase *publish* où `docker push` tourne réellement (voir
  [semantic-release/git#405](https://github.com/semantic-release/git/issues/405)). Dans les deux cas,
  Dokploy redéploierait l'ancienne image `:latest`, malgré `pull_policy: always` (il n'y a tout simplement
  rien de nouveau à tirer au moment où il tire).
  Pour `:dev`, ce problème est contourné différemment : Autodeploy reste désactivé, et chaque `release-*.yml`
  sonne explicitement le webhook de déploiement du service (`DOKPLOY_DEPLOY_WEBHOOK`) juste après avoir
  poussé la nouvelle image. Ça ne marche que parce que ce webhook est littéralement le même déclencheur que le
  toggle Autodeploy côté Dokploy (vérifié : désactivé, il répond `400 Automatic deployments are disabled`) —
  il n'existe donc **pas** de webhook indépendant qu'on pourrait sonner après coup sans réactiver aussi le
  déclenchement automatique sur chaque push/tag. Pour le service de prod, laisser Autodeploy désactivé et
  cliquer **Redeploy** à la main dans Dokploy après chaque release reste donc la méthode fiable, à moins de
  scripter un déclenchement via l'API authentifiée de Dokploy (clé API, Settings → API Keys — non exploré ici).
- Pour figer une version précise plutôt que suivre `:latest`, mets `BACKEND_TAG`/`FRONTEND_TAG`/`MOBILE_TAG` à
  un numéro de version exact (ex. `1.2.0`) dans les variables d'environnement du service.

## Rollback

Repasse `BACKEND_TAG`/`FRONTEND_TAG`/`MOBILE_TAG` (variables d'environnement du service) à la version précédente
(visible dans les tags Git `backend-vX.Y.Z`/`frontend-vX.Y.Z`/`mobile-vX.Y.Z` / GitHub Releases), puis
**Redeploy**. Aucune image à reconstruire, c'est juste un changement de tag suivi d'un `docker compose up`.

## Dépannage

- **Un appel `/api/*` échoue en 403 Forbidden depuis le frontend ou l'app mobile web** (visible dans l'onglet
  Réseau du navigateur) : l'origine du domaine appelant n'est pas dans `CLIENT_URL`/`CORS_ADDITIONAL_ORIGINS` —
  voir l'encadré CORS de l'étape 3. Fréquent après avoir ajouté un nouveau domaine (ex. celui de l'app mobile)
  sans mettre à jour `CORS_ADDITIONAL_ORIGINS` en conséquence.
- **Je viens de redeployer mais je ne vois pas les derniers changements** : vérifie d'abord que la release
  a bien réussi (onglet Actions du repo GitHub), puis compare la date de build réellement servie —
  `curl -sI https://sport.example.com/main-*.js | grep -i last-modified` (le nom exact du fichier `main-*.js`
  est visible dans le `<script>` de `curl -s https://sport.example.com/ | grep main-`) — à l'heure de la
  dernière release. Deux causes possibles, à vérifier dans cet ordre :
  1. **Mauvais tag suivi** : le service est sur la branche `dev` mais `BACKEND_TAG`/`FRONTEND_TAG`/`MOBILE_TAG`
     valent encore `latest` (ou l'inverse) — voir l'avertissement de l'étape 2. C'est la cause la plus probable si le *bon*
     commit apparaît dans l'onglet **Deployments** mais que le site ne change pas : le commit affiché reflète la
     branche source, pas l'image réellement tirée. Corrige les tags pour qu'ils correspondent à la branche, puis
     redeploy.
  2. **Image locale pas re-tirée** : si les tags correspondent déjà bien à la branche, `pull_policy: always`
     (voir "Mises à jour" ci-dessus) devrait empêcher ce cas ; sinon force un
     `docker compose -f docker-compose.prod.yml pull` suivi d'un `up -d` directement sur le serveur.
- **Le backend ne démarre pas / boucle** : vérifie les logs — le plus souvent `DATABASE_URL`/`DATABASE_PASSWORD`
  incorrects, ou `postgres` pas encore healthy (le `depends_on: condition: service_healthy` du compose devrait
  déjà gérer ça).
- **CORS bloqué côté navigateur** : `CLIENT_URL` ne correspond pas exactement au domaine du frontend (schéma
  `https://` inclus, pas de `/` final).
- **`docker pull` échoue sur les images GHCR** : packages toujours privés sans registry configuré côté Dokploy
  (voir étape 1).
- **Certificat SSL ne se génère pas** : le DNS ne pointe pas encore vers le serveur, ou le port 80/443 n'est pas
  accessible depuis l'extérieur (pare-feu/groupe de sécurité).
- **401/404 aléatoires sur `/api/*` alors que le compte/les identifiants sont corrects** : si ce serveur héberge
  plusieurs environnements de ce projet (ex. prod + staging), ils partagent le réseau Docker de Dokploy
  (`dokploy-network`) pour que Traefik puisse les joindre — et Compose y alias chaque service par son simple
  nom (`backend`), identique d'un environnement à l'autre. Le DNS interne peut alors renvoyer indifféremment
  l'IP du backend de PROD ou celle du backend de STAGING à qui résout juste "backend" (bases de données et
  `JWT_SECRET` différents). Corrige en surchargeant `BACKEND_UPSTREAM` dans l'onglet **Environment** de
  *chaque* app Dokploy avec le nom du conteneur backend propre à cette app (visible via `docker ps`, ex.
  `tournoicenter-app-wb22k3-backend-1:3000`) plutôt que le nom de service générique — voir
  `frontend/nginx.conf`. Retirer `backend`/`mobile` du réseau partagé ne suffit pas : Dokploy les y rattache de
  toute façon dès qu'un Domain leur est configuré (onglet Domains du service).
