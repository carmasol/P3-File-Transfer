/**
 * Client HTTP minimal pour le back-end NestJS.
 *
 * Toutes les requêtes passent par le préfixe `/api` (proxy Vite en dev) et
 * joignent automatiquement le jeton JWT stocké dans le localStorage.
 */

/** Erreur applicative enrichie du code HTTP renvoyé par l'API. */
export class ApiError extends Error {
  status: number

  constructor(status: number, message: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

/** Préfixe commun à toutes les routes (redirigé vers NestJS par Vite). */
const BASE_URL = '/api'

/**
 * Requête JSON générique.
 *
 * @param path Chemin relatif à `/api` (ex. `/auth/login`).
 * @param options Options `fetch` + `json` pour sérialiser un corps JSON.
 * @returns Le corps de réponse désérialisé.
 * @throws {ApiError} si le statut HTTP n'est pas 2xx.
 */
export async function request<T>(
  path: string,
  options: RequestInit & { json?: unknown } = {},
): Promise<T> {
  const { json, headers, ...rest } = options

  // Le `Content-Type` n'est ajouté que pour un corps JSON : un FormData
  // doit conserver le boundary généré par le navigateur.
  const response = await fetch(`${BASE_URL}${path}`, {
    ...rest,
    headers: {
      ...(json !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(getToken() ? { Authorization: `Bearer ${getToken()}` } : {}),
      ...headers,
    },
    body: json !== undefined ? JSON.stringify(json) : rest.body,
  })

  if (!response.ok) {
    // NestJS renvoie `{ message: string | string[] }` : on l'expose tel quel
    // pour afficher le vrai motif (validation, conflit, expiration…).
    let message = `Erreur ${response.status}`
    try {
      const data = (await response.json()) as { message?: string | string[] }
      if (data.message) {
        message = Array.isArray(data.message) ? data.message.join(', ') : data.message
      }
    } catch {
      /* réponse non JSON */
    }
    throw new ApiError(response.status, message)
  }

  // 204 No Content : pas de corps à désérialiser.
  if (response.status === 204) {
    return undefined as T
  }

  return (await response.json()) as T
}

/**
 * Requête binaire (téléchargement de fichier).
 *
 * @returns Le blob renvoyé par l'API.
 * @throws {ApiError} si le statut HTTP n'est pas 2xx.
 */
export async function requestBlob(path: string, options: RequestInit = {}): Promise<Blob> {
  const response = await fetch(`${BASE_URL}${path}`, {
    ...options,
    headers: {
      ...(getToken() ? { Authorization: `Bearer ${getToken()}` } : {}),
      ...options.headers,
    },
  })
  if (!response.ok) {
    let message = 'Téléchargement impossible'
    try {
      const data = (await response.json()) as { message?: string | string[] }
      if (data.message) {
        message = Array.isArray(data.message) ? data.message.join(', ') : data.message
      }
    } catch {
      /* réponse non JSON */
    }
    throw new ApiError(response.status, message)
  }
  return response.blob()
}

/** Lit le jeton JWT courant (ou `null` si déconnecté). */
export function getToken(): string | null {
  return localStorage.getItem('datashare_token')
}

/** Persiste ou supprime le jeton JWT selon la valeur reçue. */
export function setToken(token: string | null): void {
  if (token) {
    localStorage.setItem('datashare_token', token)
  } else {
    localStorage.removeItem('datashare_token')
  }
}
