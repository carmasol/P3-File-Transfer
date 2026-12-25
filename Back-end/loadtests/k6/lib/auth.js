import http from 'k6/http';

import { BASE_URL, SEED } from '../config.js';

/**
 * Connexion via la vraie route (un scrypt par appel). On ne le fait qu'une
 * fois par VU, dans le setup, jamais à chaque itération.
 */
export function loginMany(count) {
  const users = SEED.users.slice(0, Math.min(count, SEED.users.length));
  const responses = http.batch(
    users.map((user) => ({
      method: 'POST',
      url: `${BASE_URL}/auth/login`,
      body: JSON.stringify({
        email: user.email,
        password: SEED.userPassword,
      }),
      params: { headers: { 'Content-Type': 'application/json' } },
    })),
  );

  const tokens = [];
  for (const res of responses) {
    if (res.status !== 200) {
      throw new Error(`connexion impossible : HTTP ${res.status} ${res.body}`);
    }
    tokens.push(res.json('token'));
  }
  return tokens;
}

/** En-têtes d'authentification pour une requête protégée. */
export function authHeaders(token) {
  return { headers: { Authorization: `Bearer ${token}` } };
}
