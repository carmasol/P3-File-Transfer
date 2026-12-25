/**
 * Jeu de données pour les tests de montée en charge.
 *
 * Remplit la base "datashare_loadtest" et le bucket "datashare-loadtest"
 * sans passer par l'API (un scrypt par compte serait déjà de la charge) :
 *   - comptes, fichiers et jetons de partage sont insérés en SQL ;
 *   - les objets sont déposés dans MinIO via S3Disk ;
 *   - les informations utiles à k6 sont écrites dans loadtests/.seed.json.
 *
 * Utilise le même keying que ShareTokenService : `<id>.<HMAC-SHA256(id)>`,
 * dont seul le SHA-256 est stocké en base.
 *
 * Usage : node loadtests/seed.mjs
 * Variables : LOADTEST_USERS (50), LOADTEST_FILES_PER_USER (20),
 *   LOADTEST_BIG_FILES (5), LOADTEST_BIG_SIZE_MB (5),
 *   LOADTEST_PASSWORD, LOADTEST_SHARE_PASSWORD,
 *   LOADTEST_DATABASE_URL, LOADTEST_S3_BUCKET.
 */
import 'dotenv/config';
import { createHash, createHmac, randomUUID } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import pg from 'pg';
import { PasswordHasher } from '@nestjs/authentication';
import { S3Disk } from '@nestjs/storage';

const HERE = dirname(fileURLToPath(import.meta.url));

const USERS = Number(process.env.LOADTEST_USERS ?? 50);
const FILES_PER_USER = Number(process.env.LOADTEST_FILES_PER_USER ?? 20);
const BIG_FILES = Number(process.env.LOADTEST_BIG_FILES ?? 5);
const BIG_SIZE_MB = Number(process.env.LOADTEST_BIG_SIZE_MB ?? 5);
const USER_PASSWORD = process.env.LOADTEST_PASSWORD ?? 'loadtest-pass-123';
const SHARE_PASSWORD = process.env.LOADTEST_SHARE_PASSWORD ?? 'share-pass-123';
const SMALL_BYTES = 1024;

/** URL de la base de charge : dérivée de DATABASE_URL (même serveur, autre base). */
function loadtestDatabaseUrl() {
  if (process.env.LOADTEST_DATABASE_URL) {
    return process.env.LOADTEST_DATABASE_URL;
  }
  const url = new URL(process.env.DATABASE_URL);
  url.pathname = '/datashare_loadtest';
  return url.toString();
}

const DATABASE_URL = loadtestDatabaseUrl();
const BUCKET = process.env.LOADTEST_S3_BUCKET ?? 'datashare-loadtest';

// Garde-fous : ne jamais vider la base ni le bucket de l'application.
if (!/loadtest/i.test(new URL(DATABASE_URL).pathname)) {
  throw new Error(`Base cible non "loadtest" : ${DATABASE_URL}`);
}
if (!/loadtest/i.test(BUCKET)) {
  throw new Error(`Bucket cible non "loadtest" : ${BUCKET}`);
}

const SHARE_SECRET = process.env.SHARE_SECRET;
if (!SHARE_SECRET) {
  throw new Error('SHARE_SECRET manquant (Back-end/.env)');
}

const disk = new S3Disk({
  endpoint: process.env.S3_ENDPOINT,
  region: process.env.S3_REGION ?? 'us-east-1',
  bucket: BUCKET,
  forcePathStyle: true,
  credentials: {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID,
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
  },
});

const shareTokenFor = (id) =>
  `${id}.${createHmac('sha256', SHARE_SECRET).update(id).digest('base64url')}`;
const hashToken = (token) =>
  createHash('sha256').update(token).digest('hex');

/** Dépose des objets avec une concurrence bornée. */
async function putAll(entries, concurrency = 16) {
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(concurrency, entries.length) }, async () => {
      while (next < entries.length) {
        const entry = entries[next++];
        await disk.put(entry.key, entry.bytes, {
          contentType: 'application/octet-stream',
        });
      }
    }),
  );
}

const started = Date.now();
const client = new pg.Client({ connectionString: DATABASE_URL });
await client.connect();

try {
  console.log(`Base   : ${new URL(DATABASE_URL).pathname.slice(1)}`);
  console.log(`Bucket : ${BUCKET}`);

  // Hachage une seule fois : tous les comptes de test partagent le même hash.
  const hasher = new PasswordHasher();
  const userHash = await hasher.hash(USER_PASSWORD);
  const shareHash = await hasher.hash(SHARE_PASSWORD);

  await client.query(
    'TRUNCATE "DownloadHistory", "File", "User" CASCADE',
  );

  const users = Array.from({ length: USERS }, (_, i) => ({
    id: randomUUID(),
    email: `load-${String(i).padStart(2, '0')}@loadtest.local`,
  }));

  await client.query(
    `INSERT INTO "User" ("id", "email", "passwordHash")
     SELECT * FROM unnest($1::uuid[], $2::text[], $3::text[])`,
    [users.map((u) => u.id), users.map((u) => u.email), users.map(() => userHash)],
  );

  const files = [];
  for (let u = 0; u < USERS; u += 1) {
    for (let f = 0; f < FILES_PER_USER; f += 1) {
      const id = randomUUID();
      const token = shareTokenFor(id);
      // Un fichier sur cinq est protégé par mot de passe.
      const protectedShare = (u * FILES_PER_USER + f) % 5 === 0;
      files.push({
        id,
        userId: users[u].id,
        originalName: `fichier-${u}-${f}.bin`,
        storageKey: `loadtest/${id}.bin`,
        sizeBytes: SMALL_BYTES,
        token,
        shareTokenHash: hashToken(token),
        accessPasswordHash: protectedShare ? shareHash : null,
        password: protectedShare ? SHARE_PASSWORD : null,
        big: false,
      });
    }
  }

  const bigBytes = BIG_SIZE_MB * 1024 * 1024;
  for (let i = 0; i < Math.min(BIG_FILES, USERS); i += 1) {
    const id = randomUUID();
    const token = shareTokenFor(id);
    files.push({
      id,
      userId: users[i].id,
      originalName: `gros-${i}.bin`,
      storageKey: `loadtest/${id}.bin`,
      sizeBytes: bigBytes,
      token,
      shareTokenHash: hashToken(token),
      accessPasswordHash: null,
      password: null,
      big: true,
    });
  }

  await client.query(
    `INSERT INTO "File" (
       "id", "userId", "originalName", "storageKey", "mimeType",
       "sizeBytes", "shareTokenHash", "accessPasswordHash", "expiresAt", "status"
     )
     SELECT
       t.id, t."userId", t."originalName", t."storageKey", 'application/octet-stream',
       t."sizeBytes", t."shareTokenHash", t."accessPasswordHash",
       NOW() + interval '7 days', 'ACTIVE'
     FROM unnest(
       $1::uuid[], $2::uuid[], $3::text[], $4::text[],
       $5::bigint[], $6::text[], $7::text[]
     ) AS t(
       id, "userId", "originalName", "storageKey",
       "sizeBytes", "shareTokenHash", "accessPasswordHash"
     )`,
    [
      files.map((f) => f.id),
      files.map((f) => f.userId),
      files.map((f) => f.originalName),
      files.map((f) => f.storageKey),
      files.map((f) => f.sizeBytes),
      files.map((f) => f.shareTokenHash),
      files.map((f) => f.accessPasswordHash),
    ],
  );

  // Vide le bucket de charge avant d'y redéposer les objets (idempotent).
  const oldKeys = [];
  for await (const entry of disk.listAll()) {
    oldKeys.push(entry.key);
  }
  if (oldKeys.length > 0) {
    await disk.delete(oldKeys);
  }

  const smallBuffer = Buffer.alloc(SMALL_BYTES, 0x61);
  const bigBuffer = Buffer.alloc(bigBytes, 0x62);
  await putAll(
    files.map((f) => ({
      key: f.storageKey,
      bytes: f.big ? bigBuffer : smallBuffer,
    })),
  );

  const seed = {
    baseUrl: process.env.LOADTEST_BASE_URL ?? 'http://localhost:3100',
    userPassword: USER_PASSWORD,
    sharePassword: SHARE_PASSWORD,
    users: users.map((u) => ({ email: u.email })),
    shares: files.map((f) => ({
      token: f.token,
      password: f.password,
      sizeBytes: f.sizeBytes,
      big: f.big,
    })),
  };
  writeFileSync(join(HERE, '.seed.json'), JSON.stringify(seed, null, 2));

  console.log(
    `${users.length} utilisateurs, ${files.length} fichiers ` +
      `(${BIG_FILES} de ${BIG_SIZE_MB} Mo), ` +
      `${files.filter((f) => f.password).length} partages protégés — ` +
      `${((Date.now() - started) / 1000).toFixed(1)} s`,
  );
  console.log('Jeu de données écrit dans loadtests/.seed.json');
} finally {
  await client.end();
}
