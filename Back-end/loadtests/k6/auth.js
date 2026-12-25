import http from 'k6/http';
import { check, sleep } from 'k6';

import { BASE_URL, SEED, randomUser } from './config.js';

/**
 * Connexion seule, à faible concurrence : chaque appel coûte un scrypt
 * (~128 Mio de RAM, une centaine de millisecondes sur 4 threads libuv).
 * Au-delà de ~5 VUs, on mesure la file d'attente de scrypt, pas l'API.
 */
export const options = {
  stages: [
    { duration: '20s', target: 3 },
    { duration: '1m', target: 5 },
    { duration: '20s', target: 0 },
  ],
  thresholds: {
    http_req_failed: ['rate<0.02'],
    http_req_duration: ['p(95)<2000'],
  },
};

export default function () {
  const user = randomUser();

  const res = http.post(
    `${BASE_URL}/auth/login`,
    JSON.stringify({ email: user.email, password: SEED.userPassword }),
    { headers: { 'Content-Type': 'application/json' } },
  );
  check(res, { 'connexion 200': (r) => r.status === 200 });

  sleep(1);
}
