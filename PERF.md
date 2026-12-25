# DataShare · Mesures de performance

[Installation](README.md) · [Tests fonctionnels](TESTING.md) · [Exploitation](MAINTENANCE.md) · [Scénarios k6](Back-end/loadtests/k6)

## Résultats de la campagne locale du 25 décembre 2026

Les six scénarios k6 totalisent **18 884 requêtes HTTP**. Le compte rendu indique **0 % d’échecs HTTP** pour chacun d’eux. Le scénario de lecture monte jusqu’à 50 utilisateurs virtuels et son p95 sur toute la série est de **12,6 ms**. La connexion isolée atteint 5 utilisateurs virtuels et présente un p95 de **519 ms**. Les charges et les opérations diffèrent entre ces deux essais.

**Origine des chiffres.** Les mesures proviennent du compte rendu de campagne. Les scripts et seuils ont été relus sur [`adc84a8`](https://github.com/carmasol/P3-File-Transfer/tree/adc84a87b423e63ab51880b44fea9fcd5560f0bc/Back-end/loadtests). Le compte rendu ne précise pas le commit exact de l’exécution et ne contient pas les exports JSON bruts. Le dépôt [ignore ces exports](.gitignore). Les résultats ci-dessous décrivent cette machine et ce jeu de données.

### Conditions

- Une instance NestJS compilée, sur `http://localhost:3100`, sans TLS ni proxy inverse, avec Observe désactivé pour la mesure.
- PostgreSQL 18 et MinIO locaux sous Docker. Base `datashare_loadtest` et bucket `datashare-loadtest` réservés aux essais.
- Au départ, 50 comptes, 1 000 fichiers de 1 Kio et 5 fichiers de 5 Mio, dont 200 partages protégés parmi les petits fichiers.
- Scénarios exécutés l’un après l’autre. Les paliers montent vers les cibles indiquées puis redescendent. Le pic de 50 utilisateurs ne dure pas cinq minutes.

| Scénario | Utilisateurs virtuels | Durée prévue | Requêtes | Req/s | Moyenne | p95 HTTP | Échecs HTTP |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| [Vérification rapide](Back-end/loadtests/k6/smoke.js) | 1 | 30 s | 91 | 2,9 | 11,7 ms | 12 ms | 0 % |
| [Lecture](Back-end/loadtests/k6/lecture.js) | 20 → 50 | 5 min | 8 346 | 27,2 | 12,1 ms | 12,6 ms | 0 % |
| [Connexion](Back-end/loadtests/k6/auth.js) | 3 → 5 | 1 min 40 s | 208 | 2,06 | 455 ms | 519 ms | 0 % |
| [Téléchargement](Back-end/loadtests/k6/telechargement.js) | 10 → 30 | 2 min | 1 569 | 13,0 | 146 ms | 637 ms | 0 % |
| [Dépôt de 256 Kio](Back-end/loadtests/k6/upload.js) | 3 → 8 | 2 min | 471 | 3,8 | 63 ms | 119 ms | 0 % |
| [Parcours mixte](Back-end/loadtests/k6/mixte.js) | 20 → 50 | 5 min | 8 199 | 26,7 | 31 ms | 48 ms | 0 % |

Les compteurs portent sur les requêtes HTTP, y compris les connexions préparatoires pour les scénarios qui appellent [`loginMany`](Back-end/loadtests/k6/lib/auth.js). Un scénario peut produire plusieurs requêtes par itération. Les 471 requêtes du scénario de dépôt ne correspondent donc pas nécessairement à 471 fichiers créés.

**Point à vérifier.** Les deux tableaux de la campagne indiquent 48 ms pour le p95 mixte. Un commentaire isolé mentionne 28 ms. La valeur de 48 ms est retenue provisoirement, à confirmer dans `mixte.json`. Le p99 mixte n’a pas été communiqué.

## Comprendre les indicateurs et les seuils

Le **p95** correspond au temps en dessous duquel se situent environ 95 % des durées observées. Le p99 renseigne sur les requêtes les plus lentes. Le débit `http_reqs` mesure le nombre de requêtes par seconde sous la charge choisie. Il dépend aussi des pauses entre les itérations.

| Script npm | Condition sur les durées, en ms | Condition sur `http_req_failed` | Lecture du résultat |
| --- | --- | --- | --- |
| `load:smoke` | p95 < 500 | = 0 % | 12 ms, seuil respecté |
| `load:lecture` | p95 < 300 et p99 < 800 | < 1 % | 12,6 ms et 51 ms, seuils respectés |
| `load:auth` | p95 < 2 000 | < 2 % | 519 ms, seuil respecté |
| `load:download` | p95 du **TTFB** < 800 | < 1 % | 632 ms avant le premier octet, seuil respecté |
| `load:upload` | p95 < 3 000 | < 1 % | 119 ms, seuil respecté |
| `load:mixte` | p95 < 500 et p99 < 1 500 | < 1 % | p95 sous le seuil. Succès du p99 rapporté, valeur à confirmer. |

Ces critères reprennent `options.thresholds` des scripts. Les anciens objectifs à 10 utilisateurs virtuels ne correspondent pas aux profils réellement exécutés. Pour le téléchargement, le seuil porte sur `http_req_waiting`, temps avant le premier octet. Les **637 ms** du tableau correspondent à `http_req_duration`, qui inclut la réception du corps.

Les vérifications `check()` portent sur la réponse attendue, par exemple un statut `201` et la présence du jeton de partage. Les scripts n’imposent pas de seuil sur `checks`. Lire aussi le nombre de contrôles échoués avant de conclure au succès fonctionnel. Un échec de seuil provoque un code de sortie non nul.

### Ce que les scénarios permettent de conclure

- La lecture répartit approximativement les appels entre `GET /files/mine` (70 %), les métadonnées d’un partage (20 %) et `GET /auth/me` (10 %). Le p95 de 12,6 ms agrège ces requêtes.
- Le scénario mixte vise 72 % de listes, 13 % de métadonnées, 8 % de téléchargements, 5 % de dépôts de 64 Kio et 2 % de connexions.
- Le téléchargement sélectionne aléatoirement environ 90 % de fichiers de 1 Kio et 10 % de 5 Mio. Mesurer chaque taille séparément pour attribuer un ralentissement.
- La connexion utilise scrypt, qui consomme du temps processeur et de la mémoire. Le débit observé de 2,06 req/s inclut les pauses du scénario. Une saturation reste à démontrer par des mesures de ressources.

## Mesures isolées avec un client Node.js

Une série distincte a envoyé une requête à la fois sur le même environnement. Elle permet de citer la latence d’une route précise. Le script ponctuel utilisé pour cette série n’est pas versionné. Les commandes k6 ci-dessous reproduisent la campagne de charge.

| Opération | Appels | Moyenne | Médiane | p95 |
| --- | ---: | ---: | ---: | ---: |
| `GET /files/mine`, compte avec 20 fichiers | 200 | 7,7 ms | 7,4 ms | **9,8 ms** |
| `POST /auth/login` | 10 | 400,6 ms | 396,2 ms | **446,6 ms** |
| `POST /files`, 256 Kio | 10 | 51,3 ms | 47,3 ms | 104,7 ms |
| `POST /files/share/{token}/download`, 1 Kio | 100 | 11,7 ms | 11,4 ms | 13 ms |
| Même route, 5 Mio | 10 | 93,6 ms | 92,8 ms | 119,3 ms |

Les séries de dix appels donnent une estimation fragile des percentiles élevés. Augmenter les effectifs et répéter les séries avant de fixer un objectif de production.

## Rejouer la campagne sous PowerShell

> **Attention aux données.** [`seed.mjs`](Back-end/loadtests/seed.mjs) vide les tables de la base ciblée et retire les objets du bucket ciblé avant de les remplir. Les contrôles sur le nom `loadtest` complètent la vérification humaine. Utiliser uniquement des ressources locales jetables. Ne jamais viser les données du MVP ou de production.

### 1. Préparer les ressources de test

Partir du [MVP installé](README.md), avec les conteneurs locaux démarrés, `Back-end/.env` configuré et [k6 installé](https://grafana.com/docs/k6/latest/set-up/install-k6/). Dans un terminal neuf à la racine du dépôt, relever les versions et le commit.

```powershell
Set-Location Back-end
git rev-parse --short HEAD
node --version
k6 version
docker compose ps -a
```

Créer la base une seule fois si elle est absente. La commande suivante utilise le compte local du fichier Compose.

```powershell
docker compose exec -T postgres psql -U datashare -d datashare_db -c "CREATE DATABASE datashare_loadtest"
```

Créer le bucket dédié en réutilisant le service d’initialisation, puis vérifier sa présence dans la console MinIO.

```powershell
docker compose run --rm --no-deps -e S3_BUCKET=datashare-loadtest minio-init
```

### 2. Isoler la configuration et démarrer l’API de charge

Dans ce même terminal, la commande Node reprend l’URL locale de `.env` en remplaçant le nom de la base. Les affectations restent limitées à cette session. Contrôler les noms des cibles avant de charger les données.

```powershell
$env:DATABASE_URL = node --env-file=.env -e "const u=new URL(process.env.DATABASE_URL);if(!['localhost','127.0.0.1'].includes(u.hostname))throw Error('Serveur non local');u.pathname='/datashare_loadtest';console.log(u.href)"
if ($LASTEXITCODE -ne 0 -or !$env:DATABASE_URL) { throw "Configuration de test invalide" }
$env:PORT = "3100"
$env:S3_ENDPOINT = "http://127.0.0.1:9000"
$env:S3_BUCKET = "datashare-loadtest"
$env:LOADTEST_DATABASE_URL = $env:DATABASE_URL
$env:LOADTEST_S3_BUCKET = $env:S3_BUCKET
$env:OBSERVE_APP_KEY = ""
$env:OBSERVE_APP_SECRET = ""
([uri]$env:DATABASE_URL).AbsolutePath
$env:S3_BUCKET
```

Les deux dernières commandes doivent afficher `/datashare_loadtest` et `datashare-loadtest`. Vérifier également l’hôte et le port locaux. Le serveur et le générateur doivent utiliser le même `SHARE_SECRET`. Lancer les commandes une par une. En cas d’erreur, arrêter la procédure avant toute commande suivante.

```powershell
npm run build
npx prisma migrate deploy --config ./prisma7.config.ts
npm run load:seed
node dist/main
```

Vérifier le nombre de comptes et de fichiers annoncé par le générateur. Le libellé `database` de `/database-check` est codé en dur. Il ne prouve pas quelle base a été sélectionnée.

### 3. Exécuter un scénario à la fois

Dans un second terminal à la racine, lancer d’abord le test rapide. Si les requêtes échouent, contrôler le port et les données de test avant d’augmenter la charge.

```powershell
Set-Location Back-end
$env:BASE_URL = "http://localhost:3100"
npm run load:smoke
```

Après validation, exécuter chaque commande séparément et lire son bilan avant de poursuivre.

```powershell
npm run load:lecture
npm run load:auth
npm run load:download
npm run load:upload
npm run load:mixte
Get-ChildItem .\loadtests\results\*.json
```

### 4. Conserver et comparer les preuves

Les [scripts npm](Back-end/package.json) écrivent `smoke.json`, `lecture.json`, `auth.json`, `telechargement.json`, `upload.json` et `mixte.json` dans `Back-end/loadtests/results/`. Copier les résumés vérifiés avant une nouvelle exécution qui remplacerait les fichiers. Ne jamais joindre `.seed.json`, les jetons, les liens complets ou les secrets.

Conserver pour chaque campagne le commit, les versions, les ressources CPU/RAM, le profil, le volume initial, les percentiles, les échecs HTTP et les contrôles fonctionnels. Les dépôts modifient le volume stocké. Pour une nouvelle série comparable, arrêter l’API de charge et réinitialiser uniquement les ressources de test. Fermer les terminaux dédiés avant de reprendre le développement.

## Avant la production

Rejouer les scénarios en préproduction derrière HTTPS et le proxy cible. Corréler les temps avec le CPU et la mémoire du processus Node, les connexions PostgreSQL, les entrées/sorties MinIO et les exécutions de purge. `docker stats` couvre les conteneurs, tandis que le processus Node lancé sur l’hôte demande une mesure séparée.

Mesurer aussi les gros objets, les listes volumineuses et l’interface dans un navigateur. Les indicateurs d’affichage, d’interactivité et de stabilité visuelle restent à mesurer. Le pic atteint lors de cette campagne ne définit pas la capacité maximale du service.

**Références** · [Métriques k6](https://grafana.com/docs/k6/latest/using-k6/metrics/reference/) · [Seuils](https://grafana.com/docs/k6/latest/using-k6/thresholds/) · [Contrôles fonctionnels](https://grafana.com/docs/k6/latest/using-k6/checks/) · [Guide du dossier de charge](Back-end/loadtests/README.md)
