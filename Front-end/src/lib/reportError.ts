/**
 * Point d'entrée unique pour la remontée d'erreurs.
 *
 * En développement, l'erreur complète est écrite dans la console. En
 * production, aucun détail n'est exposé : `getConfig().errorDsn` permettra de
 * brancher Sentry/GlitchTip plus tard sans modifier les appelants.
 */
import { toAppError } from '../api/errors'

export type ErrorReportContext = {
  /** Zone fonctionnelle (ex. « files-list », « react-boundary »). */
  scope?: string
  /** Pile React fournie par `componentDidCatch`. */
  componentStack?: string | null
  /** Contexte additionnel non sensible (route, méthode…). */
  extra?: Record<string, unknown>
}

export function reportError(error: unknown, context: ErrorReportContext = {}): void {
  if (!import.meta.env.DEV) {
    // Aucun SDK installé : brancher ici un collecteur via VITE_ERROR_DSN.
    return
  }

  const appError = toAppError(error)
  const status = appError.status ? ` (HTTP ${appError.status})` : ''

  // eslint-disable-next-line no-console
  console.error(
    `[DataShare][${context.scope ?? 'app'}] ${appError.kind}${status}`,
    error,
    context,
  )
}
