/**
 * Configuration factice pour les tests.
 *
 * `FilesService`, `ShareTokenService` et `PrismaService` appellent
 * `ConfigService.getOrThrow` dès la construction : sans ces variables, les
 * tests échouent avec un message qui ne dit rien du test. Aucune de ces
 * valeurs ne doit être un vrai secret, et aucune connexion n'est ouverte.
 *
 * `??=` laisse la priorité à un environnement déjà défini (CI, shell local).
 */
process.env.DATABASE_URL ??=
  'postgresql://test:test@localhost:5432/datashare_test';

// MinIO / S3 : jamais contacté par les tests (InMemoryDisk ou disque factice).
process.env.S3_ENDPOINT ??= 'http://localhost:9000';
process.env.S3_BUCKET ??= 'datashare-test';
process.env.S3_REGION ??= 'us-east-1';
process.env.AWS_ACCESS_KEY_ID ??= 'test-access-key';
process.env.AWS_SECRET_ACCESS_KEY ??= 'test-secret-key';
process.env.MINIO_ROOT_USER ??= 'test-minio-user';
process.env.MINIO_ROOT_PASSWORD ??= 'test-minio-password';
process.env.POSTGRES_PASSWORD ??= 'test-postgres-password';

process.env.APP_URL ??= 'http://localhost:5173';
process.env.JWT_SECRET ??= 'test-jwt-secret-at-least-32-characters-long';
process.env.JWT_EXPIRES_IN ??= '1h';
process.env.SHARE_SECRET ??= 'test-share-secret-at-least-32-characters';

// Supervision : clés bidon, le module Observe n'est pas monté en test.
process.env.OBSERVE_APP_KEY ??= 'test-observe-key';
process.env.OBSERVE_APP_SECRET ??= 'test-observe-secret';
