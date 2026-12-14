/**
 * Bouton réutilisable (variantes, tailles, état de chargement).
 *
 * Pendant un chargement, le bouton conserve le focus : on utilise
 * `aria-disabled` plutôt que `disabled`, et `aria-busy` pour les lecteurs
 * d'écran (WCAG 4.1.3).
 */
import type { ButtonHTMLAttributes, ReactNode } from 'react'
import './button.css'

type Variant = 'primary' | 'dark' | 'ghost' | 'danger'
type Size = 'sm' | 'md'

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant
  size?: Size
  block?: boolean
  icon?: ReactNode
  loading?: boolean
}

/** Rendu d'un bouton `<button type="button">` avec icône optionnelle. */
export function Button({
  variant = 'primary',
  size = 'md',
  block = false,
  icon,
  loading = false,
  className = '',
  children,
  disabled,
  onClick,
  ...rest
}: ButtonProps) {
  const classes = [
    'btn',
    `btn--${variant}`,
    `btn--${size}`,
    block ? 'btn--block' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <button
      type="button"
      className={classes}
      // Pendant un chargement, on garde le focus : `aria-disabled` au lieu de `disabled`.
      disabled={disabled}
      aria-busy={loading || undefined}
      aria-disabled={loading && !disabled ? true : undefined}
      onClick={(event) => {
        // Un clic pendant le chargement est ignoré sans désactiver le bouton
        // (le focus et l'annonce `aria-busy` restent actifs).
        if (loading) {
          event.preventDefault()
          return
        }
        onClick?.(event)
      }}
      {...rest}
    >
      {loading ? <span className="btn__spinner" aria-hidden /> : icon}
      {children && (
        <span>
          {children}
          {loading && <span className="sr-only"> — chargement en cours</span>}
        </span>
      )}
    </button>
  )
}
