/**
 * Configuration runtime de l'application.
 *
 * Les valeurs viennent des variables `VITE_*` puis peuvent être surchargées
 * avant le montage via `window.__DATASHARE_CONFIG__` (démo, tests E2E).
 */
export type AppRuntimeConfig = {
  /** Délai maximal des requêtes classiques (ms). */
  apiTimeoutMs?: number
  /** Délai maximal des téléversements multipart (ms). */
  apiUploadTimeoutMs?: number
  /** Nombre de nouvelles tentatives automatiques sur les GET. */
  apiRetryCount?: number
  /** DSN du collecteur d'erreurs (optionnel, non branché par défaut). */
  errorDsn?: string
}

declare global {
  interface Window {
    /** Surcharge de configuration injectée avant le montage React. */
    __DATASHARE_CONFIG__?: AppRuntimeConfig
  }
}

const env = import.meta.env

/** Valeurs par défaut lues au chargement du bundle. */
const fromEnv = {
  apiTimeoutMs: Number(env.VITE_API_TIMEOUT_MS) || 20_000,
  apiUploadTimeoutMs: Number(env.VITE_API_UPLOAD_TIMEOUT_MS) || 60_000,
  apiRetryCount: Number(env.VITE_API_RETRY_COUNT) || 1,
  errorDsn: (env.VITE_ERROR_DSN as string | undefined) || undefined,
} as const

export type ResolvedConfig = {
  apiTimeoutMs: number
  apiUploadTimeoutMs: number
  apiRetryCount: number
  errorDsn?: string
}

/** Résout la configuration effective (runtime prioritaire sur l'environnement). */
export function getConfig(): ResolvedConfig {
  const runtime = typeof window === 'undefined' ? undefined : window.__DATASHARE_CONFIG__

  return {
    apiTimeoutMs: runtime?.apiTimeoutMs ?? fromEnv.apiTimeoutMs,
    apiUploadTimeoutMs: runtime?.apiUploadTimeoutMs ?? fromEnv.apiUploadTimeoutMs,
    apiRetryCount: runtime?.apiRetryCount ?? fromEnv.apiRetryCount,
    errorDsn: runtime?.errorDsn ?? fromEnv.errorDsn,
  }
}
