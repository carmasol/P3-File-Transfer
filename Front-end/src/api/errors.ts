/**
 * Normalisation des erreurs côté interface.
 *
 * Toute erreur (réseau, timeout, HTTP, inconnue) est convertie en `AppError`
 * avec un `kind` stable et un message français destiné à l'utilisateur. Les
 * pages n'ont ainsi jamais à afficher de message technique brut.
 */

/** Catégories d'erreur utilisées par l'UI et les politiques de retry. */
export type ErrorKind =
  | 'network'
  | 'timeout'
  | 'unauthorized'
  | 'forbidden'
  | 'not_found'
  | 'conflict'
  | 'validation'
  | 'too_large'
  | 'unsupported'
  | 'rate_limit'
  | 'server'
  | 'unknown'

/** Messages par défaut, centralisés (aucun texte technique exposé). */
export const ERROR_MESSAGES: Record<ErrorKind, string> = {
  network: 'Impossible de joindre le serveur. Vérifiez votre connexion puis réessayez.',
  timeout: 'Le serveur met trop de temps à répondre. Réessayez dans un instant.',
  unauthorized: 'Votre session a expiré. Reconnectez-vous pour continuer.',
  forbidden: "Vous n'avez pas les droits pour effectuer cette action.",
  not_found: "Cet élément n'existe pas ou n'est plus disponible.",
  conflict: 'Cette action entre en conflit avec des données existantes.',
  validation: 'Les informations saisies sont invalides.',
  too_large: 'Le fichier est trop volumineux : 1 Go maximum.',
  unsupported: "Ce format de fichier n'est pas pris en charge.",
  rate_limit: 'Trop de tentatives. Réessayez dans quelques instants.',
  server: 'Une erreur est survenue côté serveur. Réessayez dans un instant.',
  unknown: 'Une erreur inattendue est survenue. Réessayez.',
}

/** Erreurs pour lesquelles une nouvelle tentative automatique est pertinente. */
const RETRYABLE_KINDS: ReadonlySet<ErrorKind> = new Set(['network', 'timeout', 'server'])

export type AppErrorOptions = {
  status?: number
  details?: unknown
  retryable?: boolean
  cause?: unknown
}

/** Erreur applicative enrichie (catégorie, statut HTTP, détails serveur). */
export class AppError extends Error {
  readonly kind: ErrorKind
  readonly status?: number
  readonly details?: unknown
  readonly retryable: boolean

  constructor(kind: ErrorKind, message: string, options: AppErrorOptions = {}) {
    super(message)
    this.name = 'AppError'
    this.kind = kind
    this.status = options.status
    this.details = options.details
    this.retryable = options.retryable ?? RETRYABLE_KINDS.has(kind)
    if (options.cause !== undefined) {
      this.cause = options.cause
    }
  }
}

/** Convertit un statut HTTP en catégorie d'erreur. */
export function kindFromStatus(status: number): ErrorKind {
  if (status === 400) return 'validation'
  if (status === 401) return 'unauthorized'
  if (status === 403) return 'forbidden'
  if (status === 404 || status === 410) return 'not_found'
  if (status === 409) return 'conflict'
  if (status === 413) return 'too_large'
  if (status === 415) return 'unsupported'
  if (status === 429) return 'rate_limit'
  if (status >= 500) return 'server'
  return 'unknown'
}

/** Extrait le message d'une réponse NestJS (`{ message: string | string[] }`). */
export function extractServerMessage(data: unknown): string | undefined {
  if (typeof data === 'string') {
    return data.trim() || undefined
  }
  if (!data || typeof data !== 'object') {
    return undefined
  }

  const message = (data as { message?: unknown }).message
  if (typeof message === 'string') {
    return message.trim() || undefined
  }
  if (Array.isArray(message)) {
    const parts = message.filter(
      (item): item is string => typeof item === 'string' && item.trim() !== '',
    )
    return parts.length ? parts.join(' ') : undefined
  }

  const error = (data as { error?: unknown }).error
  return typeof error === 'string' && error.trim() ? error : undefined
}

/**
 * Construit une `AppError` à partir d'une réponse HTTP.
 *
 * Le message serveur est conservé pour les erreurs métier (4xx), sauf pour
 * les cas où il serait technique ou en anglais (413, 415, 429). Les 5xx
 * restent génériques pour ne pas exposer d'internes.
 */
export function fromResponse(
  status: number,
  serverMessage?: string,
  details?: unknown,
): AppError {
  const kind = kindFromStatus(status)
  const keepServerMessage =
    Boolean(serverMessage) &&
    status < 500 &&
    kind !== 'rate_limit' &&
    kind !== 'too_large' &&
    kind !== 'unsupported'

  return new AppError(kind, keepServerMessage ? (serverMessage as string) : ERROR_MESSAGES[kind], {
    status,
    details,
  })
}

/** Message générique pour une réponse serveur inexploitable. */
export const INVALID_RESPONSE_MESSAGE =
  'La réponse du serveur est illisible. Réessayez dans un instant.'

/** Construit l'erreur « réponse illisible » (parsing ou contrat invalide). */
export function invalidResponseError(): AppError {
  return new AppError('server', INVALID_RESPONSE_MESSAGE)
}

/** Convertit n'importe quelle exception en `AppError` sûre à afficher. */
export function toAppError(error: unknown): AppError {
  if (error instanceof AppError) {
    return error
  }

  if (error instanceof DOMException) {
    if (error.name === 'TimeoutError' || error.name === 'AbortError') {
      return new AppError('timeout', ERROR_MESSAGES.timeout, { cause: error })
    }
  }

  if (error instanceof Error && error.name === 'TimeoutError') {
    return new AppError('timeout', ERROR_MESSAGES.timeout, { cause: error })
  }

  // `fetch` rejette un `TypeError` quand le réseau est indisponible.
  if (error instanceof TypeError) {
    return new AppError('network', ERROR_MESSAGES.network, { cause: error })
  }

  return new AppError('unknown', ERROR_MESSAGES.unknown, { cause: error })
}

/** Message utilisateur associé à une erreur quelconque. */
export function errorMessage(error: unknown): string {
  return error instanceof AppError ? error.message : ERROR_MESSAGES.unknown
}
