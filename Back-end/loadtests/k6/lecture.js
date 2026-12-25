import http from 'k6/http';
import { check, sleep } from 'k6';

import { BASE_URL, randomShare } from './config.js';
import { authHeaders, loginMany } from './lib/auth.js';

/**
 * Charge de lecture : 70 % « Mon espace », 20 % page de partage,
 * 10 % /auth/me. Paliers 20 -> 50 VUs.
 */
export const options = {
  setupTimeout: '120s',
  stages: [
    { duration: '1m', target: 20 },
    { duration: '3m', target: 50 },
    { duration: '1m', target: 0 },
  ],
  thresholds: {
    http_req_failed: ['rate<0.01'],
    http_req_duration: ['p(95)<300', 'p(99)<800'],
  },
};

export function setup() {
  return { tokens: loginMany(50) };
}

export default function (data) {
  const token = data.tokens[(__VU - 1) % data.tokens.length];
  const roll = Math.random();

  if (roll < 0.7) {
    const res = http.get(`${BASE_URL}/files/mine`, authHeaders(token));
    check(res, { 'mine 200': (r) => r.status === 200 });
  } else if (roll < 0.9) {
    const share = randomShare();
    const res = http.get(`${BASE_URL}/files/share/${share.token}`);
    check(res, { 'partage 200': (r) => r.status === 200 });
  } else {
    const res = http.get(`${BASE_URL}/auth/me`, authHeaders(token));
    check(res, { 'me 200': (r) => r.status === 200 });
  }

  sleep(1);
}
