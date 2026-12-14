/**
 * Champs de formulaire accessibles (label, aide, erreur).
 *
 * `aria-describedby` relie le champ à son aide et/ou à son message d'erreur
 * pour que les lecteurs d'écran annoncent le contexte (WCAG 3.3.1 / 3.3.2).
 */
import type { InputHTMLAttributes, SelectHTMLAttributes } from 'react'
import './form.css'

type FieldA11yProps = {
  /** Message d'erreur affiché sous le champ (validation Zod). */
  error?: string
  /** Aide persistante affichée sous le champ (ex. « 8 caractères minimum »). */
  hint?: string
}

/** Construit la liste des ids référencés par `aria-describedby`. */
function describedBy(id: string | undefined, hasError: boolean, hint?: string): string | undefined {
  if (!id) return undefined
  const ids = [hasError ? `${id}-error` : null, hint ? `${id}-hint` : null].filter(Boolean)
  return ids.length ? ids.join(' ') : undefined
}

type InputProps = InputHTMLAttributes<HTMLInputElement> &
  FieldA11yProps & {
    label?: string
  }

/** Champ texte avec label, aide persistante et erreur de validation. */
export function Input({ label, id, className = '', error, hint, required, ...rest }: InputProps) {
  const helpId = hint && id ? `${id}-hint` : undefined
  return (
    <div className={`field ${className}`}>
      {label && (
        <label className="field__label" htmlFor={id}>
          {label}
        </label>
      )}
      <input
        id={id}
        className={`field__input${error ? ' field__input--invalid' : ''}`}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(id, Boolean(error), hint)}
        required={required}
        {...rest}
      />
      {hint && (
        <p className="field__hint" id={helpId}>
          {hint}
        </p>
      )}
      {error && (
        <p className="field__error" id={id ? `${id}-error` : undefined} role="alert">
          {error}
        </p>
      )}
    </div>
  )
}

type SelectProps = SelectHTMLAttributes<HTMLSelectElement> &
  FieldA11yProps & {
    label?: string
  }

/** Liste déroulante avec label, aide et erreur (mêmes garanties que `Input`). */
export function Select({ label, id, className = '', error, hint, required, children, ...rest }: SelectProps) {
  const helpId = hint && id ? `${id}-hint` : undefined
  return (
    <div className={`field ${className}`}>
      {label && (
        <label className="field__label" htmlFor={id}>
          {label}
        </label>
      )}
      <select
        id={id}
        className={`field__select${error ? ' field__input--invalid' : ''}`}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(id, Boolean(error), hint)}
        required={required}
        {...rest}
      >
        {children}
      </select>
      {hint && (
        <p className="field__hint" id={helpId}>
          {hint}
        </p>
      )}
      {error && (
        <p className="field__error" id={id ? `${id}-error` : undefined} role="alert">
          {error}
        </p>
      )}
    </div>
  )
}
