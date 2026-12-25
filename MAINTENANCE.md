# DataShare · Maintenance et exploitation

[Installation](README.md) · [Recette](TESTING.md) · [Sécurité](SECURITY.md) · [Mesures de charge](PERF.md)

Ce guide s’applique au MVP [`adc84a8`](https://github.com/carmasol/P3-File-Transfer/commit/adc84a87b423e63ab51880b44fea9fcd5560f0bc) du 25 décembre 2026. Il décrit les opérations disponibles dans le dépôt et les procédures proposées pour préparer la production.

## Ce qui est automatisé

| Composant | Automatisation présente | Limite opérationnelle |
| --- | --- | --- |
| [Docker Compose](Back-end/compose.yaml) | PostgreSQL, MinIO, vérifications de santé et création initiale du bucket | React et NestJS démarrent séparément. Les volumes locaux n’apportent aucune sauvegarde externe. |
| [GitHub Actions](.github/workflows/e2e.yml) | Installation du front-end, Cypress sur Ubuntu, collecte des captures en cas d’échec | Le workflow ne lance ni Jest, ni k6, ni les builds de livraison. Aucun déploiement automatique n’est démontré. |
| [Purge NestJS](Back-end/src/files/files-cleanup.service.ts) | Une exécution par heure, avec protection contre les chevauchements dans le même processus | L’API doit fonctionner. Plusieurs instances nécessitent une coordination. |
| [Observe](Back-end/src/app.module.ts) | Module intégré à NestJS | La collecte dépend de la configuration. Vérifier la réception des données et les alertes dans chaque environnement. |

## Calendrier proposé

Les responsables ci-dessous désignent des rôles. Dans le MVP, une même personne peut en assurer plusieurs. Adapter les fréquences aux objectifs de disponibilité et de rétention retenus.

| Quand | Responsable | Action | Preuve à conserver |
| --- | --- | --- | --- |
| À chaque modification | Développement | Relire le diff, tester le comportement modifié, vérifier les secrets et la cohérence des cinq documents | Commit, commande et résultat |
| À chaque pull request | Relecture technique | Examiner migrations, permissions, dépendances et tests de non-régression. Contrôler le workflow et les tests hors CI. | Lien vers l’exécution et résultats locaux |
| Avant chaque livraison | Responsable de livraison | Rejouer la recette réelle et les scénarios de charge pertinents, sauvegarder, vérifier le retour arrière | Version, écarts acceptés et décision |
| Chaque jour en exploitation | Exploitation | Examiner erreurs, quotas, santé des services, retard de purge et dernière sauvegarde réussie | Tableau de suivi et incidents ouverts |
| Chaque semaine | Développement et exploitation | Examiner les alertes de dépendances, les temps de réponse et les objets incohérents | Actions classées par priorité |
| Chaque mois et avant une évolution majeure | Exploitation | Tester une restauration isolée et revoir les versions Node.js, PostgreSQL, MinIO et les images | Durée de reprise, pertes constatées et corrections |

## Installer et mettre à jour les dépendances

Depuis chacun des dossiers `Back-end` et `Front-end`, exécuter les commandes séparément dans une branche de travail. Utiliser Node.js 24.9 ou supérieur pour le serveur. Le workflow front-end utilise Node.js 22.

```powershell
npm ci
npm outdated
npm audit
npm audit --omit=dev
```

`npm ci` réinstalle les versions du verrou. `npm outdated` signale les versions disponibles. Les deux audits distinguent le périmètre complet de celui qui exclut les dépendances de développement. Pour chaque alerte, relever la dépendance directe ou transitive, la version, l’exposition réelle, le correctif et le test de non-régression. Garder les alertes non résolues dans le suivi avec une échéance.

Mettre à jour un groupe cohérent à la fois, inclure le `package-lock.json` associé et relire son diff. Pour Prisma, vérifier ensemble CLI, client et adaptateur PostgreSQL. Éviter les mises à niveau forcées sans revue. Remplacer les images MinIO étiquetées `latest` par des références validées et reproductibles avant production.

## Diagnostiquer une indisponibilité

Depuis `Back-end`, examiner d’abord l’état local. Ne partager les journaux qu’après suppression des données sensibles.

```powershell
docker compose ps -a
docker compose logs --tail 80 postgres minio minio-init
Invoke-RestMethod -Uri "http://localhost:3000/database-check"
npx prisma migrate status --config ./prisma7.config.ts
```

| Symptôme | Vérification | Action |
| --- | --- | --- |
| Interface disponible mais données incohérentes | Valeur de `VITE_USE_MOCK` au démarrage ou à la compilation, cible de `/api` | Relancer Vite ou reconstruire l’interface en mode réel. Vérifier le proxy. |
| L’API ne démarre pas | Port, variables requises, chaîne de connexion, état des migrations | Corriger la configuration de l’environnement puis redémarrer. Préserver les volumes existants. |
| Diagnostic PostgreSQL réussi mais transferts impossibles | État MinIO, port 9000, compte S3, bucket, espace disque | Vérifier le code de sortie de `minio-init` puis tester un petit transfert. |
| Suppression en `503` | Erreur du stockage avant suppression de la ligne | Rétablir le stockage puis réessayer avec le compte propriétaire. |
| Connexions lentes sous charge | CPU, mémoire, concurrence, opérations scrypt et attente PostgreSQL | Rejouer `load:auth` sur l’environnement dédié et comparer les métriques avant de modifier les limites. |
| CI rouge | Premier scénario en échec, commit, journaux et artefacts | Reproduire la suite concernée, corriger la cause et contrôler l’exécution du nouveau commit. |

Compose vérifie PostgreSQL avec `pg_isready` et MinIO avec `mc ready local`. Le service `minio-init` est ponctuel. `GET /database-check` effectue deux comptages et retourne un nom de base fixe. Pour la production, réserver cette route au réseau interne et prévoir des sondes distinctes pour le processus et sa capacité à servir les requêtes. La sonde de disponibilité doit contrôler les dépendances utiles sans exposer de compteurs.

## Surveiller la purge et les données

L’API refuse le téléchargement dès l’échéance. Le traitement horaire sélectionne les lignes dont `expiresAt` est passé, hors états `DELETED` et `FAILED`. Pour chacune, il supprime l’objet MinIO puis la ligne `File`. La relation `onDelete: Cascade` du [schéma Prisma](Back-end/prisma/schema.prisma) retire l’historique associé.

En cas d’erreur sur un fichier, le traitement continue avec les autres. Une ligne encore présente reste éligible au passage suivant. L’absence de message de suppression ne prouve pas qu’une tâche planifiée s’est exécutée sur un lot vide.

Pour contrôler le retard sans afficher de données personnelles, lancer cette requête en lecture seule sur la base de l’environnement concerné.

```sql
SELECT count(*) AS en_attente, min("expiresAt") AS premiere_echeance
FROM "File"
WHERE "expiresAt" <= now()
  AND status NOT IN ('DELETED', 'FAILED');
```

Si la plus ancienne échéance traverse plusieurs passages, vérifier le processus, les erreurs MinIO et PostgreSQL, puis rapprocher les clés de stockage et les lignes. Une écriture interrompue peut laisser un objet sans métadonnées. Une panne SQL après effacement peut laisser une ligne sans objet. Confirmer le propriétaire, l’état et l’échéance avant toute réparation. Ne jamais supprimer automatiquement tous les écarts détectés.

Les [six tests automatisés](Back-end/src/files/files-cleanup.service.spec.ts) valident la logique avec des doublures. Avant une exploitation multi-instance, choisir un ordonnanceur unique ou un verrou distribué, puis vérifier sur deux instances qu’un lot n’est traité qu’une fois.

## Réagir à un incident de sécurité

1. **Contenir.** Limiter l’accès au service concerné. Pour un lien divulgué, identifier le partage avec le propriétaire et interrompre l’accès selon la procédure autorisée.
2. **Conserver les preuves.** Noter le premier signal, l’heure, le commit et les opérations touchées. Restreindre l’accès aux journaux et retirer les données sensibles des extraits de travail.
3. **Corriger.** Révoquer les accès compromis, préparer la [rotation des secrets](SECURITY.md) et déployer la correction sur une cible de contrôle avant la reprise.
4. **Rétablir et vérifier.** Tester le refus de l’ancien accès, l’accès légitime et la cohérence des données. Consigner la cause, les personnes prévenues, la date de clôture et le test de non-régression.

## Sauvegarder et restaurer

Définir avec le responsable métier la perte de données maximale acceptable (RPO), le délai de reprise visé (RTO) et la durée de conservation des copies. Ces objectifs restent à fixer pour le MVP.

1. **Préparer un point cohérent.** Identifier le commit, les migrations appliquées et les versions des services. Pour une sauvegarde simple, suspendre les écritures et la purge pendant la capture des deux stockages.
2. **Sauvegarder PostgreSQL et MinIO.** Réaliser une sauvegarde PostgreSQL adaptée au volume, par exemple `pg_dump` au format personnalisé, et copier les objets du bucket avec leurs clés et métadonnées. Préserver la configuration et les versions des secrets dans un coffre distinct. Chiffrer les copies et contrôler leur accès.
3. **Vérifier sur une cible isolée.** Restaurer dans une base vide et un bucket privé distinct. Désactiver les accès publics et les tâches planifiées pendant les contrôles. Vérifier la cohérence entre `File.storageKey` et les objets, puis comparer les empreintes d’un échantillon de fichiers.
4. **Respecter les suppressions.** Réconcilier les suppressions postérieures à la sauvegarde, retirer les fichiers expirés et vérifier les autorisations avant de rouvrir les accès. Vérifier la clé de partage utilisée lors de la restauration.
5. **Prouver la reprise.** Tester connexion, dépôt, téléchargement et suppression. Consigner la date du dernier état cohérent restauré, la durée de l’exercice et les écarts aux objectifs.

`docker compose down -v` supprime les volumes du projet. Réserver cette opération aux environnements jetables explicitement identifiés. Le script `load:seed` réinitialise également les données de charge. Voir les [précautions k6](PERF.md).

## Préparer une livraison et un retour arrière

### Avant le déploiement

- Vérifier `git status` et `git diff --check`. Pour les fichiers déjà indexés, utiliser `git diff --cached --check`. Vérifier qu’aucun secret ou marqueur de fusion n’est ajouté.
- Relire les scripts, les migrations et toute documentation assistée par IA en comparant chaque affirmation aux sources. Tester les commandes sur une copie de travail et noter les limites des mesures.
- Exécuter le [plan de tests](TESTING.md), construire l’interface avec `VITE_USE_MOCK=false` et vérifier le routage de `/share/<jeton>` à l’ouverture directe.
- Revoir les [conditions de sécurité](SECURITY.md), sauvegarder les deux stockages et conserver la version précédente déployable. Prévoir des migrations compatibles avec cette version pendant la transition.

### Migrations et mise en service

Depuis `Back-end`, préparer le client et compiler. La variable `DATABASE_URL` doit correspondre à la cible vérifiée.

```powershell
npx prisma validate --config ./prisma7.config.ts
npx prisma generate --config ./prisma7.config.ts
npm run build
```

Appliquer les migrations relues une seule fois par environnement, d’abord en préproduction. Examiner les migrations en attente et les changements destructifs avant toute exécution. Ne pas employer `migrate dev` ou `migrate reset` pour livrer.

```powershell
npx prisma migrate deploy --config ./prisma7.config.ts
npx prisma migrate status --config ./prisma7.config.ts
$env:NODE_ENV = "production"
npm run start:prod
```

Configurer le serveur web pour servir `Front-end/dist/`, renvoyer les routes React vers `index.html` et transmettre `/api/*` à NestJS en retirant le préfixe. Activer HTTPS et ajuster les limites et délais du proxy au multipart. Vérifier `APP_URL`, les ports privés et l’absence de Swagger public. Le proxy de développement Vite ne fait pas partie du build.

### Contrôle et décision de repli

Après bascule, vérifier les routes privées, le refus intercompte, un transfert de bout en bout et la suppression. Comparer les erreurs HTTP, le p95 par route, les ressources et le retard de purge à la référence de préproduction.

Si une régression critique apparaît, limiter le trafic concerné et suspendre les écritures à risque. Revenir aux artefacts applicatifs précédents si le schéma le permet. Sinon, évaluer une correction de migration ou une restauration coordonnée en tenant compte des écritures récentes. Un retour au commit précédent ne défait pas les changements SQL. Rejouer la recette et documenter la cause, l’impact, les actions et le test ajouté.

**Références** · [Sauvegarde et restauration PostgreSQL 18](https://www.postgresql.org/docs/18/backup.html) · [Commandes Prisma](https://www.prisma.io/docs/orm/reference/prisma-cli-reference) · [Installation npm ci](https://docs.npmjs.com/cli/v11/commands/npm-ci/)
