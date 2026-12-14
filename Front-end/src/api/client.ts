/**
 * Client HTTP minimal pour le back-end NestJS.
 *
 * Toutes les requêtes passent par le préfixe `/api` (proxy Vite en dev) et
 * joignent automatiquement le jeton JWT stocké dans le localStorage.
 *
 * Gestion d'erreurs :
 * - timeout configurable (20 s par défaut, 60 s pour les uploads) ;
 * - nouvelle tentative automatique sur les GET en cas de réseau/5xx ;
 * - normalisation en `AppError` (messages français, statut, catégorie) ;
 * - 401 hors authentification → purge du jeton + événement global.
 */
import { getConfig } from '../config'
import { extractServerMessage, fromResponse, invalidResponseError, toAppError } from './errors'

/** Préfixe commun à toutes les routes (redirigé vers NestJS par Vite). */
const BASE_URL = '/api'

/** Événement émis quand une requête authentifiée reçoit un 401. */
export const AUTH_EXPIRED_EVENT = 'datashare:auth-expired'

type BaseRequestOptions = RequestInit & {
  /** Délai maximal (ms), sinon `apiTimeoutMs`. */
  timeoutMs?: number
  /** Nombre de nouvelles tentatives (GET uniquement par défaut). */
  retries?: number
  /** Ne pas déclencher l'expiration de session (ex. /auth/login). */
  skipAuthExpiry?: boolean
}

type JsonRequestOptions = BaseRequestOptions & {
  /** Corps JSON sérialisé automatiquement. */
  json?: unknown
}

/** Les routes d'authentification gèrent leurs 401 comme des erreurs métier. */
function isAuthPath(path: string): boolean {
  return path.startsWith('/auth/')
}

/** Seules les méthodes idempotentes sont rejouées automatiquement. */
function allowsAutomaticRetry(method: string): boolean {
  const normalized = method.toUpperCase()
  return normalized === 'GET' || normalized === 'HEAD'
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms)
  })
}

/**
 * Fusionne un timeout avec un éventuel signal externe.
 * Le timeout est levé sous forme de `DOMException` nommée `TimeoutError`.
 */
function createTimeoutSignal(timeoutMs: number, external?: AbortSignal | null) {
  const controller = new AbortController()
  const timer = window.setTimeout(() => {
    controller.abort(new DOMException('Délai dépassé', 'TimeoutError'))
  }, timeoutMs)

  const forwardAbort = () => controller.abort(external?.reason)
  if (external) {
    if (external.aborted) {
      forwardAbort()
    } else {
      external.addEventListener('abort', forwardAbort, { once: true })
    }
  }

  return {
    signal: controller.signal,
    cleanup: () => {
      window.clearTimeout(timer)
      external?.removeEventListener('abort', forwardAbort)
    },
  }
}

type FetchPolicy = {
  timeoutMs: number
  retries: number
}

/** Exécute `fetch` avec timeout et retry contrôlé. */
async function fetchWithPolicy(
  path: string,
  init: RequestInit,
  policy: FetchPolicy,
): Promise<Response> {
  const { signal: externalSignal, ...rest } = init
  let attempt = 0

  for (;;) {
    const { signal, cleanup } = createTimeoutSignal(policy.timeoutMs, externalSignal)

    try {
      const response = await fetch(`${BASE_URL}${path}`, { ...rest, signal })

      if (response.status >= 500 && attempt < policy.retries) {
        // Libère la connexion avant de rejouer la requête.
        await response.body?.cancel().catch(() => undefined)
        attempt += 1
        await delay(300 * attempt)
        continue
      }

      return response
    } catch (error) {
      const appError = toAppError(error)
      if (appError.retryable && attempt < policy.retries) {
        attempt += 1
        await delay(300 * attempt)
        continue
      }
      throw appError
    } finally {
      cleanup()
    }
  }
}

/** Lit le corps en respectant le content-type (JSON, texte, 204). */
async function readBody(response: Response): Promise<unknown> {
  if (response.status === 204) {
    return undefined
  }

  const text = await response.text()
  if (!text) {
    return undefined
  }

  const contentType = response.headers.get('content-type') ?? ''
  if (contentType.includes('json')) {
    try {
      return JSON.parse(text) as unknown
    } catch {
      throw invalidResponseError()
    }
  }

  return text
}

/** Purge la session et prévient l'application (une seule fois par 401). */
function notifyAuthExpired(): void {
  if (!getToken()) {
    return
  }
  setToken(null)
  window.dispatchEvent(new Event(AUTH_EXPIRED_EVENT))
}

/** Construit les en-têtes communs (JSON + Bearer). */
function buildHeaders(token: string | null, headers?: HeadersInit): HeadersInit {
  return {
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...headers,
  }
}

/**
 * Requête JSON générique.
 *
 * @param path Chemin relatif à `/api` (ex. `/auth/login`).
 * @param options Options `fetch` + `json` / timeout / retries.
 * @returns Le corps de réponse désérialisé.
 * @throws {AppError} en cas d'erreur réseau, timeout ou statut non 2xx.
 */
export async function request<T>(path: string, options: JsonRequestOptions = {}): Promise<T> {
  const { json, headers, timeoutMs, retries, skipAuthExpiry, ...rest } = options
  const method = (rest.method ?? 'GET').toUpperCase()
  const token = getToken()
  const config = getConfig()

  const response = await fetchWithPolicy(
    path,
    {
      ...rest,
      method,
      headers: {
        ...(json !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...buildHeaders(token, headers),
      },
      body: json !== undefined ? JSON.stringify(json) : rest.body,
    },
    {
      timeoutMs: timeoutMs ?? config.apiTimeoutMs,
      retries: retries ?? (allowsAutomaticRetry(method) ? config.apiRetryCount : 0),
    },
  )

  let data: unknown
  let bodyError: unknown
  try {
    data = await readBody(response)
  } catch (error) {
    bodyError = error
  }

  if (!response.ok) {
    if (response.status === 401 && !skipAuthExpiry && !isAuthPath(path)) {
      notifyAuthExpired()
    }
    throw fromResponse(response.status, extractServerMessage(data), data)
  }

  if (bodyError) {
    throw toAppError(bodyError)
  }

  // 204 No Content : pas de corps à désérialiser.
  return data as T
}

/**
 * Requête binaire (téléchargement de fichier).
 *
 * @returns Le blob renvoyé par l'API.
 * @throws {AppError} en cas d'erreur réseau, timeout ou statut non 2xx.
 */
export async function requestBlob(
  path: string,
  options: BaseRequestOptions = {},
): Promise<Blob> {
  const { timeoutMs, retries, skipAuthExpiry, ...rest } = options
  const method = (rest.method ?? 'GET').toUpperCase()
  const token = getToken()
  const config = getConfig()

  const response = await fetchWithPolicy(
    path,
    {
      ...rest,
      method,
      headers: buildHeaders(token, rest.headers),
    },
    {
      timeoutMs: timeoutMs ?? config.apiUploadTimeoutMs,
      retries: retries ?? (allowsAutomaticRetry(method) ? config.apiRetryCount : 0),
    },
  )

  if (!response.ok) {
    const data = await readBody(response).catch(() => undefined)
    if (response.status === 401 && !skipAuthExpiry && !isAuthPath(path)) {
      notifyAuthExpired()
    }
    throw fromResponse(response.status, extractServerMessage(data), data)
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
