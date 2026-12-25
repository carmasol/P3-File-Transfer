// Configuration commune des scénarios k6.
// L'URL cible peut être surchargée par --env BASE_URL=http://...
export const BASE_URL = __ENV.BASE_URL || 'http://localhost:3100';

// Jeu de données produit par loadtests/seed.mjs (users + partages).
export const SEED = JSON.parse(open('../.seed.json'));

/** Un jeton de partage au hasard (petits ou gros fichiers). */
export function randomShare({ big = false } = {}) {
  const pool = big
    ? SEED.shares.filter((s) => s.big)
    : SEED.shares.filter((s) => !s.big);
  return pool[Math.floor(Math.random() * pool.length)];
}

/** Un utilisateur de test au hasard. */
export function randomUser() {
  return SEED.users[Math.floor(Math.random() * SEED.users.length)];
}
