# PERF.md — Plan de performance DataShare

> **État :** plan de mesure et objectifs initiaux. Aucun résultat de benchmark ni budget chiffré existant n’a été trouvé dans le dépôt lors de la rédaction. Les seuils proposés ci-dessous restent à confirmer après une première mesure sur l’environnement cible ; ils ne signifient pas que ces niveaux sont déjà atteints.

## 1. Objectifs

Mesurer le temps de réponse de l’API, la capacité à téléverser et télécharger des fichiers, la consommation de ressources et la rapidité de l’interface. Les mesures doivent permettre de comparer les versions dans des conditions reproductibles et de repérer les régressions avant livraison.

## 2. Éléments du projet qui influencent les performances

- Le back-end NestJS utilise Prisma et PostgreSQL.
- Les fichiers sont envoyés vers MinIO via `uploadToDisk` et renvoyés au téléchargement via `serveFile`. Le code utilise un flux de stockage plutôt qu’un chargement volontaire du fichier complet en mémoire ; la consommation réelle doit quand même être mesurée avec le stockage et le proxy de déploiement.
- La taille maximale d’un dépôt est de **1 Go**, avec un seul fichier par requête.
- `GET /files/mine` récupère toute la liste du compte en une seule requête, puis la trie par date. Le schéma indexe `userId`, mais ne définit pas d’index composé `userId` + `uploadedAt` ni de pagination.
- La purge horaire charge les fichiers expirés puis les traite séquentiellement. Un grand retard de purge peut augmenter sa durée et les appels vers MinIO.
- L’interface est une application React/Vite. Aucun budget de taille de bundle, script Lighthouse ou test de performance front-end n’est configuré dans les scripts actuels.
- Le mode mock est actif par défaut dans le front-end ; les mesures de bout en bout doivent être faites avec `VITE_USE_MOCK=false` pour mesurer l’API réelle.

## 3. Environnement de mesure

Effectuer les mesures sur un environnement de développement dédié ou de préproduction, jamais en générant de la charge sur la production.

Consigner avant chaque campagne :

- commit testé et date ;
- version de Node.js, npm, PostgreSQL, Prisma et MinIO ;
- configuration CPU, mémoire, stockage et réseau de la machine ;
- mode de déploiement (local, conteneurs, hébergement) et nombre d’instances ;
- nombre et taille des enregistrements de test ;
- état du cache et présence éventuelle d’autres processus ;
- outil, version, paramètres et durée de la campagne.

Démarrer PostgreSQL et MinIO selon les instructions du [`README.md`](README.md), puis lancer l’API et le front-end avec `VITE_USE_MOCK=false`. Utiliser des comptes, fichiers et mots de passe jetables. Nettoyer les données créées après chaque campagne.

### Outil de charge

Aucun outil de charge ni script de benchmark n’est actuellement inclus dans les `package.json`. Pour une campagne HTTP, utiliser un générateur de charge installé hors des dépendances du projet, par exemple [k6](https://grafana.com/docs/k6/latest/). Garder le script, sa configuration et son résultat associés au commit évalué ; ne pas ajouter de dépendance de charge à l’application sans besoin validé.

## 4. Scénarios de mesure

| Scénario | Parcours | Mesures à recueillir |
| --- | --- | --- |
| API de lecture | `GET /files/mine` avec JWT valide et un jeu de données contrôlé | médiane, p95, p99, débit, erreurs HTTP, durée SQL, mémoire Node et volume de lignes retournées |
| Authentification | `POST /auth/login` avec compte de test | médiane, p95, p99, taux d’erreur et CPU ; le hachage du mot de passe peut être coûteux et doit être mesuré séparément |
| Dépôt petit fichier | `POST /files` avec un seul fichier de 1 à 10 Mo | durée totale, débit, erreurs, CPU/mémoire API, temps d’écriture PostgreSQL et MinIO |
| Dépôt volumineux | fichiers de 100 Mo puis test de limite contrôlé | débit soutenu, pic mémoire, espace disque temporaire, durée et comportement à proximité de la limite de 1 Go |
| Téléchargement | métadonnées puis téléchargement d’un fichier partagé valide | temps jusqu’au premier octet, débit, durée totale, mémoire API, réponses 4xx/5xx et comportement avec mot de passe |
| Liste importante | `GET /files/mine` avec des comptes possédant progressivement plus de fichiers | croissance de la latence et du temps de tri ; repérer le besoin de pagination ou d’un index composé |
| Purge | traiter un lot contrôlé de fichiers expirés dans MinIO et PostgreSQL | durée totale, nombre supprimé/échoué, appels stockage, mémoire et journalisation des erreurs |
| Interface | chargement des routes principales et interactions avec cache froid puis chaud | LCP, INP, CLS, taille compressée des bundles, erreurs navigateur et temps de chargement des données |

La route publique `/database-check` n’est pas représentative du parcours utilisateur et renvoie des compteurs internes. Ne pas s’en servir comme cible de charge publique.

## 5. Profils de charge

Commencer par une requête isolée pour valider l’environnement et les données, puis augmenter progressivement la charge :

1. **Vérification rapide :** 1 utilisateur virtuel pendant 1 minute.
2. **Charge nominale initiale :** 10 utilisateurs virtuels pendant 5 minutes, avec des pauses réalistes entre les requêtes.
3. **Charge soutenue :** augmenter par paliers (par exemple 10, 25, puis 50 utilisateurs) et conserver chaque palier assez longtemps pour observer CPU, mémoire, base de données et stockage.
4. **Transfert de fichiers :** tester séparément des tailles connues ; ne pas mélanger de gros dépôts avec le test de latence des endpoints JSON.
5. **Pointe et saturation :** augmenter progressivement jusqu’au premier seuil non respecté, puis arrêter. Utiliser uniquement des données isolées et supprimer les fichiers produits.

Ces volumes sont des points de départ pour le test local, pas une capacité déclarée du produit. Le profil de production doit être fixé à partir de la fréquentation attendue et des ressources réelles.

## 6. Objectifs de performance provisoires

Les objectifs HTTP suivants sont des seuils de départ à valider avec le responsable du projet et l’hébergement cible :

| Indicateur | Objectif initial proposé | Conditions |
| --- | --- | --- |
| `GET /files/mine` | p95 ≤ 500 ms | 10 utilisateurs virtuels, base de données de test représentative, hors transfert de fichiers |
| `POST /auth/login` | p95 ≤ 1 s | 10 utilisateurs virtuels, identifiants de test, CPU non saturé |
| Erreurs inattendues `5xx` | < 1 % des requêtes | scénario nominal ; exclure les refus fonctionnels attendus `4xx` |
| Mémoire du back-end | pas de croissance continue après stabilisation | charge soutenue, observer le processus API et les conteneurs séparément |
| Transfert de fichiers | débit et pic mémoire enregistrés, sans seuil absolu avant baseline | mesurer sur le réseau/stockage ciblé et comparer à la version précédente |

Pour le front-end, suivre les seuils « bon » des Core Web Vitals au 75e percentile : **LCP ≤ 2,5 s**, **INP ≤ 200 ms** et **CLS ≤ 0,1**. Segmenter mobile et ordinateur et mesurer des pages représentatives. Ces valeurs sont des repères UX généraux, pas des résultats mesurés pour DataShare. Voir [Web Vitals — web.dev](https://web.dev/articles/vitals).

## 7. Procédure de mesure et comparaison

1. Relever les caractéristiques de la machine et vérifier que l’API, PostgreSQL et MinIO sont sains.
2. Rejouer le même jeu de données et le même scénario sur la version de référence et la version candidate.
3. Écarter une courte phase de chauffe et conserver les résultats complets, y compris les erreurs et percentiles.
4. Répéter chaque scénario au moins trois fois dans des conditions similaires ; comparer la médiane des campagnes et expliquer les écarts.
5. Lors d’une régression, isoler la ressource dominante : CPU, mémoire, temps SQL, stockage, réseau ou navigateur.
6. Après toute optimisation, relancer les mêmes scénarios pour confirmer le gain et vérifier qu’aucun parcours fonctionnel n’est dégradé.

Ne pas comparer directement des résultats obtenus sur des machines, des jeux de données ou des configurations différentes sans le préciser.

## 8. Front-end et budget de bundle

Pour analyser la version de production :

```powershell
cd Front-end
npm ci
npm run build
Get-ChildItem dist\assets -File | Select-Object Name,Length
```

Noter les tailles brutes des fichiers JS/CSS générés et, si possible, les tailles compressées Brotli ou gzip. Vérifier le chargement dans les outils Performance et Network du navigateur avec cache désactivé, sur bureau et sur une connexion mobile simulée.

Aucun budget de bundle n’est actuellement configuré. Après la première mesure, fixer un budget initial pour le JavaScript initial, le CSS et les médias ; traiter comme régression tout dépassement sans justification. Mesurer aussi les routes `/`, `/login`, `/signup`, `/upload`, `/share/:token` et `/mes-fichiers`.

## 9. État des preuves

Aucun rapport de benchmark, résultat k6, capture Lighthouse ni budget front-end n’est présent dans l’état du dépôt examiné. Compléter cette fiche après les mesures ; ne pas présenter les objectifs comme des résultats.

| Campagne | Commit | Environnement et charge | Résultat API | Résultat upload/download | Résultat front-end | Décision / action |
| --- | --- | --- | --- | --- | --- | --- |
| À réaliser | — | — | — | — | — | — |

Conserver les exports de l’outil de charge, les résultats Lighthouse ou les captures DevTools, ainsi que les journaux utiles. Expurger les JWT, adresses e-mail, chemins privés et secrets avant de partager les preuves.

## 10. Axes d’amélioration à réévaluer après mesures

- Ajouter pagination/limite et tri cohérent à `GET /files/mine` si la latence croît avec le nombre de fichiers ; étudier un index composé adapté à la requête réelle.
- Traiter la purge expirée par lots si le nombre d’objets devient important, sans monopoliser l’API ni déclencher une forte charge sur MinIO.
- Mesurer la mémoire pendant les transferts 100 Mo et 1 Go, y compris le proxy d’hébergement et le stockage objet.
- Définir un budget bundle et automatiser les mesures front-end une fois la baseline établie.
- Ajuster le pool PostgreSQL, les limites d’upload, les timeouts et la concurrence selon les mesures de l’environnement cible, plutôt que sur des valeurs supposées.

## Références

- [Documentation k6 — seuils](https://grafana.com/docs/k6/latest/using-k6/thresholds/) : définir des critères de succès sur les métriques et les percentiles.
- [Documentation k6 — scénarios](https://grafana.com/docs/k6/latest/using-k6/scenarios/) : configurer différents profils de charge.
- [Web Vitals](https://web.dev/articles/vitals) : définitions et seuils UX des Core Web Vitals.
