/**
 * Fabriques de données pour les tests E2E.
 *
 * Les dates sont toujours calculées relativement à l'exécution : les fixtures
 * ne « périment » donc jamais, contrairement à des JSON statiques.
 */

const DAY_MS = 24 * 60 * 60 * 1000

/** Utilisateur de test (les champs non fournis ont des valeurs par défaut). */
export type TestUser = {
  id: string
  email: string
  name?: string
}

/** Fichier tel que renvoyé par `GET /files/mine`. */
export type TestShareFile = {
  id: string
  name: string
  mimeType: string
  sizeBytes: number
  uploadedAt: string
  expiresAt: string
  status: 'active' | 'expired'
  hasPassword: boolean
  shareToken: string
}

/** Métadonnées telles que renvoyées par `GET /files/share/:token`. */
export type TestShareInfo = {
  name: string
  mimeType: string
  sizeBytes: number
  expiresAt: string
  expired: boolean
  requiresPassword: boolean
}

/** Date ISO à J+n (n négatif pour le passé). */
export function inDays(days: number): string {
  return new Date(Date.now() + days * DAY_MS).toISOString()
}

/** Construit un utilisateur de test. */
export function makeUser(overrides: Partial<TestUser> = {}): TestUser {
  return {
    id: 'user-1',
    email: 'jeanne@example.com',
    name: 'Jeanne',
    ...overrides,
  }
}

/** Construit un fichier actif de 1,5 Ko expirant dans 7 jours. */
export function makeShareFile(overrides: Partial<TestShareFile> = {}): TestShareFile {
  return {
    id: 'file-1',
    name: 'rapport.pdf',
    mimeType: 'application/pdf',
    sizeBytes: 1536,
    uploadedAt: inDays(-1),
    expiresAt: inDays(7),
    status: 'active',
    hasPassword: false,
    shareToken: 'share-token-1',
    ...overrides,
  }
}

/** Construit des métadonnées de partage public (sans mot de passe). */
export function makeShareInfo(overrides: Partial<TestShareInfo> = {}): TestShareInfo {
  return {
    name: 'rapport.pdf',
    mimeType: 'application/pdf',
    sizeBytes: 1536,
    expiresAt: inDays(7),
    expired: false,
    requiresPassword: false,
    ...overrides,
  }
}
