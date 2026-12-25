import http from 'k6/http';
import { check, sleep } from 'k6';

import { BASE_URL } from './config.js';
import { authHeaders, loginMany } from './lib/auth.js';

/**
 * Dépôt multipart : chaque itération écrit un objet dans MinIO et une ligne
 * en base. Taille réglable avec --env UPLOAD_KB=1024.
 */
const SIZE_KB = Number(__ENV.UPLOAD_KB ?? 256);
const PAYLOAD = new Uint8Array(SIZE_KB * 1024).fill(1).buffer;

export const options = {
  setupTimeout: '120s',
  stages: [
    { duration: '30s', target: 3 },
    { duration: '1m', target: 8 },
    { duration: '30s', target: 0 },
  ],
  thresholds: {
    http_req_failed: ['rate<0.01'],
    http_req_duration: ['p(95)<3000'],
  },
};

export function setup() {
  return { tokens: loginMany(10) };
}

export default function (data) {
  const token = data.tokens[(__VU - 1) % data.tokens.length];

  const res = http.post(
    `${BASE_URL}/files`,
    {
      file: http.file(PAYLOAD, 'charge.bin', 'application/octet-stream'),
      expiresInDays: '3',
    },
    authHeaders(token),
  );

  check(res, {
    'envoi 201': (r) => r.status === 201,
    'jeton de partage renvoyé': (r) =>
      r.status === 201 && Boolean(r.json('shareToken')),
  });

  sleep(1);
}
