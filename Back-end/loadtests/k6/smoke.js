import http from 'k6/http';
import { check, sleep } from 'k6';

import { BASE_URL, randomShare } from './config.js';
import { authHeaders, loginMany } from './lib/auth.js';

/**
 * Vérifie que la stack répond avant de charger : liste protégée et
 * métadonnées d'un partage. À lancer en premier, après le seed.
 */
export const options = {
  setupTimeout: '120s',
  vus: 1,
  duration: '30s',
  thresholds: {
    http_req_failed: ['rate==0'],
    http_req_duration: ['p(95)<500'],
  },
};

export function setup() {
  const [token] = loginMany(1);
  return { token };
}

export default function (data) {
  const mine = http.get(`${BASE_URL}/files/mine`, authHeaders(data.token));
  check(mine, { 'mine 200': (r) => r.status === 200 });

  const share = randomShare();
  const info = http.get(`${BASE_URL}/files/share/${share.token}`);
  check(info, { 'partage 200': (r) => r.status === 200 });

  sleep(1);
}
