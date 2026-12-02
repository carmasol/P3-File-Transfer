/**
 * Écran de connexion.
 *
 * La validation est faite côté client avec le même schéma Zod que le
 * back-end ; les erreurs sont associées aux champs et le focus est déplacé
 * sur le premier champ invalide (WCAG 3.3.1).
 */
import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Header } from '../components/Header'
import { Button } from '../components/Button'
import { Callout } from '../components/Callout'
import { Input } from '../components/Form'
import { useAuth } from '../context/useAuth'
import { loginSchema, toFieldErrors } from '../lib/schemas/auth'
import type { FieldErrors } from '../lib/schemas/auth'
import './auth.css'

/** Formulaire de connexion contrôlé. */
export function Login() {
  const { signIn } = useAuth()
  const navigate = useNavigate()

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    setError('')

    // Validation Zod : email au format valide, mot de passe non vide.
    const result = loginSchema.safeParse({ email, password })
    if (!result.success) {
      const errors = toFieldErrors(result.error)
      setFieldErrors(errors)
      // Amène l'utilisateur directement sur le champ à corriger.
      const firstInvalid = (['email', 'password'] as const).find((field) => errors[field])
      if (firstInvalid) document.getElementById(`login-${firstInvalid}`)?.focus()
      if (!Object.keys(errors).length) {
        setError(result.error.issues[0]?.message ?? 'Formulaire invalide.')
      }
      return
    }
    setFieldErrors({})

    setBusy(true)
    try {
      // `signIn` persiste le jeton et met à jour l'utilisateur global.
      await signIn(result.data.email, result.data.password)
      navigate('/mes-fichiers')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Connexion impossible.')
    } finally {
      // Toujours relâcher l'état de chargement, même en cas d'échec.
      setBusy(false)
    }
  }

  return (
    <div className="app-gradient">
      <Header />

      <main className="app-gradient__body" id="contenu" tabIndex={-1}>
        <form className="card auth__card" onSubmit={handleSubmit} noValidate aria-labelledby="login-title">
          <h1 className="card__title" id="login-title">Connexion</h1>

          <Input
            id="login-email"
            label="Email"
            type="email"
            placeholder="Saisissez votre email"
            autoComplete="email"
            required
            value={email}
            error={fieldErrors.email}
            onChange={(e) => setEmail(e.target.value)}
          />

          <Input
            id="login-password"
            label="Mot de passe"
            type="password"
            placeholder="Saisissez votre mot de passe"
            autoComplete="current-password"
            required
            value={password}
            error={fieldErrors.password}
            onChange={(e) => setPassword(e.target.value)}
          />

          {error && <Callout tone="error">{error}</Callout>}

          <div className="card__footer auth__footer">
            <Link className="card__link" to="/signup">
              Créer un compte
            </Link>
            <Button type="submit" block loading={busy}>
              Connexion
            </Button>
          </div>
        </form>
      </main>

      <footer className="copyright">Copyright DataShare® 2025</footer>
    </div>
  )
}
