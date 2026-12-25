import http from 'k6/http';
import { check, sleep } from 'k6';

import { BASE_URL, randomShare } from './config.js';

/**
 * Téléchargement public : 90 % petits fichiers, 10 % gros (5 Mo par défaut).
 * On suit le temps d'attente (http_req_waiting = TTFB) car le corps
 * domine la durée totale.
 */
export const options = {
  stages: [
    { duration: '30s', target: 10 },
    { duration: '1m', target: 30 },
    { duration: '30s', target: 0 },
  ],
  thresholds: {
    http_req_failed: ['rate<0.01'],
    http_req_waiting: ['p(95)<800'],
  },
};

export default function () {
  const share =
    Math.random() < 0.1 ? randomShare({ big: true }) : randomShare();
  const headers = share.password
    ? { 'X-File-Password': share.password }
    : {};

  const res = http.post(
    `${BASE_URL}/files/share/${share.token}/download`,
    null,
    { headers },
  );
  check(res, { 'téléchargement 200': (r) => r.status === 200 });

  sleep(1);
}
