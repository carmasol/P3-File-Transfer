# DataShare

DataShare permet de déposer un fichier, de partager un lien temporaire et de retirer le fichier depuis son espace personnel. Un compte est requis pour déposer, lister ou supprimer. Le destinataire peut télécharger sans compte avec le lien et, si le propriétaire en a défini un, le mot de passe du partage.

**Version documentée** · [`adc84a8`](https://github.com/carmasol/P3-File-Transfer/commit/adc84a87b423e63ab51880b44fea9fcd5560f0bc) · 25 décembre 2026 · MVP local

[Tests et recette](TESTING.md) · [Mesures k6](PERF.md) · [Sécurité](SECURITY.md) · [Maintenance et production](MAINTENANCE.md)

## Choisir un mode de démarrage

| Besoin | Commande depuis `Front-end` après `npm ci` | Résultat |
| --- | --- | --- |
| Démontrer les transferts réels | `npm run dev:e2e` | Vite sur le port 5173, `VITE_USE_MOCK=false`. Démarrer aussi le serveur et les deux stockages ci-dessous. |
| Explorer les écrans sans serveur | `npm run dev:test` | Vite sur le port 4173, données simulées en mémoire. Utiliser uniquement des données fictives. |
| Développer avec sa configuration locale | `npm run dev` | Le mock est actif par défaut. Seule la chaîne `false` le désactive dans [mock.ts](Front-end/src/api/mock.ts). |

Le mock permet de travailler sur les écrans sans PostgreSQL ni MinIO. Les comptes simulés ne permettent pas de se connecter à l’API réelle. La commande `dev:e2e` démarre Vite seul. La commande `test:e2e` lance des tests.

## Lancer le MVP avec les services réels

Prévoir Git, Node.js **24.9 ou supérieur** pour le back-end, npm et Docker avec Compose v2. Les exemples utilisent PowerShell. Le client et le serveur ont chacun leur fichier `package-lock.json`. Installer les dépendances dans leurs dossiers respectifs.

```powershell
git clone https://github.com/carmasol/P3-File-Transfer.git
Set-Location P3-File-Transfer
node --version
npm --version
docker compose version
```

### 1. Configurer le serveur

Depuis la racine du dépôt, ouvrir un premier terminal. Pour une **nouvelle installation locale**, ce bloc crée `Back-end/.env` avec des valeurs aléatoires. Si ce fichier existe, conserver les identifiants associés aux volumes existants et comparer les noms des variables.

```powershell
Set-Location Back-end
npm ci
if (Test-Path .env) {
    Write-Host "Fichier .env existant conservé"
} else {
    function New-DataShareSecret {
        node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
    }
    $dbPass = New-DataShareSecret
    $s3Pass = New-DataShareSecret
    $jwtKey = New-DataShareSecret
    $shareKey = New-DataShareSecret
    @"
PORT=3000
APP_URL=http://localhost:5173
POSTGRES_PASSWORD=$dbPass
DATABASE_URL=postgresql://datashare:$dbPass@127.0.0.1:5432/datashare_db?schema=public
MINIO_ROOT_USER=datashare-local
MINIO_ROOT_PASSWORD=$s3Pass
AWS_ACCESS_KEY_ID=datashare-local
AWS_SECRET_ACCESS_KEY=$s3Pass
S3_ENDPOINT=http://127.0.0.1:9000
S3_BUCKET=datashare-files
S3_REGION=us-east-1
JWT_SECRET=$jwtKey
JWT_EXPIRES_IN=7d
SHARE_SECRET=$shareKey
OBSERVE_APP_KEY=
OBSERVE_APP_SECRET=
"@ | Set-Content -Path .env -Encoding ascii
    Remove-Variable dbPass, s3Pass, jwtKey, shareKey
}
```

Le [fichier Compose](Back-end/compose.yaml) utilise `POSTGRES_PASSWORD` et les deux variables `MINIO_ROOT_*`. Prisma utilise `DATABASE_URL` et le client S3 utilise `AWS_ACCESS_KEY_ID` et `AWS_SECRET_ACCESS_KEY`. La configuration ci-dessus réutilise le compte MinIO local pour le développement. En production, créer un compte applicatif limité au bucket. Garder les secrets hors du dépôt et des variables `VITE_*`.

### 2. Démarrer les stockages et l’API

Dans le même terminal, toujours dans `Back-end`, lancer les services et vérifier leur état.

```powershell
docker compose up -d
docker compose ps -a
docker compose logs minio-init
```

Attendre que PostgreSQL et MinIO soient en bonne santé. Le service `minio-init` crée le bucket puis se termine normalement avec le code 0. La console MinIO est accessible sur [le port 9001](http://127.0.0.1:9001). Le client S3 utilise le port **9000**.

```powershell
npx prisma generate --config ./prisma7.config.ts
npx prisma migrate deploy --config ./prisma7.config.ts
npx prisma migrate status --config ./prisma7.config.ts
npm run start:dev
```

Le nom du [fichier de configuration Prisma](Back-end/prisma7.config.ts) justifie le paramètre `--config`. Les migrations existantes créent les tables puis l’index d’expiration. Dans un autre terminal, vérifier [le diagnostic PostgreSQL](http://localhost:3000/database-check). Un retour `connected` confirme les deux comptages. Pour vérifier MinIO, effectuer un transfert réel.

### 3. Démarrer React

Dans un second terminal à la racine du dépôt, exécuter les commandes suivantes.

```powershell
Set-Location Front-end
npm ci
npm run dev:e2e
```

Ouvrir [DataShare](http://localhost:5173). Pour conserver le mode réel avec `npm run dev`, définir `VITE_USE_MOCK=false` dans `Front-end/.env.local` puis redémarrer Vite. Les autres paramètres sont décrits dans [l’exemple de configuration](Front-end/.env.example).

Les [paramètres du client HTTP](Front-end/src/config.ts) définissent un délai de 20 s pour les requêtes courantes et de 60 s pour les transferts. Les valeurs `VITE_API_TIMEOUT_MS` et `VITE_API_UPLOAD_TIMEOUT_MS` sont exprimées en millisecondes. Une nouvelle tentative est prévue par défaut pour les requêtes GET ou HEAD en cas de problème réseau ou serveur.

Le serveur utilise `APP_URL` pour former le lien renvoyé par `POST /files`. [React](Front-end/src/api/files.ts) reconstruit le lien depuis l’origine du navigateur. Vérifier les deux adresses si le domaine change.

### 4. Faire un premier transfert

1. Créer un compte de test, puis se connecter. À l’inscription, l’API renvoie un jeton que [le client React](Front-end/src/api/auth.ts) ignore pour demander une connexion explicite.
2. Déposer un petit fichier en choisissant une durée et, éventuellement, un mot de passe. Copier le lien.
3. Ouvrir le lien en navigation privée. Télécharger puis comparer le contenu au fichier d’origine.
4. Supprimer le fichier dans **Mes fichiers**. Rouvrir le lien et vérifier qu’il est devenu indisponible.

Pour arrêter le MVP, interrompre les deux processus avec `Ctrl+C`, puis lancer `docker compose stop` dans `Back-end`. Les volumes locaux sont conservés.

## Architecture et choix techniques

| Couche | Rôle et justification | Points d’entrée |
| --- | --- | --- |
| Présentation | React 19 et TypeScript permettent de partager les composants, l’état de session et le traitement des erreurs entre les pages. Vite assure le développement local et la compilation. | [Routes React](Front-end/src/App.tsx) · [Client HTTP](Front-end/src/api/client.ts) |
| Métier | NestJS 12 regroupe les contrôleurs, les services et les dépendances par domaine. La validation Zod et la garde d’authentification centralisent les contrôles communs. | [Modules](Back-end/src/app.module.ts) · [Service des fichiers](Back-end/src/files/files.service.ts) |
| Données | PostgreSQL 18 et Prisma 7 assurent les relations, contraintes et migrations des métadonnées. MinIO offre un stockage objet compatible S3 pour transférer les contenus sans les placer dans les tables SQL. | [Schéma Prisma](Back-end/prisma/schema.prisma) · [Stockage](Back-end/src/storage/storage.config.ts) |

Lors d’un dépôt, l’intercepteur écrit le fichier dans MinIO. Le service valide les champs du formulaire et crée la ligne `File` liée à `User`. En cas d’échec, il tente de supprimer l’objet. Lors du téléchargement, le serveur enregistre le résultat de la mise à disposition dans `DownloadHistory`. La suppression de la ligne `File` entraîne celle de l’historique associé. Les deux stockages n’ont pas de transaction commune.

**Limites du dépôt.** Un seul fichier de 1 Gio maximum (1 073 741 824 octets, affiché « 1 Go »). L’interface propose 1 ou 7 jours. L’API accepte les entiers de 1 à 7 et applique 7 jours par défaut. Le mot de passe du lien est facultatif et comporte de 6 à 128 caractères. Voir les [règles de dépôt](Back-end/src/files/upload-rules.ts).

## Contrat HTTP

En développement, [Swagger UI](http://localhost:3000/api) et [OpenAPI JSON](http://localhost:3000/api-json) décrivent neuf opérations. NestJS les sert directement sur le port 3000. Dans le navigateur, [Vite](Front-end/vite.config.ts) retire le préfixe `/api` avant de transmettre la requête. Ainsi `/api/files/mine` côté React devient `/files/mine` côté NestJS. Swagger est désactivé si `NODE_ENV=production`.

| Méthode et route NestJS | Accès | Données et réponse attendue |
| --- | --- | --- |
| `POST /auth/register` | Public | JSON `email`, `password`. Retour `201` avec `token` et `user`. Doublon `409`. |
| `POST /auth/login` | Public | Mêmes champs. Retour `200` avec `token` et `user` ou `401`. |
| `GET /auth/me` | JWT | `200` avec `id` et `email`. Sans session valide, `401`. |
| `GET /database-check` | Public | `200` avec `status`, `database`, `users` et `files`. Diagnostic de développement. |
| `POST /files` | JWT | `multipart/form-data` avec `file` obligatoire. `expiresInDays` et `password` sont facultatifs. Retour `201` avec `shareToken`, `shareUrl` et `expiresAt`. |
| `GET /files/mine` | JWT | `200` avec la liste du propriétaire, du plus récent au plus ancien. |
| `GET /files/share/{token}` | Lien | `200` avec nom, type, taille, échéance, `expired` et `requiresPassword`. Lien inconnu `404`. |
| `POST /files/share/{token}/download` | Lien | En-tête `x-file-password` si requis. Retour `200` avec le fichier en pièce jointe. Mot de passe refusé `401`, expiration `410` avant purge. |
| `DELETE /files/{id}` | JWT du propriétaire | `204` sans corps. Identifiant invalide, absent ou hors du compte `404`. Échec de suppression dans MinIO `503`. |

Les routes privées attendent `Authorization: Bearer <JWT>`. Un corps de requête invalide peut produire `400`. L’OpenAPI généré décrit principalement les réponses de succès. Le tableau complète ce contrat avec les erreurs métier observables dans les [contrôleurs](Back-end/src/files/files.controller.ts) et [tests HTTP](Back-end/test/api.files.spec.ts).

## Contrôles rapides

| Dossier | Commande | Vérification |
| --- | --- | --- |
| `Back-end` | `npm test` | Tests unitaires et HTTP |
| `Back-end` | `npm run test:e2e` | Refus d’accès à `GET /auth/me` sans JWT |
| `Front-end` | `npm run test:e2e` | Les deux suites Cypress. Libérer les ports 5173 et 4173 avant de lancer les tests. |
| Chacun des deux dossiers | `npm run lint` puis `npm run build` | Analyse statique et compilation |

## Usage de l’IA et vérification

L’IA a servi à proposer des scénarios de test, notamment des cas limites, et à réviser la documentation. Pour cette révision, les commandes ont été comparées aux scripts npm, les neuf opérations au contrat OpenAPI généré et les résultats de tests aux sorties de Jest et de GitHub Actions. [PERF.md](PERF.md) signale une divergence dans le compte rendu k6 qui reste à vérifier dans les données brutes.

Avant de retenir un scénario suggéré, identifier la règle métier, contrôler les données simulées et vérifier que le test échoue si la règle est enfreinte. Consigner dans la revue ce qui a été exécuté et les services réellement sollicités.

## Dépannage

| Symptôme | Vérification |
| --- | --- |
| Les données disparaissent ou aucune requête n’atteint NestJS | Vérifier le mode mock, redémarrer Vite avec `npm run dev:e2e` et chercher `/api/auth/me` dans l’onglet Réseau après connexion. |
| Le dépôt renvoie `401` | Se connecter à l’API réelle. L’écran de dépôt est accessible sans session, mais la route d’écriture est privée. |
| Le diagnostic est vert, le dépôt échoue | Vérifier l’état de MinIO, le bucket, les identifiants S3 et les journaux de `minio-init`. |
| Les tests Cypress passent, mais un transfert échoue | Le [workflow](.github/workflows/e2e.yml) valide Cypress. Exécuter également Jest, les builds et la recette avec les services réels. |

Les commandes détaillées, les résultats et les limites sont dans [TESTING.md](TESTING.md). Pour mesurer l’API locale sur le port 3100, suivre [PERF.md](PERF.md). Avant toute exposition publique, traiter les points de [SECURITY.md](SECURITY.md) et de [MAINTENANCE.md](MAINTENANCE.md).
