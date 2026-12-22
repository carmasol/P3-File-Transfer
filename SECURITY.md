# SECURITY.md — Sécurité de DataShare

> **Périmètre :** revue statique des fichiers présents dans le dépôt le 2 décembre 2026. Ce document décrit les protections visibles dans le code et les mesures à appliquer avant une mise en production. Il ne constitue pas un audit de sécurité ni une certification.

## Signaler une vulnérabilité

Ne publiez pas de détails exploitables dans une issue publique. Signalez le problème en privé aux mainteneurs du dépôt [P3-File-Transfer](https://github.com/carmasol/P3-File-Transfer), avec si possible :

- une description et l’impact potentiel ;
- les étapes minimales pour reproduire le problème ;
- la branche ou le commit concerné ;
- des journaux ou captures expurgés de toute donnée personnelle et de tout secret.

Laissez aux mainteneurs le temps de vérifier et corriger le problème avant toute divulgation publique.

## Données et actifs à protéger

DataShare traite notamment :

- les adresses e-mail et les empreintes des mots de passe des comptes ;
- les fichiers téléversés et leurs métadonnées (nom, taille, dates, propriétaire) ;
- les jetons et mots de passe facultatifs des liens de partage ;
- l’historique des téléchargements et une empreinte pseudonymisée de l’adresse IP ;
- les clés d’accès PostgreSQL, MinIO, JWT et partage configurées dans l’environnement.

## Protections présentes dans le code

| Domaine | Protection observée |
| --- | --- |
| Authentification | Guard JWT global ; les routes restent privées par défaut, sauf celles marquées `@Public()`. L’identité est rechargée depuis la base à chaque requête protégée. |
|| Mots de passe de compte | Le service `PasswordHasher` de `@nestjs/authentication` utilise l'algorithme scrypt avec un sel aléatoire pour hacher les mots de passe. Les empreintes sont enregistrées dans PostgreSQL. La méthode `verify()` permet de vérifier les identifiants lors de la connexion. Le mot de passe doit contenir entre 8 et 128 caractères lors de l'inscription. |
| Mots de passe des fichiers | Les mots de passe facultatifs des fichiers sont également hachés avec scrypt via `PasswordHasher`. Seule l'empreinte est enregistrée dans le champ `accessPasswordHash`. Le mot de passe est vérifié lors du téléchargement. |
| Réponses de connexion | Message d’échec identique pour une adresse inconnue et un mauvais mot de passe ; vérification d’un hash factice si le compte n’existe pas. |
| JWT | Jeton Bearer signé, avec émetteur et audience définis ; durée par défaut de 7 jours. Aucun jeton de renouvellement n’est émis. |
| Liens de partage | Jeton signé par HMAC-SHA-256 ; vérification en temps constant ; seul le hash SHA-256 du jeton est conservé en base. |
| Autorisation des fichiers | Les opérations de liste et de suppression vérifient le propriétaire. Les fichiers sont stockés dans un bucket MinIO privé et servis par l’API. |
| Téléversement | Un fichier par requête, taille maximale de 1 Go, refus des extensions interdites dans le contrôleur et le service, validation des paramètres d’expiration et de mot de passe. |
| Téléchargement | Un lien expiré est refusé ; mot de passe vérifié lorsqu’il est requis ; fichier servi comme pièce jointe avec `X-Content-Type-Options: nosniff`. |
| Historique | L’adresse IP n’est pas enregistrée en clair ; le code produit une empreinte HMAC tronquée à partir de `SHARE_SECRET`. Cette empreinte demeure stable pour une même IP et une même clé. |
| Nettoyage | Une tâche planifiée tente chaque heure de supprimer les fichiers expirés du stockage puis de la base. |
| Développement local | PostgreSQL et MinIO dans `compose.yaml` écoutent sur `127.0.0.1`, plutôt que sur toutes les interfaces réseau. |

## Hachage et protection des mots de passe

### Algorithme utilisé

DataShare utilise l'algorithme scrypt fourni par le service
`PasswordHasher` du module `@nestjs/authentication`.

Cette implémentation repose sur la fonction scrypt du module
natif `node:crypto`.

### Justification du choix technologique

Le hachage permet d'éviter le stockage des mots de passe
en clair dans la base de données.

L'algorithme scrypt utilise des ressources de calcul et de mémoire
afin d'augmenter le coût des tentatives de recherche de mots
de passe par force brute.

Un sel aléatoire est généré pour chaque hachage afin que deux
mots de passe identiques produisent des empreintes différentes.

### Fonctionnement lors de l'inscription

1. Réception des informations de l'utilisateur.
2. Validation des données avec Zod.
3. Hachage du mot de passe avec `PasswordHasher.hash()`.
4. Enregistrement de l'empreinte dans PostgreSQL via Prisma.

### Fonctionnement lors de la connexion

1. Recherche du compte utilisateur dans PostgreSQL.
2. Vérification du mot de passe avec `PasswordHasher.verify()`.
3. Vérification de la nécessité d'un nouveau hachage.
4. Génération d'un JWT lorsque l'authentification réussit.

### Protection des fichiers

Lorsqu'un utilisateur protège un fichier par un mot de passe,
celui-ci est également haché avec scrypt avant son enregistrement
dans la base de données.

### Localisation dans le code source

| Fichier | Responsabilité |
| --- | --- |
| `Back-end/src/auth/auth.service.ts` | Hachage et vérification des mots de passe des comptes |
| `Back-end/src/files/files.service.ts` | Hachage et vérification des mots de passe des fichiers |
| `Back-end/src/auth/dto/auth.dto.ts` | Validation des données d'authentification |
| `Back-end/prisma/schema.prisma` | Définition des champs de stockage des empreintes |

## Limites et actions requises avant production

| Priorité | Point à traiter | Action recommandée |
| --- | --- | --- |
| Haute | **Chiffrement de bout en bout absent.** Aucun chiffrement côté navigateur n’est visible ; l’API accède au fichier pour le stocker, le contrôler et le servir. Le texte de l’interface qui affirme que le fichier est « protégé de bout en bout » n’est donc pas étayé par le code actuel. | Ne pas présenter le service comme chiffré de bout en bout. Si cette garantie est requise, concevoir et tester un chiffrement côté client avec gestion de clés avant de l’annoncer. |
| Haute | **HTTPS et chiffrement au repos non configurés par l’application.** Le compose local utilise HTTP pour MinIO et ne configure pas de chiffrement explicite des objets ou des volumes. | En production, imposer HTTPS pour l’interface, l’API et les connexions aux services ; activer et vérifier le chiffrement au repos selon la plateforme de stockage et de base de données. |
| Haute | **Mode mock activé par défaut côté front-end.** Il contient des comptes et des fichiers simulés en mémoire et conserve le mot de passe mock en clair dans cette mémoire. | Pour chaque build de production, définir `VITE_USE_MOCK=false`, vérifier que l’interface cible bien l’API réelle et ne jamais utiliser de données ou mots de passe réels dans le mode mock. |
| Haute | **JWT conservé dans `localStorage`.** Le navigateur rend cette valeur accessible au JavaScript de la page ; une faille XSS pourrait permettre son vol. Le jeton reste utilisable jusqu’à son expiration, car il n’existe pas de mécanisme de révocation ou de renouvellement. | Réduire la durée de vie selon le besoin, ajouter une stratégie de révocation si nécessaire, et renforcer la protection contre les XSS (encodage, CSP et revue des dépendances). Évaluer une stratégie de session adaptée au modèle de menace. |
| Haute | **Limitation de débit non visible.** Aucune limite par IP ou compte n’est configurée pour l’inscription, la connexion, les téléchargements ou les dépôts. | Ajouter des limites de débit et des quotas adaptés, en particulier contre les tentatives répétées de connexion et l’épuisement du stockage ou de la bande passante. |
| Haute | **Diagnostic de base public.** `GET /database-check` est annoté `@Public()` et renvoie le nom de la base ainsi que le nombre de comptes et de fichiers. | Restreindre ou supprimer cette route en production, ou renvoyer uniquement un état de santé minimal sans compteurs ni détails internes. |
| Moyenne | **Inspection des fichiers limitée à une liste d’extensions.** Le code filtre des extensions et assainit le type MIME, mais aucune analyse antivirus ou mise en quarantaine n’est visible. Le type MIME fourni par le client reste non fiable quand aucune signature ne permet de détecter le format. | Conserver le bucket privé et la livraison en pièce jointe ; envisager une analyse antimalware et une quarantaine avant disponibilité des fichiers. Ne jamais exécuter les fichiers téléversés. |
| Moyenne | **Rotation des secrets à planifier.** `SHARE_SECRET` sert à recalculer les liens et à pseudonymiser les IP ; son remplacement rend les liens existants non vérifiables et crée une nouvelle empreinte IP. La rotation de `JWT_SECRET` invalide les JWT déjà délivrés. | Documenter une procédure de rotation, son impact utilisateur et la sauvegarde sécurisée des secrets. Utiliser des secrets longs, aléatoires, distincts selon l’environnement et stockés dans un gestionnaire de secrets. |
| Moyenne | **Console MinIO et base de données.** Les ports locaux sont liés à `127.0.0.1` dans Compose, mais cette configuration ne doit pas être reprise telle quelle sans contrôle dans l’hébergement. | Ne pas exposer la console MinIO ni PostgreSQL à Internet. Utiliser des identifiants à privilèges minimaux, des réseaux privés et des sauvegardes protégées. |
| Moyenne | **Purge automatique à confirmer en exploitation.** La purge est planifiée à l’heure, mais son fonctionnement réel dépend de l’API, de PostgreSQL, de MinIO et de l’ordonnanceur. | Surveiller les échecs, tester les suppressions sur un environnement de préproduction et vérifier la politique de rétention des sauvegardes. |

## Configuration et exploitation sécurisées

- Ne jamais committer `.env`, les identifiants, les jetons de partage, les clés privées ou des données de test réelles. Les fichiers `.env` sont ignorés par Git ; vérifier `git status` avant chaque commit.
- Renseigner des valeurs distinctes et aléatoires pour `JWT_SECRET`, `SHARE_SECRET`, `POSTGRES_PASSWORD`, `MINIO_ROOT_PASSWORD` et les identifiants S3. Ne pas réutiliser les valeurs de démonstration du README.
- En production, fournir la configuration par un gestionnaire de secrets ou les variables sécurisées de la plateforme ; ne pas intégrer de secrets `VITE_*` dans le front, car les variables préfixées pour Vite sont exposées au navigateur.
- Garder le bucket privé et accorder au back-end uniquement les droits S3 nécessaires à la lecture, l’écriture et la suppression dans ce bucket.
- Terminer TLS devant l’application et sécuriser les liaisons internes. Configurer explicitement les en-têtes HTTP de sécurité, la politique CORS et la politique CSP de l’hébergement.
- Limiter l’accès aux journaux, expurger les jetons, mots de passe, en-têtes d’autorisation et données de fichiers. Définir une durée de conservation des journaux et sauvegardes.
- Mettre à jour régulièrement Node.js et les dépendances ; examiner les changements de lockfiles et les alertes de vulnérabilité avant livraison.

## Vérifications de sécurité

Avant une livraison, vérifier au minimum :

1. Les routes privées rejettent l’absence de JWT et les jetons invalides ; les liens de partage restent publics uniquement par le jeton signé.
2. Un utilisateur ne peut pas accéder aux fichiers d’un autre compte, y compris via un identifiant modifié.
3. Un jeton de partage forgé, un mot de passe incorrect, un lien expiré ou un fichier supprimé n’autorise pas le téléchargement.
4. Les mots de passe de compte et de partage ne figurent ni en clair dans la base ni dans les journaux.
5. Les fichiers interdits et ceux dépassant la taille maximale sont refusés côté serveur, indépendamment du contrôle d’interface.
6. Les réponses de téléchargement gardent les en-têtes de protection et ne servent pas les fichiers depuis une URL publique du bucket.
7. La purge supprime les objets expirés, et son comportement en cas d’indisponibilité MinIO ou PostgreSQL est contrôlé.
8. Les builds publiés désactivent le mode mock et n’embarquent aucun secret.

Les tests automatisés disponibles et leurs limites sont détaillés dans [`TESTING.md`](TESTING.md). Les tests HTTP back-end utilisent Prisma simulé et un disque en mémoire ; ils ne remplacent pas une vérification d’intégration sur PostgreSQL et MinIO.

## Références

- [RFC 7519 — JSON Web Token (JWT)](https://www.rfc-editor.org/rfc/rfc7519.html) : distingue les jetons signés (JWS) des jetons chiffrés (JWE). Le JWT configuré ici sert à la signature et ne doit pas être considéré comme un mécanisme de confidentialité.
- [OWASP Password Storage Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html)
- [OWASP File Upload Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html)
- [OWASP Authentication Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html)
