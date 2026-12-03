# MAINTENANCE.md — Exploitation et maintenance DataShare

## 1. Objet

Ce guide décrit les opérations courantes pour maintenir DataShare : mise à jour des dépendances, migrations PostgreSQL, sauvegardes, surveillance, purge des fichiers expirés et préparation d’une livraison.

Il s’applique au dépôt comprenant `Back-end` (NestJS, Prisma, PostgreSQL, MinIO) et `Front-end` (React, Vite). Les procédures de sécurité et de test détaillées sont dans [`SECURITY.md`](SECURITY.md) et [`TESTING.md`](TESTING.md) ; les mesures de capacité sont dans [`PERF.md`](PERF.md).

> Les commandes ci-dessous supposent un environnement local ou de préproduction. Ne les exécute pas contre une production sans validation, sauvegarde vérifiée et fenêtre de maintenance appropriée.

## 2. Principes de maintenance

- Conserver `package-lock.json` comme référence et utiliser `npm ci` pour les installations reproductibles.
- Relire les changements de dépendances, migrations et fichiers Compose avant de les fusionner.
- Ne pas committer de secrets, `.env`, dumps de base, fichiers utilisateurs ou exports Observe.
- Garder PostgreSQL et MinIO privés ; ne pas exposer leur console ou leurs ports au réseau public.
- Vérifier que le mode mock du front-end est désactivé dans chaque build destiné à un environnement réel (`VITE_USE_MOCK=false`).
- Garder les documents (`README.md`, `SECURITY.md`, `TESTING.md`, `PERF.md`) cohérents avec les limites et scripts réellement présents dans le code.

## 3. Rythme des opérations

| Fréquence | Opération |
| --- | --- |
| À chaque modification | Examiner le diff et `git status`, relire les changements de configuration, puis exécuter les contrôles du [`TESTING.md`](TESTING.md) adaptés aux fichiers modifiés. |
| À chaque pull request | Vérifier le lint et le build front/back, les tests back-end concernés, les migrations incluses et les secrets accidentellement ajoutés. |
| Avant chaque livraison | Créer une sauvegarde vérifiée, confirmer les variables d’environnement, appliquer les migrations en préproduction, vérifier dépôt/téléchargement/suppression, surveiller les logs et réconcilier la documentation. |
| Chaque semaine en exploitation | Vérifier santé des services, erreurs de l’API, stockage utilisé, échecs de purge et disponibilité des sauvegardes. Adapter la fréquence aux besoins de service. |
| Chaque mois et avant une mise à niveau majeure | Examiner les dépendances, versions des images Docker, espace disque, rétention des sauvegardes et procédure de restauration. Effectuer un test de restauration en environnement isolé. |

Ces fréquences sont un point de départ pour le projet ; elles doivent être adaptées au niveau de service et à la durée de conservation des données.

## 4. Installation reproductible et mises à jour

Pour remettre les dépendances d’un dossier en cohérence avec son lockfile :

```powershell
cd Back-end
npm ci
```

Puis, dans un autre terminal ou après être revenu à la racine :

```powershell
cd Front-end
npm ci
```

Pour examiner les mises à jour candidates, depuis chaque dossier :

```powershell
npm outdated
npm audit
```

Les rapports d’audit sont à examiner avant toute mise à jour automatique. Pour une mise à jour : modifier les dépendances nécessaires, mettre à jour le lockfile avec npm, relire le diff, puis exécuter lint, build et tests conformément à [`TESTING.md`](TESTING.md). Éviter les mises à jour globales sans examen des changements majeurs et de leurs notes de version.

Le back-end déclare Node.js **24.9 ou supérieur** dans son `package.json`. Respecter cette contrainte pour son installation, sa compilation et son exécution.

## 5. Base de données et migrations Prisma

### Développer une migration

Après une modification de `Back-end/prisma/schema.prisma`, depuis `Back-end` :

```powershell
npx prisma generate
npx prisma migrate dev --name description_courte
```

Relire les fichiers générés dans `prisma/migrations/`, vérifier que la migration ne supprime pas ou ne transforme pas les données sans intention, puis tester le démarrage et les parcours concernés.

### Déployer les migrations

En préproduction ou production, après sauvegarde et revue de la migration :

```powershell
cd Back-end
npx prisma migrate deploy
npx prisma generate
npm run build
```

Planifier une migration incompatible avec le code en plusieurs versions, afin que l’application puisse fonctionner pendant le déploiement. Ne pas utiliser `prisma migrate reset` sur une base contenant des données à conserver.

### Diagnostic

- Vérifier la connexion PostgreSQL et les journaux du conteneur.
- Le endpoint `/database-check` confirme la connexion mais renvoie aussi le nombre de comptes et de fichiers ; ne pas l’exposer publiquement sans avoir réduit ces informations.
- Si le client Prisma généré ne correspond plus au schéma, relancer `npx prisma generate` depuis `Back-end`.
- Avant une migration en production, confirmer la sauvegarde et la possibilité de restauration ; une migration peut nécessiter un plan de retour arrière spécifique.

## 6. PostgreSQL, MinIO et sauvegardes

Le fichier `Back-end/compose.yaml` fournit PostgreSQL et MinIO pour le développement local. Il utilise des volumes Docker nommés `postgres_data` et `minio_data`, des identifiants fournis par `.env` et des images avec des tags mobiles (`postgres:18`, `minio/minio:latest`, `minio/mc:latest`). Ne considère pas le Compose local comme une stratégie de sauvegarde ou de haute disponibilité de production.

### Politique de sauvegarde à définir pour l’environnement hébergé

Sauvegarder de manière coordonnée :

1. PostgreSQL (comptes, métadonnées des fichiers, liens/hachages et historiques) ;
2. le stockage MinIO des objets ;
3. les éléments nécessaires à la restauration des secrets et de la configuration, conservés séparément et de façon sécurisée.

Définir et documenter une fréquence, une rétention, un chiffrement et un emplacement de sauvegarde hors de l’instance principale. Les sauvegardes de la base et des objets doivent être cohérentes entre elles ; restaurer une base sans les objets correspondants, ou l’inverse, peut rendre des liens inutilisables.

Après chaque sauvegarde importante : vérifier qu’elle est lisible. Au moins une fois par mois et avant une migration risquée, réaliser une restauration dans un environnement isolé, puis vérifier connexion, liste des fichiers, téléchargement et purge. Consigner date, durée, résultat et personne responsable. Ne jamais tester une restauration sur la base de production.

### Local uniquement

Démarrer les services de développement depuis `Back-end` avec :

```powershell
docker compose up -d
```

État des services :

```powershell
docker compose ps
docker compose logs --tail 100 postgres minio
```

Les commandes ci-dessus ne réalisent pas de sauvegarde. Avant toute suppression de volumes ou réinitialisation Docker, vérifier que les données ne sont pas à conserver. Ne pas supprimer `postgres_data` ou `minio_data` pour résoudre un problème de démarrage sans avoir d’abord vérifié et sauvegardé leur contenu utile.

## 7. Rétention et purge des fichiers

La règle présente dans le code limite la durée de partage à **7 jours** (valeur par défaut et maximum actuels). L’API refuse le téléchargement lorsque `expiresAt` est dépassé. La tâche de `FilesCleanupService` s’exécute toutes les heures : elle supprime l’objet MinIO puis la ligne `File` ; l’historique associé est supprimé en cascade.

À surveiller :

- les messages de purge réussie ou échouée dans les logs ;
- l’évolution du volume de fichiers expirés et l’espace MinIO consommé ;
- la cohérence entre lignes PostgreSQL et objets MinIO après une erreur ;
- les échecs répétés, qui seront réessayés au passage horaire suivant.

Aucun tableau de bord de purge dédié ni test automatisé spécifique à cette tâche n’est actuellement identifié dans le dépôt. Prévoir une vérification manuelle en préproduction jusqu’à l’ajout de ces moyens de contrôle.

## 8. Logs, métriques et disponibilité

Le module NestJS Observe est intégré au back-end. Si Observe est utilisé dans l’environnement, fournir `OBSERVE_APP_KEY` et `OBSERVE_APP_SECRET` dans le gestionnaire de secrets de la plateforme ; ne jamais publier ces valeurs.

Surveiller au minimum :

- disponibilité et temps de réponse de l’API ;
- erreurs HTTP `5xx` et erreurs Prisma/MinIO ;
- CPU, mémoire, redémarrages et espace disque des services ;
- connexions et espace PostgreSQL ;
- taille du bucket et taux d’échec des transferts ;
- durée et résultat de la purge horaire.

Ne pas enregistrer de JWT, mot de passe, contenu de fichier, clé S3 ou URL de partage complète. Restreindre l’accès aux journaux et appliquer une durée de rétention adaptée.

## 9. Préparation d’une livraison

Depuis chaque dossier du projet, effectuer les contrôles définis dans [`TESTING.md`](TESTING.md) :

```powershell
# Back-end
cd Back-end
npm run lint
npm run build
npm test
npm run test:e2e

# Front-end, dans un nouveau terminal
cd Front-end
npm run lint
npm run build
```

Avant de créer une version ou de fusionner :

- vérifier `git status` et `git diff --check` ;
- rechercher les marqueurs de conflit (`<<<<<<<`, `=======`, `>>>>>>>`) et résoudre tout conflit ;
- vérifier qu’aucun `.env`, dump, fichier d’utilisateur ou secret n’est inclus ;
- vérifier les migrations, les variables de production, le mode mock et la version de Node ;
- faire une sauvegarde et confirmer la restauration prévue ;
- tester les principaux parcours après déploiement et surveiller les journaux.

Le workflow [`.github/workflows/e2e.yml`](.github/workflows/e2e.yml) doit être contrôlé avant de s’appuyer sur lui : dans l’état du dépôt examiné, il appelle `npm run test:e2e:ci`, commande absente de `Front-end/package.json`.

## 10. Procédure en cas d’incident

1. Relever l’heure, le commit déployé, l’environnement et les symptômes sans copier de données sensibles dans un ticket public.
2. Consulter les logs et métriques de l’API, PostgreSQL et MinIO ; vérifier les événements de purge et l’espace disponible.
3. Limiter l’impact : isoler le service concerné ou désactiver temporairement le parcours affecté selon la procédure de déploiement.
4. Ne pas supprimer les volumes, bases ou objets pendant le diagnostic.
5. Restaurer depuis une sauvegarde validée si nécessaire, après décision documentée et dans l’environnement ciblé.
6. Après rétablissement, vérifier les parcours, comparer l’état des métadonnées et objets, consigner la cause et créer une action corrective.
7. Pour une vulnérabilité, appliquer la procédure privée de [`SECURITY.md`](SECURITY.md).

## 11. Historique de maintenance

| Date | Version / commit | Opération | Résultat | Responsable / suivi |
| --- | --- | --- | --- | --- |
| À compléter | — | — | — | — |
