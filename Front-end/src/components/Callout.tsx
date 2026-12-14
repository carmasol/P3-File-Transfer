/**
 * Message d'information, d'avertissement ou d'erreur.
 *
 * - `error` → `role="alert"` (annonce assertive immédiate).
 * - `info` / `warning` → `role="status"` (annonce polie), WCAG 4.1.3.
 */
import type { ReactNode } from 'react'
import { AlertIcon, InfoIcon, WarningIcon } from './icons'
import './callout.css'

type Tone = 'info' | 'warning' | 'error'

/** Icône décorative associée à chaque tonalité (masquée aux lecteurs d'écran). */
const icons: Record<Tone, ReactNode> = {
  info: <InfoIcon size={15} />,
  warning: <WarningIcon size={15} />,
  error: <AlertIcon size={15} />,
}

type CalloutProps = {
  tone?: Tone
  children: ReactNode
}

/**
 * Message d'information ou d'erreur.
 * - `error` → `role="alert"` (annonce immédiate « assertive »).
 * - `info` / `warning` → `role="status"` (annonce polie), WCAG 4.1.3.
 */
/** Conteneur d'annonce accessible, rendu avec la bonne sémantique ARIA. */
export function Callout({ tone = 'info', children }: CalloutProps) {
  return (
    <div
      className={`callout callout--${tone}`}
      role={tone === 'error' ? 'alert' : 'status'}
      aria-live={tone === 'error' ? 'assertive' : 'polite'}
      aria-atomic="true"
    >
      <span className="callout__icon" aria-hidden>
        {icons[tone]}
      </span>
      <span>{children}</span>
    </div>
  )
}
