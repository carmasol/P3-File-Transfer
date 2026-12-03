
# DataShare — transfert de fichiers

DataShare est une application web de transfert et de partage temporaire de fichiers. Un utilisateur peut déposer un fichier, définir sa durée de disponibilité et, s’il le souhaite, le protéger par mot de passe. L’application génère ensuite un lien à transmettre au destinataire.

## Fonctionnalités

- Création de compte et connexion par adresse e-mail et mot de passe.
- Dépôt d’un fichier à la fois, jusqu’à **1 Go**.
- Durée de conservation configurable (par défaut : **7 jours**, maximum : **30 jours**).
- Protection facultative du lien par mot de passe.
- Page publique de partage et téléchargement du fichier.
- Espace personnel pour retrouver et supprimer ses fichiers.
- Journalisation des téléchargements avec adresse IP anonymisée.
- Mode de démonstration côté interface, avec données simulées en mémoire.

Les extensions exécutables interdites par l’interface incluent notamment `.exe`, `.bat`, `.cmd`, `.msi`, `.scr`, `.vbs`, `.ps1` et `.jar`.

## Technologies

- **Front-end :** React, TypeScript, Vite, React Router.
- **Back-end :** NestJS, TypeScript, Prisma 7.
- **Base de données :** PostgreSQL.
- **Stockage des fichiers :** MinIO, compatible avec l’API S3.
- **Validation :** Zod et Standard Schema.
- **Tests et qualité :** Jest, Supertest, Cypress et Oxlint.

## Prérequis

- Node.js **24.9 ou supérieur** et npm.
- Docker Desktop avec Docker Compose.
- Les dépendances du projet installées dans `Back-end` et `Front-end`.

## Installation et lancement

### 1. Configurer les variables du back-end

Dans un terminal PowerShell, place-toi dans `Back-end` et crée le fichier local `.env` à partir de ces paramètres. Remplace les valeurs d’exemple par des secrets locaux robustes :

```dotenv
DATABASE_URL="postgresql://datashare:change-me@localhost:5432/datashare_db?schema=public"
POSTGRES_PASSWORD="change-me"

MINIO_ROOT_USER="datashare-minio"
MINIO_ROOT_PASSWORD="change-me-too"
S3_ENDPOINT="http://localhost:9000"
S3_BUCKET="datashare-files"
S3_REGION="us-east-1"
AWS_ACCESS_KEY_ID="datashare-minio"
AWS_SECRET_ACCESS_KEY="change-me-too"

JWT_SECRET="replace-with-a-long-random-secret"
JWT_EXPIRES_IN="7d"
SHARE_SECRET="replace-with-another-long-random-secret"
APP_URL="http://localhost:5173"
PORT="3000"
```

Les identifiants `MINIO_ROOT_USER` / `MINIO_ROOT_PASSWORD` doivent correspondre à `AWS_ACCESS_KEY_ID` / `AWS_SECRET_ACCESS_KEY`. Utilise le même mot de passe PostgreSQL dans `POSTGRES_PASSWORD` et dans l’URL `DATABASE_URL`.

Ne publie jamais le fichier `.env` ni les secrets qu’il contient. Le dépôt ignore les fichiers `.env`.

### 2. Démarrer PostgreSQL et MinIO

Toujours depuis `Back-end` :

```powershell
docker compose up -d
```

Compose démarre PostgreSQL et MinIO, puis crée le bucket de stockage `datashare-files`. L’interface d’administration MinIO est disponible sur <http://localhost:9001>.

### 3. Installer et démarrer l’API

```powershell
cd Back-end
npm install
npx prisma generate
npx prisma migrate deploy
npm run start:dev
```

L’API écoute par défaut sur <http://localhost:3000>. Le point de contrôle de la base est disponible sur `/database-check`.

### 4. Démarrer l’interface

Dans un second terminal :

```powershell
cd Front-end
npm install
npm run dev
```

Vite affiche l’adresse locale de l’interface, généralement <http://localhost:5173>. En développement, le proxy Vite transmet les appels `/api` à l’API sur le port 3000.

Par défaut, le front-end utilise le **mode mock**. Pour utiliser le vrai back-end, crée `Front-end/.env` avec :

```dotenv
VITE_USE_MOCK=false
```

Redémarre ensuite le serveur Vite. Les comptes, fichiers et sessions du mode mock sont simulés en mémoire et ne sont pas conservés après rechargement.

## Variables d’environnement

| Variable | Rôle |
| --- | --- |
| `DATABASE_URL` | Connexion PostgreSQL utilisée par Prisma. |
| `POSTGRES_PASSWORD` | Mot de passe du conteneur PostgreSQL. |
| `MINIO_ROOT_USER`, `MINIO_ROOT_PASSWORD` | Identifiants du service MinIO. |
| `S3_ENDPOINT`, `S3_BUCKET`, `S3_REGION` | Configuration du stockage compatible S3. |
| `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` | Identifiants utilisés par l’API pour accéder au stockage. |
| `JWT_SECRET` | Clé de signature des jetons d’accès JWT. |
| `JWT_EXPIRES_IN` | Durée de validité du JWT (7 jours par défaut). |
| `SHARE_SECRET` | Clé de signature des liens de partage et d’anonymisation des IP. |
| `APP_URL` | URL de base utilisée pour construire les liens de partage (localhost:5173 par défaut). |
| `PORT` | Port HTTP de l’API (3000 par défaut). |
| `VITE_USE_MOCK` | Mettre à `false` pour connecter l’interface au back-end réel. |

## Routes principales de l’API

Les routes ci-dessous sont celles de l’API NestJS. Côté interface, les appels commencent par `/api` ; le proxy Vite retire ce préfixe avant de transmettre les requêtes à l’API.

| Méthode | Route | Accès | Description |
| --- | --- | --- | --- |
| `POST` | `/auth/register` | Public | Créer un compte. |
| `POST` | `/auth/login` | Public | Se connecter et obtenir un JWT. |
| `GET` | `/auth/me` | JWT requis | Récupérer l’utilisateur connecté. |
| `POST` | `/files` | JWT requis | Déposer un fichier (`multipart/form-data`, champ `file`, champs optionnels `password` et `expiresInDays`). |
| `GET` | `/files/mine` | JWT requis | Lister les fichiers du compte connecté. |
| `DELETE` | `/files/:id` | JWT requis | Supprimer un fichier de l’espace et du stockage. |
| `GET` | `/files/share/:token` | Public | Consulter les informations d’un partage. |
| `POST` | `/files/share/:token/download` | Public | Télécharger le fichier ; fournir `X-File-Password` si nécessaire. |

Les routes protégées attendent l’en-tête `Authorization: Bearer <jeton>`. Les liens de partage expirés ne permettent plus le téléchargement.

## Tests et qualité

### Back-end

Depuis `Back-end` :

```powershell
npm test                 # tests Jest
npm run test:unit        # tests unitaires
npm run test:e2e         # tests HTTP
npm run test:cov         # tests avec couverture
npm run lint             # Oxlint
npm run build            # compilation NestJS
```

Les tests du back-end utilisent des doublures pour Prisma et le stockage ; ils ne nécessitent donc pas de connexion réelle à PostgreSQL ou MinIO.

### Front-end

Depuis `Front-end` :

```powershell
npm run lint
npm run build
npm run test:e2e
```

La suite Cypress avec le serveur lancé automatiquement peut être exécutée avec `npm run test:e2e:ci`.

## Structure du dépôt

```text
.
├── Back-end/
│   ├── prisma/             # Schéma et migrations Prisma
│   ├── src/auth/           # Inscription, connexion et authentification JWT
│   ├── src/files/          # Dépôt, partage et téléchargement
│   ├── src/storage/        # Configuration du stockage S3/MinIO
│   └── compose.yaml        # PostgreSQL et MinIO
└── Front-end/
    ├── src/api/            # Client API et mode mock
    ├── src/components/     # Composants d’interface
    ├── src/context/        # État d’authentification
    └── src/pages/          # Accueil, connexion, dépôt, espace et partage
```

## Accessibilité

Le front-end vise les référentiels **WCAG 2.2 niveau AA** et **RGAA 4.1**. Les pratiques appliquées sont documentées dans [`Front-end/ACCESSIBILITE.md`](Front-end/ACCESSIBILITE.md).
=======
# DataShare — transfert de fichiers

DataShare est une application web de transfert et de partage temporaire de fichiers. Un utilisateur peut déposer un fichier, définir sa durée de disponibilité et, s’il le souhaite, le protéger par mot de passe. L’application génère ensuite un lien à transmettre au destinataire.

## Fonctionnalités

- Création de compte et connexion par adresse e-mail et mot de passe.
- Dépôt d’un fichier à la fois, jusqu’à **1 Go**.
- Durée de conservation configurable (par défaut : **7 jours**, maximum : **30 jours**).
- Protection facultative du lien par mot de passe.
- Page publique de partage et téléchargement du fichier.
- Espace personnel pour retrouver et supprimer ses fichiers.
- Journalisation des téléchargements avec adresse IP anonymisée.
- Mode de démonstration côté interface, avec données simulées en mémoire.

Les extensions exécutables interdites par l’interface incluent notamment `.exe`, `.bat`, `.cmd`, `.msi`, `.scr`, `.vbs`, `.ps1` et `.jar`.

## Technologies

- **Front-end :** React, TypeScript, Vite, React Router.
- **Back-end :** NestJS, TypeScript, Prisma 7.
- **Base de données :** PostgreSQL.
- **Stockage des fichiers :** MinIO, compatible avec l’API S3.
- **Validation :** Zod et Standard Schema.
- **Tests et qualité :** Jest, Supertest, Cypress et Oxlint.

## Prérequis

- Node.js **24.9 ou supérieur** et npm.
- Docker Desktop avec Docker Compose.
- Les dépendances du projet installées dans `Back-end` et `Front-end`.

## Installation et lancement

### 1. Configurer les variables du back-end

Dans un terminal PowerShell, place-toi dans `Back-end` et crée le fichier local `.env` à partir de ces paramètres. Remplace les valeurs d’exemple par des secrets locaux robustes :

```dotenv
DATABASE_URL="postgresql://datashare:change-me@localhost:5432/datashare_db?schema=public"
POSTGRES_PASSWORD="change-me"

MINIO_ROOT_USER="datashare-minio"
MINIO_ROOT_PASSWORD="change-me-too"
S3_ENDPOINT="http://localhost:9000"
S3_BUCKET="datashare-files"
S3_REGION="us-east-1"
AWS_ACCESS_KEY_ID="datashare-minio"
AWS_SECRET_ACCESS_KEY="change-me-too"

JWT_SECRET="replace-with-a-long-random-secret"
JWT_EXPIRES_IN="7d"
SHARE_SECRET="replace-with-another-long-random-secret"
APP_URL="http://localhost:5173"
PORT="3000"
```

Les identifiants `MINIO_ROOT_USER` / `MINIO_ROOT_PASSWORD` doivent correspondre à `AWS_ACCESS_KEY_ID` / `AWS_SECRET_ACCESS_KEY`. Utilise le même mot de passe PostgreSQL dans `POSTGRES_PASSWORD` et dans l’URL `DATABASE_URL`.

Ne publie jamais le fichier `.env` ni les secrets qu’il contient. Le dépôt ignore les fichiers `.env`.

### 2. Démarrer PostgreSQL et MinIO

Toujours depuis `Back-end` :

```powershell
docker compose up -d
```

Compose démarre PostgreSQL et MinIO, puis crée le bucket de stockage `datashare-files`. L’interface d’administration MinIO est disponible sur <http://localhost:9001>.

### 3. Installer et démarrer l’API

```powershell
cd Back-end
npm install
npx prisma generate
npx prisma migrate deploy
npm run start:dev
```

L’API écoute par défaut sur <http://localhost:3000>. Le point de contrôle de la base est disponible sur `/database-check`.

### 4. Démarrer l’interface

Dans un second terminal :

```powershell
cd Front-end
npm install
npm run dev
```

Vite affiche l’adresse locale de l’interface, généralement <http://localhost:5173>. En développement, le proxy Vite transmet les appels `/api` à l’API sur le port 3000.

Par défaut, le front-end utilise le **mode mock**. Pour utiliser le vrai back-end, crée `Front-end/.env` avec :

```dotenv
VITE_USE_MOCK=false
```

Redémarre ensuite le serveur Vite. Les comptes, fichiers et sessions du mode mock sont simulés en mémoire et ne sont pas conservés après rechargement.

## Variables d’environnement

| Variable | Rôle |
| --- | --- |
| `DATABASE_URL` | Connexion PostgreSQL utilisée par Prisma. |
| `POSTGRES_PASSWORD` | Mot de passe du conteneur PostgreSQL. |
| `MINIO_ROOT_USER`, `MINIO_ROOT_PASSWORD` | Identifiants du service MinIO. |
| `S3_ENDPOINT`, `S3_BUCKET`, `S3_REGION` | Configuration du stockage compatible S3. |
| `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` | Identifiants utilisés par l’API pour accéder au stockage. |
| `JWT_SECRET` | Clé de signature des jetons d’accès JWT. |
| `JWT_EXPIRES_IN` | Durée de validité du JWT (7 jours par défaut). |
| `SHARE_SECRET` | Clé de signature des liens de partage et d’anonymisation des IP. |
| `APP_URL` | URL de base utilisée pour construire les liens de partage (localhost:5173 par défaut). |
| `PORT` | Port HTTP de l’API (3000 par défaut). |
| `VITE_USE_MOCK` | Mettre à `false` pour connecter l’interface au back-end réel. |

## Routes principales de l’API

Les routes ci-dessous sont celles de l’API NestJS. Côté interface, les appels commencent par `/api` ; le proxy Vite retire ce préfixe avant de transmettre les requêtes à l’API.

| Méthode | Route | Accès | Description |
| --- | --- | --- | --- |
| `POST` | `/auth/register` | Public | Créer un compte. |
| `POST` | `/auth/login` | Public | Se connecter et obtenir un JWT. |
| `GET` | `/auth/me` | JWT requis | Récupérer l’utilisateur connecté. |
| `POST` | `/files` | JWT requis | Déposer un fichier (`multipart/form-data`, champ `file`, champs optionnels `password` et `expiresInDays`). |
| `GET` | `/files/mine` | JWT requis | Lister les fichiers du compte connecté. |
| `DELETE` | `/files/:id` | JWT requis | Supprimer un fichier de l’espace et du stockage. |
| `GET` | `/files/share/:token` | Public | Consulter les informations d’un partage. |
| `POST` | `/files/share/:token/download` | Public | Télécharger le fichier ; fournir `X-File-Password` si nécessaire. |

Les routes protégées attendent l’en-tête `Authorization: Bearer <jeton>`. Les liens de partage expirés ne permettent plus le téléchargement.

## Tests et qualité

### Back-end

Depuis `Back-end` :

```powershell
npm test                 # tests Jest
npm run test:unit        # tests unitaires
npm run test:e2e         # tests HTTP
npm run test:cov         # tests avec couverture
npm run lint             # Oxlint
npm run build            # compilation NestJS
```

Les tests du back-end utilisent des doublures pour Prisma et le stockage ; ils ne nécessitent donc pas de connexion réelle à PostgreSQL ou MinIO.

### Front-end

Depuis `Front-end` :

```powershell
npm run lint
npm run build
npm run test:e2e
```

La suite Cypress avec le serveur lancé automatiquement peut être exécutée avec `npm run test:e2e:ci`.

## Structure du dépôt

```text
.
├── Back-end/
│   ├── prisma/             # Schéma et migrations Prisma
│   ├── src/auth/           # Inscription, connexion et authentification JWT
│   ├── src/files/          # Dépôt, partage et téléchargement
│   ├── src/storage/        # Configuration du stockage S3/MinIO
│   └── compose.yaml        # PostgreSQL et MinIO
└── Front-end/
    ├── src/api/            # Client API et mode mock
    ├── src/components/     # Composants d’interface
    ├── src/context/        # État d’authentification
    └── src/pages/          # Accueil, connexion, dépôt, espace et partage
```

## Accessibilité

Le front-end vise les référentiels **WCAG 2.2 niveau AA** et **RGAA 4.1**. Les pratiques appliquées sont documentées dans [`Front-end/ACCESSIBILITE.md`](Front-end/ACCESSIBILITE.md).
>>>>>>> origin/feature/back
