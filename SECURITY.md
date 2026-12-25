# DataShare · Sécurité et confidentialité

[Installation](README.md) · [Tests de sécurité](TESTING.md) · [Maintenance et incidents](MAINTENANCE.md)

Périmètre de la revue · [`adc84a8`](https://github.com/carmasol/P3-File-Transfer/commit/adc84a87b423e63ab51880b44fea9fcd5560f0bc) · 25 décembre 2026. Ce document décrit les mécanismes du MVP et les contrôles à prévoir avant une ouverture publique. La revue du code et les tests fonctionnels ne constituent pas une certification de sécurité.

## Signaler un problème

Contacter les mainteneurs du [dépôt](https://github.com/carmasol/P3-File-Transfer) par un canal privé. Indiquer le commit, le comportement observé, son impact et un exemple minimal sur des données de test. Masquer les identifiants, les mots de passe, les jetons, les liens de partage et le contenu des fichiers. Éviter les détails sensibles dans une issue publique.

## Qui peut faire quoi ?

| Action | Condition contrôlée par le serveur | Refus ou limite |
| --- | --- | --- |
| S’inscrire et se connecter | Corps JSON conforme au schéma Zod | `400` pour une saisie invalide, `409` pour un compte existant, `401` pour des identifiants refusés |
| Lire son profil, déposer et lister | JWT valide et utilisateur retrouvé en base | `401` si la session est absente ou invalide |
| Supprimer | Identifiant du fichier et propriétaire issu de la session | `404` si le fichier est introuvable dans le périmètre du compte |
| Consulter un partage | Jeton de partage valide et fichier encore référencé | `404` si le jeton est invalide ou la ligne supprimée |
| Télécharger | Jeton valide, fichier disponible, mot de passe du lien si demandé | `401` si le mot de passe manque ou est incorrect, `410` si le fichier a expiré avant purge |
| Consulter `GET /database-check` | Route déclarée publique | Les compteurs globaux sont visibles sans session. À restreindre avant production. |

### Pourquoi le propriétaire reçoit 204 et un autre compte 404

Pour `DELETE /files/{id}`, le [contrôleur](Back-end/src/files/files.controller.ts) récupère l’utilisateur authentifié avec `@CurrentUser()`. La méthode `remove` du [service](Back-end/src/files/files.service.ts) cherche le fichier avec les deux critères `id` et `userId`. Seul un résultat dans ce périmètre autorise la suppression.

Un identifiant mal formé, un fichier absent et un fichier appartenant à un autre compte donnent tous `404` avec le même message. Répondre `403` uniquement pour le dernier cas confirmerait qu’un fichier existe. Le choix du `404` limite cette divulgation. Le contrôle de propriété assure l’autorisation. Voir [RFC 9110, section 15.5.4](https://www.rfc-editor.org/rfc/rfc9110.html#section-15.5.4).

Sans JWT valide, la garde bloque la requête avec `401`. Pour le propriétaire, l’API supprime d’abord l’objet MinIO puis la ligne PostgreSQL et renvoie `204`. Si le stockage échoue, elle conserve la ligne et renvoie `503` afin de permettre une nouvelle tentative.

## Mots de passe et sessions

**Comptes et partages.** Le [service d’authentification](Back-end/src/auth/auth.service.ts) et le [service de fichiers](Back-end/src/files/files.service.ts) utilisent `PasswordHasher` de `@nestjs/authentication`. La version installée `0.1.8` utilise **scrypt** via `node:crypto` et génère un sel aléatoire par hachage. Les paramètres et le sel accompagnent l’empreinte dans `User.passwordHash` ou `File.accessPasswordHash`. Le serveur vérifie une saisie avec `verify()` sans récupérer le mot de passe initial.

La mention historique de bcrypt était une erreur de documentation. bcrypt et scrypt sont deux fonctions de dérivation utilisées pour les mots de passe. scrypt impose notamment un coût en mémoire en plus du coût de calcul. La connexion vérifie si l’empreinte d’un compte doit être renouvelée via `needsRehash()`. Contrôler l’implémentation installée dans `Back-end/node_modules/@nestjs/authentication/dist/services/password-hasher.service.js` après chaque mise à jour.

**Validation.** Le [contrôleur](Back-end/src/auth/auth.controller.ts) associe aux corps JSON les schémas que le pipe global `StandardSchemaValidationPipe` applique avant d’appeler le service. Les [DTO d’authentification](Back-end/src/auth/dto/auth.dto.ts) normalisent l’adresse e-mail. L’inscription impose 8 à 128 caractères, la connexion exige un mot de passe non vide. Le message de connexion reste identique pour un compte inconnu et un mauvais mot de passe. L’inscription renvoie néanmoins `409` pour un doublon, ce qui révèle l’existence du compte. L’index unique tranche les inscriptions concurrentes. Le [formulaire React](Front-end/src/lib/schemas/auth.ts) contrôle la longueur minimale à l’inscription. La borne supérieure reste à vérifier côté interface.

**JWT.** Le [module principal](Back-end/src/app.module.ts) configure une garde globale, sauf pour les routes `@Public()`. Le jeton d’accès signé est envoyé dans l’en-tête `Authorization: Bearer <JWT>`. Sa charge utile est lisible. Elle ne contient pas le mot de passe. L’émetteur est `datashare`, l’audience `datashare-web` et la durée par défaut `7d`, configurable par `JWT_EXPIRES_IN`. Cette durée est indépendante de celle des fichiers.

Le [fournisseur JWT](Back-end/src/auth/jwt-auth.provider.ts) utilise `sub` pour recharger l’identifiant et l’e-mail du compte. Le [client React](Front-end/src/api/client.ts) conserve le JWT dans `localStorage` sous `datashare_token`. La déconnexion le retire du navigateur. Aucun renouvellement par refresh token ni mécanisme applicatif de révocation individuelle n’est documenté. Un jeton copié peut rester utilisable jusqu’à son expiration.

## Fichiers et liens temporaires

1. **Dépôt.** L’intercepteur impose un seul champ fichier `file` et une limite de 1 Gio. Les [règles communes au serveur](Back-end/src/files/upload-rules.ts) refusent les extensions finales `.exe`, `.bat`, `.cmd`, `.com`, `.msi`, `.scr`, `.pif`, `.vbs`, `.ps1` et `.jar`, sans distinction de casse. Le nom original est séparé de la clé aléatoire de stockage.
2. **Champs multipart.** Après l’écriture dans MinIO, `parseDto` applique le [schéma Zod du dépôt](Back-end/src/files/dto/upload.dto.ts). Le délai va de 1 à 7 jours, avec 7 par défaut. Un mot de passe facultatif contient 6 à 128 caractères. Un échec entraîne une tentative de suppression compensatoire de l’objet et un avertissement si celle-ci échoue.
3. **Partage.** Le [service des jetons](Back-end/src/files/share-token.service.ts) associe l’UUID du fichier à un HMAC-SHA256 calculé avec `SHARE_SECRET`. La base conserve une empreinte SHA-256 du jeton complet. Le propriétaire peut retrouver le lien car le service recalcule le jeton. L’API compare les signatures de longueur identique avec `timingSafeEqual`, puis vérifie la correspondance avec l’empreinte enregistrée.
4. **Lecture.** Le lien donne accès aux métadonnées, y compris nom, taille, type, échéance et présence d’un mot de passe. Ces informations sont visibles avant la saisie du mot de passe. Le [client](Front-end/src/api/files.ts) envoie le mot de passe dans `X-File-Password` lors du téléchargement. L’API sert le contenu en pièce jointe via `serveFile` avec l’en-tête `X-Content-Type-Options: nosniff`. Conserver le bucket privé.
5. **Expiration.** L’API refuse le téléchargement dès l’échéance. La [purge horaire](Back-end/src/files/files-cleanup.service.ts) retire ensuite l’objet et la ligne. L’historique suit par suppression en cascade. Le délai de conservation des sauvegardes se gère séparément.

**Confidentialité.** L’API reçoit le contenu du fichier. Le MVP ne fournit aucun chiffrement de bout en bout. Le message « Ton fichier est protégé de bout en bout » dans [Upload.tsx](Front-end/src/pages/Upload.tsx) reste à remplacer, par exemple par « Le lien expire à la date choisie. Vous pouvez ajouter un mot de passe. » HTTPS protège le transport. Le chiffrement au repos relève de la configuration de l’infrastructure.

**Historique.** [`ip.util.ts`](Back-end/src/files/ip.util.ts) remplace l’adresse IP par un HMAC tronqué, ou `null` si l’adresse est absente. Il s’agit d’une pseudonymisation. Les refus avant la phase de service du fichier ne créent pas d’entrée dans `DownloadHistory`. L’état `SUCCESS` ne prouve pas la réception intégrale par le destinataire. Une erreur d’écriture de l’historique est journalisée sans bloquer la réponse.

## Diagnostic, risques et actions prioritaires

[`GET /database-check`](Back-end/src/database-check/database-check.controller.ts) facilite le diagnostic local avant connexion. La méthode GET lit successivement les nombres de comptes et de fichiers, toutes lignes confondues. Le nom `datashare_db` est une constante. Cette route ne teste ni le bucket ni le téléchargement. Une erreur de base remonte à NestJS.

| Priorité | Risque observé | Action et vérification avant ouverture |
| --- | --- | --- |
| Haute | Accès public aux compteurs et métadonnées | Restreindre le diagnostic au réseau interne. Exposer si nécessaire un état minimal `200` ou `503`. Évaluer le masquage du nom et du type avant validation du mot de passe. |
| Haute | Exposition de secrets, de liens ou du JWT | Imposer HTTPS, séparer les secrets par environnement, masquer les URL de partage et les en-têtes sensibles dans les journaux. Vérifier les règles d’accès MinIO et le chiffrement des volumes. |
| Haute | Abus de la connexion, des mots de passe de partage et du stockage | Ajouter des limites de débit et des quotas, contrôler les réponses `429` et la consommation de mémoire sous charge. Aucun limiteur global n’est confirmé dans le MVP. |
| Haute | XSS et session locale | Conserver l’échappement React, traiter les noms de fichier comme du texte, contrôler les dépendances et déployer une politique CSP adaptée. Un script injecté pourrait lire le JWT. |
| Haute | Dépôt malveillant | Contrôler le contenu, prévoir quarantaine et analyse antivirus. Les extensions et le type MIME déclaré restent insuffisants pour garantir l’innocuité. |
| Avant livraison | Configuration du mock et secrets front-end | Construire avec `VITE_USE_MOCK=false`. Vérifier les appels réels. Ne jamais utiliser de mot de passe réel avec le mock en mémoire. |

Le mécanisme Bearer actuel limite le risque de CSRF classique car l’authentification dépend d’un en-tête ajouté par le client. Si la session migre vers des cookies, prévoir des protections CSRF, `SameSite`, `Secure` et `HttpOnly`. Pour les accès SQL, conserver les filtres Prisma structurés et les paramètres des requêtes SQL. Examiner tout SQL brut lors des revues.

## Contrôles et rotation

- Exécuter les [tests de refus d’accès et la recette à deux comptes](TESTING.md). Vérifier que le refus laisse l’objet du propriétaire intact.
- Vérifier les dépendances et documenter les alertes, leur portée et la décision prise. La présente revue ne comporte pas de rapport de scan des dépendances.
- Conserver `JWT_SECRET` et `SHARE_SECRET` distincts. La rotation du premier invalide les sessions signées avec l’ancienne clé. La rotation du second affecte les liens existants, leur empreinte stockée et la pseudonymisation des IP. Préparer l’invalidation ou la réémission cohérente des liens avant bascule.
- Suivre la [procédure d’incident et de restauration](MAINTENANCE.md) en cas d’exposition. Vérifier que les fichiers supprimés ou expirés ne redeviennent pas publics.

**Références** · [Stockage des mots de passe, OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html) · [Dépôt de fichiers, OWASP](https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html)
