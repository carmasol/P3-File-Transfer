# Tests de montée en charge (k6)

Scénarios k6 + jeu de données pour mesurer l'API sur la **vraie stack**
(NestJS compilé, PostgreSQL, MinIO). Aucun mock : les tests Jest unitaires
et HTTP ne mesurent pas la capacité.

## Prérequis

- [k6](https://k6.io/) : `winget install GrafanaLabs.k6`
- la stack Docker de `Back-end/compose.yaml` démarrée (Postgres + MinIO) ;
- Node.js ≥ 24.9.

## 1. Environnement de charge dédié (une fois)

On ne touche jamais à la base ni au bucket de l'application.

```powershell
# base dédiée
docker exec datashare-postgres psql -U datashare -d datashare_db -c 'CREATE DATABASE "datashare_loadtest";'

# bucket dédié (mc est fourni dans l'image MinIO)
docker exec -e MINIO_U=$env:MINIO_ROOT_USER -e MINIO_P=$env:MINIO_ROOT_PASSWORD datashare-minio `
  sh -c 'mc alias set load http://localhost:9000 "$MINIO_U" "$MINIO_P" >/dev/null && mc mb --ignore-existing load/datashare-loadtest'
```

## 2. Démarrer l'API sur le port 3100

Dans un terminal dédié au test (les variables du shell priment sur `.env`,
dotenv ne les écrase pas) :

```powershell
cd Back-end
$env:PORT = "3100"
$env:DATABASE_URL = "postgresql://datashare:<motdepasse>@localhost:5432/datashare_loadtest?schema=public"
$env:S3_BUCKET = "datashare-loadtest"
$env:OBSERVE_APP_KEY = ""; $env:OBSERVE_APP_SECRET = ""   # télémétrie coupée

npm run build
npx prisma migrate deploy     # schéma sur la base de charge
node dist/main                # API sur http://localhost:3100
```

Remplace `<motdepasse>` par celui de `DATABASE_URL` dans `Back-end/.env`.

## 3. Remplir le jeu de données

```powershell
cd Back-end
npm run load:seed
```

Le script `seed.mjs` :

- vide puis remplit `datashare_loadtest` (50 utilisateurs, 20 fichiers
  de 1 Ko par utilisateur, 5 fichiers de 5 Mo, 1 partage protégé sur 5) ;
- dépose les objets dans le bucket `datashare-loadtest` ;
- écrit `loadtests/.seed.json` (comptes, jetons de partage) lu par k6.

Aucun compte n'est créé via l'API : le mot de passe est haché une seule fois
avec le même `PasswordHasher` (scrypt) et réutilisé. Réglages possibles :
`LOADTEST_USERS`, `LOADTEST_FILES_PER_USER`, `LOADTEST_BIG_FILES`,
`LOADTEST_BIG_SIZE_MB`, `LOADTEST_PASSWORD`.

Garde-fou intégré : le script refuse de tourner si la base ou le bucket ciblés
ne contiennent pas `loadtest`.

## 4. Lancer les scénarios

```powershell
npm run load:smoke        # 1 VU, 30 s : la stack répond
npm run load:lecture      # 20 -> 50 VUs : /files/mine, partage, /auth/me
npm run load:download     # 10 -> 30 VUs : téléchargements (petits + 5 Mo)
npm run load:upload       # 3 -> 8 VUs : dépôt multipart (256 Ko par défaut)
npm run load:auth         # 3 -> 5 VUs : /auth/login (scrypt) — à garder bas
npm run load:mixte        # 20 -> 50 VUs : parcours réaliste
```

Options utiles :

```powershell
k6 run --env BASE_URL=http://localhost:3100 --env UPLOAD_KB=1024 loadtests/k6/upload.js
k6 run --summary-export=loadtests/results/mon_run.json loadtests/k6/lecture.js
```

Chaque script npm écrit son résumé dans `loadtests/results/<scenario>.json`.

## 5. Lire les résultats

- `http_req_duration` p95/p99 : latence lecture ; `http_req_waiting` : TTFB des
  téléchargements (le corps domine le temps total) ; `http_req_failed` : taux
  d'erreurs ; `http_reqs` : débit ; `data_received` : débit réseau.
- Pendant un run : `docker stats` (CPU/RAM par conteneur) et les logs Nest.

Ce que le projet va probablement montrer :

| Point | Cause | Piste |
|---|---|---|
| `/auth/*` sature vite | scrypt : ~128 Mio et ~100 ms par hash, 4 threads libuv | garder `auth.js` à ≤ 5 VUs ; ne pas mélanger avec la charge nominale |
| latence qui grimpe à ~50 VUs | pool `pg` par défaut = **10 connexions** (`new PrismaPg({ connectionString })`) | passer un `pg.PoolConfig` avec un `max` plus élevé |
| plafond global | un seul process Node = **un cœur** | `NodeAdapter` de `@nestjs/platform-node`, plusieurs instances derrière un reverse proxy |
| `/files/mine` lent | pas de pagination (tous les fichiers du compte) | paginer |
| écritures qui ralentissent le téléchargement | un `downloadHistory.create` par téléchargement | batcher / asynchrone |
| purge horaire | `FilesCleanupService` tourne chaque heure | noter l'heure de début d'un soak |

## 6. Nettoyage

```powershell
# entre deux runs : re-seed (vide la base et le bucket de charge)
npm run load:seed

# après le test d'upload (objets en trop)
docker exec datashare-postgres psql -U datashare -d datashare_loadtest -c 'TRUNCATE "DownloadHistory", "File", "User" CASCADE'
```
