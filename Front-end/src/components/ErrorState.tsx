/**
 * Message d'erreur réutilisable avec action de relance.
 *
 * Le conteneur reçoit le focus à l'apparition de l'erreur pour que les
 * lecteurs d'écran et les utilisateurs clavier soient informés (WCAG 4.1.3).
 */
import { useEffect, useRef } from 'react'
import { Button } from './Button'
import { Callout } from './Callout'
import './feedback.css'

type ErrorStateProps = {
  message: string
  /** Relance l'action en échec (optionnel). */
  onRetry?: () => void
  retryLabel?: string
  className?: string
}

export function ErrorState({
  message,
  onRetry,
  retryLabel = 'Réessayer',
  className = '',
}: ErrorStateProps) {
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    containerRef.current?.focus()
  }, [message])

  return (
    <div
      ref={containerRef}
      className={`error-state ${className}`.trim()}
      tabIndex={-1}
    >
      <Callout tone="error">{message}</Callout>
      {onRetry && (
        <Button variant="ghost" size="sm" onClick={onRetry}>
          {retryLabel}
        </Button>
      )}
    </div>
  )
}
