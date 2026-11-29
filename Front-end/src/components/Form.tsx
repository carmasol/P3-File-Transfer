import type { InputHTMLAttributes, SelectHTMLAttributes } from 'react'
import './form.css'

type InputProps = InputHTMLAttributes<HTMLInputElement> & {
  label?: string
  /** Message d'erreur affiché sous le champ (validation Zod). */
  error?: string
}

export function Input({ label, id, className = '', error, ...rest }: InputProps) {
  const errorId = error && id ? `${id}-error` : undefined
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
        aria-describedby={errorId}
        {...rest}
      />
      {error && (
        <p className="field__error" id={errorId} role="alert">
          {error}
        </p>
      )}
    </div>
  )
}

type SelectProps = SelectHTMLAttributes<HTMLSelectElement> & {
  label?: string
  /** Message d'erreur affiché sous le champ (validation Zod). */
  error?: string
}

export function Select({ label, id, className = '', error, children, ...rest }: SelectProps) {
  const errorId = error && id ? `${id}-error` : undefined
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
        aria-describedby={errorId}
        {...rest}
      >
        {children}
      </select>
      {error && (
        <p className="field__error" id={errorId} role="alert">
          {error}
        </p>
      )}
    </div>
  )
}
