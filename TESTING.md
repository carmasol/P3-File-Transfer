# DataShare · Tests et recette

[Installation](README.md) · [Sécurité](SECURITY.md) · [Performance](PERF.md) · [Maintenance](MAINTENANCE.md)

## Bilan du 25 décembre 2026

Référence du code contrôlé · [`adc84a8`](https://github.com/carmasol/P3-File-Transfer/commit/adc84a87b423e63ab51880b44fea9fcd5560f0bc). Le tableau distingue les exécutions locales des résultats enregistrés dans GitHub Actions.

| Vérification | Résultat | Ce que couvre la preuve |
| --- | --- | --- |
| Jest principal, local | **144/144** dans **18 suites** | Tests unitaires et HTTP, dont authentification, autorisation, partage, nettoyage et gestion des erreurs |
| Jest E2E NestJS, local | **1/1** | `GET /auth/me` sans jeton renvoie `401` après démarrage de `AppModule` |
| Cypress, appels interceptés | **94/94** dans 10 fichiers | Interface React avec `cy.intercept`, port 5173 |
| Cypress, mode mock | **25/25** dans 4 fichiers | Données en mémoire, port 4173, dont « Mes fichiers » avec trois lignes |
| Compilation et lint, local | Réussis dans les deux dossiers | Serveur compilé et interface construite avec `VITE_USE_MOCK=false` |
| PostgreSQL isolé, local | Deux migrations appliquées, schéma à jour | Contrôle HTTP de l’API compilée décrit ci-dessous |
| k6, compte rendu local | Six scénarios, 18 884 requêtes rapportées | Débits, seuils et limites des preuves dans [PERF.md](PERF.md) |

Les **119 tests Cypress** ont réussi dans [GitHub Actions, exécution nº 14](https://github.com/carmasol/P3-File-Transfer/actions/runs/51835724102). Les totaux Jest et Cypress comptent des scénarios qui peuvent vérifier une même règle à plusieurs niveaux.

## Choisir la bonne commande

Démarrer depuis le dossier indiqué, après installation des dépendances avec `npm ci`. Pour obtenir la liste des scripts disponibles dans ce dossier, utiliser `npm run`.

### Back-end · Jest et Supertest

```powershell
Set-Location Back-end
npm run lint
npm run build
npm test -- --runInBand
npm run test:e2e -- --runInBand
npm run test:cov -- --runInBand
```

| Commande | Sélection et objectif |
| --- | --- |
| `npm test` | [jest.config.ts](Back-end/jest.config.ts) sélectionne les fichiers `*.spec.ts`. Le périmètre comprend les services et les tests HTTP de `test/api.*.spec.ts`. Voir les [tests de comptes](Back-end/test/api.auth.spec.ts) et [tests de fichiers](Back-end/test/api.files.spec.ts). |
| `npm run test:e2e` | [jest-e2e.json](Back-end/test/jest-e2e.json) sélectionne uniquement les fichiers `*.e2e-spec.ts`. [Le scénario actuel](Back-end/test/app.e2e-spec.ts) utilise Supertest sur l’application NestJS initialisée. |
| `npm run test:cov` | Relance la suite principale en mesurant la couverture. Les 144 tests sont les mêmes que ceux de `npm test`. |

L’option `--runInBand` exécute les suites en série. Elle facilite la lecture des erreurs. Pour isoler la purge depuis `Back-end`, lancer `npm test -- --runInBand --runTestsByPath src/files/files-cleanup.service.spec.ts`.

**Correction du démarrage E2E.** Jest cherchait notamment `./internal/class.js` dans les sources TypeScript du client Prisma. `moduleNameMapper` retire le suffixe `.js` des imports relatifs concernés. `setupFiles` charge ensuite [les variables de test](Back-end/test/setup-env.ts), dont `JWT_SECRET`, avant l’initialisation de NestJS. Le scénario vérifie à présent une route protégée. L’ancienne réponse d’accueil `Hello World!` a été retirée.

Les valeurs de test ne remplacent pas les variables déjà présentes dans le terminal. Utiliser une session isolée sans secrets d’exploitation. Pour les tests HTTP de la suite principale, [le module de test](Back-end/test/helpers/testing-module.ts) conserve contrôleurs, gardes, validation et intercepteurs, avec Prisma simulé et `InMemoryDisk`. Le test E2E sans JWT s’arrête au refus d’accès. Ces résultats ne suffisent donc pas à valider un transfert réel.

### Front-end · Cypress et axe-core

Depuis la racine dans un autre terminal, arrêter les serveurs Vite déjà lancés sur 5173 ou 4173. Les commandes de test démarrent elles-mêmes Vite sur des ports fixes.

```powershell
Set-Location Front-end
npm run lint
$env:VITE_USE_MOCK = "false"
npm run build
npm run test:e2e
```

| Commande dans `Front-end` | Périmètre |
| --- | --- |
| `npm run test:e2e:api` | Parcours avec réponses HTTP interceptées. Le mock interne est désactivé, mais les appels sont simulés par Cypress. |
| `npm run test:e2e:mock` | `a11y.cy.ts`, `auth.cy.ts`, `files.cy.ts` et `share.cy.ts` avec le mock interne. |
| `npm run test:e2e` | Exécute la suite interceptée puis, si elle réussit, la suite mock. |
| `npm run test:e2e:ci` | Alias utilisé par GitHub Actions pour ces deux suites. |
| `npm run test:e2e:a11y` | Uniquement `06-navigation-a11y.cy.ts`. Relancer aussi la suite mock pour les badges de statut. |
| `npm run test:e2e:coverage` | Active l’instrumentation Istanbul sur la suite interceptée. Consulter `Front-end/coverage/` après génération. |

En cas d’erreur de démarrage du binaire Cypress, exécuter `npx cypress install` puis `npx cypress verify`. Vérifier également les ports et la [sélection des fichiers](Front-end/cypress.config.ts).

### Cas de régression corrigé · contraste du badge « Valide »

L’[exécution nº 13](https://github.com/carmasol/P3-File-Transfer/actions/runs/51828301068) échouait sur l’espace privé. Le [scénario intercepté](Front-end/cypress/e2e/06-navigation-a11y.cy.ts) affichait une liste vide. Le [scénario mock](Front-end/cypress/e2e/a11y.cy.ts) affichait trois fichiers et déclenchait le contrôle `cy.checkA11y()` sur leurs badges.

Le [changement de couleur](https://github.com/carmasol/P3-File-Transfer/commit/adc84a87b423e63ab51880b44fea9fcd5560f0bc) remplace `#2e7d4f` par `#266b43` sur le fond `#e3f4ea`. Le contraste calculé passe d’environ **4,42:1 à 5,63:1**, au-dessus du [minimum de 4,5:1 pour ce texte](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html). L’exécution nº 14 confirme la correction sans désactiver la règle.

Compléter les contrôles automatiques par une navigation clavier, la vérification du focus, des annonces d’erreur au lecteur d’écran, du zoom à 200 % et de l’affichage mobile. Les tests automatisés seuls ne certifient pas la conformité WCAG ou RGAA. Voir les [pratiques d’accessibilité](Front-end/ACCESSIBILITE.md).

## Couverture de code

Résultats de `npm run test:cov -- --runInBand --coverageReporters=text-summary` sur le back-end, sous Node.js 24.24.0.

| Indicateur | Éléments exécutés | Couverture |
| --- | ---: | ---: |
| Lignes | 296 / 296 | 100 % |
| Instructions | 315 / 315 | 100 % |
| Fonctions | 55 / 55 | 100 % |
| Branches conditionnelles | 167 / 197 | 84,77 % |

Il reste **30 branches** non exercées. La configuration exclut le code généré, `main.ts`, les modules et les fichiers de tests de la collecte. Aucun seuil bloquant de couverture n’est configuré dans Jest. Pour préparer les prochains cas, ouvrir le rapport HTML produit par la commande de couverture standard dans `Back-end/coverage/`.

La dernière CI Cypress indique une couverture inconnue. **119/119 est un nombre de tests réussis.** La couverture des sources React reste à mesurer avec la commande dédiée et son [périmètre Istanbul](Front-end/.nycrc.json).

## Recette avec les services réels

Le contrôle local sur la version documentée a démarré NestJS compilé et PostgreSQL dans une base isolée. Il a vérifié le contrat OpenAPI de neuf opérations, l’inscription `201`, le doublon `409`, la connexion `200`, `/auth/me` avec et sans jeton, la liste `200`, le dépôt sans session `401`, la suppression d’un identifiant absent `404` et le diagnostic `200`. Ce contrôle n’a pas exercé MinIO.

Pour vérifier l’ensemble du parcours, suivre le [démarrage réel](README.md), utiliser deux comptes de test A et B et un petit fichier sans données personnelles. Contrôler dans le navigateur les requêtes vers `/api/` et côté serveur les réponses correspondantes.

| Cas | Action | Critère d’acceptation |
| --- | --- | --- |
| Identité | Inscrire A, se connecter, recharger puis se déconnecter | Session retrouvée avec JWT valide. Sans jeton, `GET /auth/me` renvoie `401`. |
| Dépôt | Avec A, déposer un fichier protégé pour un jour | `201`, lien utilisable, ligne `File` liée à A, objet présent dans MinIO. |
| Validation | Soumettre une durée de 8 jours à l’API, puis un nom d’extension refusée | `400`. Vérifier qu’aucun nouvel objet inutile ne persiste. |
| Propriété | Avec B, lister ses fichiers puis demander la suppression de celui de A | Le fichier de A est absent de la liste de B. `404` à la suppression, fichier toujours disponible pour A. |
| Partage | Ouvrir le lien sans session, essayer un mot de passe erroné puis le bon | `401` puis `200`. Comparer les empreintes des fichiers avec `Get-FileHash`. |
| Suppression | Avec A, supprimer le fichier puis rouvrir le lien | `204`, puis `404`. Vérifier le retrait de l’objet et de la ligne, ainsi que la suppression en cascade de l’historique. |
| Expiration | Sur une donnée de test arrivée à échéance, vérifier avant et après purge | Avant purge, `expired=true` et téléchargement `410`. Après purge, `404` et objet absent. |

Les [six tests de purge](Back-end/src/files/files-cleanup.service.spec.ts) couvrent le lot vide, l’ordre des suppressions, un échec du stockage, le chevauchement, la libération du verrou et le déclenchement planifié. Le passage horaire en environnement réel reste un contrôle d’exploitation.

## Décider d’une livraison

Le [workflow E2E](.github/workflows/e2e.yml) utilise Ubuntu et Node.js 22 pour le front-end lors d’un push sur `main` ou `master` et des événements de pull request configurés. En cas d’échec, consulter le premier test en erreur et les captures de `cypress-artifacts`, conservées sept jours si publiées. Jest, les builds, le lint et k6 restent à lancer séparément.

Avant livraison, conserver le commit, les versions, les commandes, les résultats et les limites de chaque essai. En cas de dépôt sans session, contrôler également que le message affiché est compréhensible en français et invite à se connecter. Une réponse brute `Unauthorized` reste à traiter côté interface si elle apparaît. Pour tout échec, noter le scénario minimal, le résultat attendu, le résultat obtenu et la preuve après correction. Retirer les jetons, liens privés et identifiants des captures. Terminer par la recette réelle et les [contrôles de mise en production](MAINTENANCE.md).
