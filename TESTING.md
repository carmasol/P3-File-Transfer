# TESTING.md — Plan de tests DataShare

## 1. Objectif

Ce document décrit les vérifications à effectuer sur DataShare avant une livraison. Il couvre le back-end NestJS, l’interface React, les parcours de partage et les contrôles d’accessibilité. Il distingue les tests automatisés réellement configurés dans le dépôt des tests manuels à réaliser.

## 2. Périmètre et environnement

Le projet comprend :

- une API NestJS avec authentification JWT ;
- PostgreSQL et Prisma pour les comptes, fichiers et historiques ;
- MinIO, compatible S3, pour le stockage privé des fichiers ;
- une interface React avec un mode mock activé par défaut ;
- une purge planifiée des fichiers expirés, exécutée toutes les heures.

Pour lancer le back-end, le `package.json` demande Node.js **24.9 ou supérieur**. Les tests automatisés utilisent des doublures Prisma et un stockage en mémoire : ils ne nécessitent ni conteneur PostgreSQL ni MinIO. Les tests ne montent pas l’`AppModule` de production et n’envoient pas de télémétrie Observe.

## 3. Commandes disponibles

### Back-end

Depuis un terminal dans `Back-end` :

```powershell
npm ci
npm run lint
npm run build
npm test
npm run test:cov
npm run test:e2e
```

| Commande | Vérification |
| --- | --- |
| `npm run lint` | Analyse Oxlint avec vérification TypeScript. |
| `npm run build` | Compilation de l’application NestJS. |
| `npm test` | Tous les fichiers `*.spec.ts`, dont les tests unitaires et les tests HTTP de `test/api.*.spec.ts`. |
| `npm run test:cov` | Même suite Jest avec génération du rapport de couverture dans `Back-end/coverage/`. Aucun seuil de couverture n’est configuré dans le fichier Jest actuel. |
| `npm run test:e2e` | Suite séparée définie par `Back-end/test/jest-e2e.json`, qui sélectionne les fichiers `*.e2e-spec.ts` (actuellement le test de la route racine). |

Les tests HTTP de `test/api.auth.spec.ts` et `test/api.files.spec.ts` ont un nom en `.spec.ts` : ils sont donc lancés par `npm test`, pas par la configuration `npm run test:e2e` actuelle.

### Front-end

Depuis un terminal dans `Front-end` :

```powershell
npm ci
npm run lint
npm run build
```

La configuration actuelle du front-end ne définit pas de commande de test automatisé : son `package.json` ne contient ni script `test` / `test:e2e`, ni dépendance Cypress. Le dossier `Front-end/cypress` ne contient pas de suite exécutable dans l’état inspecté.

### Vérification manuelle du parcours complet

Pour vérifier l’échange réel entre l’interface et l’API :

1. Configurer `Back-end/.env` avec des paramètres de développement, puis démarrer PostgreSQL et MinIO avec `docker compose up -d` depuis `Back-end`.
2. Installer les dépendances, générer le client Prisma et appliquer les migrations :

   ```powershell
   cd Back-end
   npm ci
   npx prisma generate
   npx prisma migrate deploy
   npm run start:dev
   ```

3. Dans un second terminal, créer `Front-end/.env` avec `VITE_USE_MOCK=false`, puis lancer :

   ```powershell
   cd Front-end
   npm ci
   npm run dev
   ```

4. Créer un compte, se connecter, déposer un fichier de test, ouvrir le lien dans une fenêtre privée, télécharger le fichier et le supprimer depuis « Mes fichiers ».
5. Vérifier également l’accès public au diagnostic de base de données sur `http://localhost:3000/database-check`.

N’utilise que des fichiers et des secrets de test. Ne lance pas les essais de dépôt, de suppression ou de purge sur des données de production.

## 4. Cas de tests fonctionnels

| ID | Parcours / résultat attendu | Vérification prévue |
| --- | --- | --- |
| AUTH-01 | L’inscription valide crée un compte et renvoie un jeton. | Automatisée : service et route HTTP. |
| AUTH-02 | Une adresse e-mail mal formée ou un mot de passe d’inscription trop court est rejeté avec une erreur de validation. | Automatisée : schémas et route HTTP. |
| AUTH-03 | Une adresse déjà utilisée est rejetée avec le statut `409`. | Automatisée : service et route HTTP. |
| AUTH-04 | Des identifiants invalides ou un compte inexistant renvoient `401` sans révéler si l’adresse existe. | Automatisée : service et route HTTP. |
| AUTH-05 | `/auth/me` est inaccessible sans JWT et renvoie l’utilisateur avec un jeton valide. | Automatisée : route HTTP. |
| FILE-01 | Un dépôt sans fichier est refusé ; un dépôt valide renvoie un lien de partage et une expiration. | Automatisée : contrôleur et route HTTP. |
| FILE-02 | Un seul fichier peut être envoyé par requête et la limite de taille est de 1 Go. | À vérifier sur l’intercepteur HTTP et le parcours réel ; éviter de créer un fichier de 1 Go en test manuel si une vérification automatisée ciblée suffit. |
| FILE-03 | La durée par défaut vaut 7 jours ; les durées de 1 à 30 jours sont valides et les valeurs hors limites sont rejetées. | Automatisée : règles et service. |
| FILE-04 | Le mot de passe de partage est facultatif ; s’il est défini, il n’est jamais stocké en clair et sa longueur ne dépasse pas 128 caractères. | Automatisée : règles et service. |
| FILE-05 | Le propriétaire voit ses fichiers et peut les supprimer ; un autre compte ne peut ni les consulter dans son espace ni les supprimer. | Automatisée : service et routes HTTP. |
| SHARE-01 | Un jeton mal formé, forgé ou associé à un fichier supprimé est rejeté. | Automatisée : service et route HTTP. |
| SHARE-02 | Un lien valide affiche ses métadonnées ; un fichier expiré ne peut plus être téléchargé (`410`). | Automatisée : service et route HTTP. |
| SHARE-03 | Un mot de passe manquant ou incorrect empêche le téléchargement ; le bon mot de passe permet de récupérer le fichier. | Automatisée : service et route HTTP. |
| SHARE-04 | Le téléchargement est servi en pièce jointe avec `X-Content-Type-Options: nosniff`, puis l’historique est enregistré sans IP en clair. | Automatisée : service et route HTTP. |
| CLEAN-01 | La tâche planifiée supprime du stockage puis de la base les fichiers arrivés à expiration ; un échec de suppression est journalisé et retenté ultérieurement. | À compléter : le service de purge existe, mais aucun fichier de test dédié n’est présent actuellement. |
| UI-01 | L’interface montre clairement les erreurs de saisie, de connexion, de dépôt et de téléchargement, sans bloquer la navigation. | Contrôle manuel nécessaire en plus de lint et build. |

Les tests HTTP back-end assemblent les vrais contrôleurs, guards, pipes et intercepteurs avec Prisma simulé et un disque `InMemoryDisk`. Ils vérifient le contrat HTTP sans tester une vraie instance PostgreSQL ou MinIO.

## 5. Contrôles d’accessibilité et d’interface

Objectif du projet : **WCAG 2.2 niveau AA** et **RGAA 4.1**. Le lint et le build ne suffisent pas à démontrer la conformité complète : effectuer aussi les contrôles manuels ci-dessous, conformément à [`Front-end/ACCESSIBILITE.md`](Front-end/ACCESSIBILITE.md).

| Contrôle | Critère d’acceptation | Pages |
| --- | --- | --- |
| Navigation clavier | Toutes les actions sont accessibles au clavier, le focus est visible, l’ordre est logique et le lien « Aller au contenu » fonctionne. | `/`, `/login`, `/signup`, `/upload`, `/share/:token`, `/mes-fichiers` |
| Lecteur d’écran | Avec NVDA, les titres, libellés, erreurs, états de chargement, confirmations et contrôles sont annoncés correctement. | Toutes les pages ci-dessus |
| Zoom | À 200 %, le texte reste lisible et les actions essentielles ne sont pas masquées ou coupées. | Toutes les pages ci-dessus |
| Mouvement réduit | `prefers-reduced-motion` réduit ou supprime les animations non essentielles. | Navigation, menus et retours d’état |
| Contrastes | Vérifier les textes, composants, bordures et états de focus dans les outils de contraste du navigateur. | Toutes les pages ci-dessus |
| Responsive | Vérifier les largeurs mobile, tablette et bureau, le menu mobile, les formulaires et la page de téléchargement. | Toutes les pages ci-dessus |
| Erreurs et confirmations | Chaque erreur est compréhensible, associée au champ concerné et annoncée ; les succès de copie, dépôt et suppression sont perceptibles. | Inscription, connexion, dépôt, partage, espace personnel |

## 6. Définition de terminé

Une livraison peut être considérée prête lorsque :

- `npm run lint` et `npm run build` passent pour le back-end et le front-end ;
- `npm test` et `npm run test:e2e` passent côté back-end ;
- les parcours de dépôt, de lien protégé, d’expiration, de téléchargement et de suppression ont été vérifiés avec des données de test ;
- les contrôles clavier, NVDA, zoom 200 %, réduction des animations, contrastes et responsive ont été réalisés et leurs résultats consignés ;
- tout échec est associé à une étape reproductible, au résultat attendu, au résultat observé et à une capture ou un journal si utile.

## 7. Écarts connus à suivre

- Le workflow [`.github/workflows/e2e.yml`](.github/workflows/e2e.yml) appelle `npm run test:e2e:ci` dans `Front-end`, mais cette commande n’est pas déclarée dans `Front-end/package.json` dans l’état actuel du dépôt. Le job ne peut donc pas servir de preuve de tests E2E front tant que le workflow et les scripts/dépendances du front ne sont pas réalignés.
- Aucun test dédié n’est présent pour le service de purge planifiée des fichiers expirés.
- Les suites automatisées back-end simulent PostgreSQL et le stockage : prévoir un parcours manuel ou une suite d’intégration dédiée pour confirmer les migrations, les identifiants MinIO, la création du bucket et la purge réelle.

### Diagnostic : `Cannot find module '@nestjs/schedule'`

Le back-end importe `@nestjs/schedule` pour exécuter la purge planifiée. La dépendance est déclarée dans `Back-end/package.json`. Depuis `Back-end`, synchronise les dépendances avec le lockfile puis vérifie leur présence :

```powershell
npm ci
npm ls @nestjs/schedule
npm run build
```

Si l’erreur persiste, vérifie que le terminal est bien dans le dossier `Back-end`, que `package-lock.json` est à jour par rapport à `package.json`, et que l’installation des dépendances s’est terminée sans erreur.
