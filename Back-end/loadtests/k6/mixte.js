import http from 'k6/http';
import { check, sleep } from 'k6';

import { BASE_URL, SEED, randomShare, randomUser } from './config.js';
import { authHeaders, loginMany } from './lib/auth.js';

/**
 * Parcours mixte réaliste : lecture majoritaire, téléchargement, dépôt
 * et connexion. Paliers 20 -> 50 VUs.
 */
const UPLOAD = new Uint8Array(64 * 1024).fill(1).buffer;

export const options = {
  setupTimeout: '120s',
  stages: [
    { duration: '1m', target: 20 },
    { duration: '3m', target: 50 },
    { duration: '1m', target: 0 },
  ],
  thresholds: {
    http_req_failed: ['rate<0.01'],
    http_req_duration: ['p(95)<500', 'p(99)<1500'],
  },
};

export function setup() {
  return { tokens: loginMany(50) };
}

export default function (data) {
  const token = data.tokens[(__VU - 1) % data.tokens.length];
  const roll = Math.random();

  if (roll < 0.72) {
    const res = http.get(`${BASE_URL}/files/mine`, authHeaders(token));
    check(res, { 'mine 200': (r) => r.status === 200 });
  } else if (roll < 0.85) {
    const share = randomShare();
    const res = http.get(`${BASE_URL}/files/share/${share.token}`);
    check(res, { 'partage 200': (r) => r.status === 200 });
  } else if (roll < 0.93) {
    const share = randomShare();
    const headers = share.password
      ? { 'X-File-Password': share.password }
      : {};
    const res = http.post(
      `${BASE_URL}/files/share/${share.token}/download`,
      null,
      { headers },
    );
    check(res, { 'téléchargement 200': (r) => r.status === 200 });
  } else if (roll < 0.98) {
    const res = http.post(
      `${BASE_URL}/files`,
      {
        file: http.file(UPLOAD, 'mixte.bin', 'application/octet-stream'),
        expiresInDays: '3',
      },
      authHeaders(token),
    );
    check(res, { 'envoi 201': (r) => r.status === 201 });
  } else {
    const user = randomUser();
    const res = http.post(
      `${BASE_URL}/auth/login`,
      JSON.stringify({ email: user.email, password: SEED.userPassword }),
      { headers: { 'Content-Type': 'application/json' } },
    );
    check(res, { 'connexion 200': (r) => r.status === 200 });
  }

  sleep(1);
}
