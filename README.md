# Matchday

Plateforme de gestion de tournois sportifs.

## Structure du repo

```
backend/    API REST — Spring Boot 4 / Java 21 / Maven
frontend/   SPA — Angular 22 / Tailwind CSS 4
mobile/     App iOS/Android organisateur — Ionic / Angular / Capacitor (voir mobile/README.md)
```

Chaque paquet (`backend/`, `frontend/`, `mobile/`) est versionné et publié indépendamment.

## Développement local

**Backend** (nécessite PostgreSQL, voir `backend/.env.example`) :

```bash
cd backend
mvn spring-boot:run
```

**Frontend** :

```bash
cd frontend
npm install
npm start
```

**Toute la stack via Docker Compose** (Postgres + backend + frontend) :

```bash
cp .env.example .env
docker compose up --build
```

- Frontend : http://localhost:4200
- Backend : http://localhost:3000 (health check sur `/health`)
- Postgres : localhost:5432

L'app mobile se lance à part (voir [`mobile/README.md`](./mobile/README.md)) : son service est commenté dans `docker-compose.yml`.

**Tests backend** (Testcontainers, Docker requis) :

```bash
cd backend
./mvnw clean verify
```

Sur macOS avec Docker Desktop, si le conteneur `ryuk` ne démarre pas (`error while creating mount source path ... docker.raw.sock`) :

```bash
TESTCONTAINERS_DOCKER_SOCKET_OVERRIDE=/var/run/docker.sock ./mvnw clean verify
```

## Production

Voir [`deploy.md`](./deploy.md) — déploiement sur [Dokploy](https://dokploy.com/) via `docker-compose.prod.yml`
et les images publiées sur `ghcr.io`.

## Branches et releases

- **`dev`** : branche de préprod et d'intégration (par défaut). Chaque push y déclenche un simple build + push de l'image Docker taguée `:dev` — pas de versioning, pas de changelog.
- **`main`** : branche stable. Une fois `dev` prête à être promue, ouvrir une PR `dev` → `main` : le merge déclenche une **release stable** (`backend-vX.Y.Z` / `frontend-vX.Y.Z` / `mobile-vX.Y.Z`), image Docker taguée `:latest`.

## CI/CD

- **CI** (`.github/workflows/ci.yml`) : sur chaque PR vers `dev` ou `main`, build + tests du/des paquet(s) modifié(s), et vérification du format des commits.
- **Releases** (`.github/workflows/release-backend.yml`, `release-frontend.yml`, `release-mobile.yml`) : sur push vers `dev`, build + push de l'image `:dev` uniquement. Sur push vers `main`, [semantic-release](https://semantic-release.gitbook.io/) (via `semantic-release-monorepo`) détermine la version suivante à partir des commits, met à jour le changelog et la version (`pom.xml` / `package.json`), crée un tag Git et une GitHub Release, et publie une image Docker taguée `:latest` sur `ghcr.io`.

### Convention de commit

Ce repo suit [Conventional Commits](https://www.conventionalcommits.org/), obligatoire pour que les releases automatiques fonctionnent :

```
<type>(<scope>): <description>

feat(backend): ajoute l'endpoint de classement
fix(frontend): corrige le formulaire de connexion
```

- **type** : `feat` (minor), `fix` (patch), `perf`, `refactor`, `docs`, `chore`, `test`, `ci`... — un `BREAKING CHANGE:` dans le corps du commit déclenche un major.
- **scope** (optionnel) : `backend`, `frontend`, `mobile`, `ci`, `deps`, `release`.

Un commit qui ne touche que `frontend/` doit être scopé `frontend` (et inversement) pour que le bon paquet soit republié.
