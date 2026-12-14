/**
 * Écran de connexion.
 *
 * La validation est faite côté client avec le même schéma Zod que le
 * back-end ; les erreurs sont associées aux champs et le focus est déplacé
 * sur le premier champ invalide (WCAG 3.3.1).
 */
import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { Header } from '../components/Header'
import { Button } from '../components/Button'
import { Callout } from '../components/Callout'
import { Input } from '../components/Form'
import { useAuth } from '../context/useAuth'
import { errorMessage, toAppError } from '../api/errors'
import { loginSchema, mapServerFieldErrors, toFieldErrors } from '../lib/schemas/auth'
import type { FieldErrors } from '../lib/schemas/auth'
import './auth.css'

/** Formulaire de connexion contrôlé. */
export function Login() {
  const { signIn, sessionExpired, clearSessionExpired } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()

  const navState = location.state as {
    from?: string
    expired?: boolean
    registered?: boolean
    email?: string
  } | null
  // Figé à l'arrivée : le drapeau global est réarmé après le premier rendu.
  const [showExpired] = useState(() => Boolean(navState?.expired) || sessionExpired)
  // Message de confirmation après une inscription réussie.
  const [showRegistered] = useState(() => Boolean(navState?.registered))
  const redirectTo =
    navState?.from && navState.from.startsWith('/') ? navState.from : '/mes-fichiers'

  useEffect(() => {
    if (sessionExpired) clearSessionExpired()
  }, [sessionExpired, clearSessionExpired])

  // Changement de page (inscription → connexion) : on déplace le focus sur le
  // titre pour que le changement de contexte soit annoncé (WCAG 3.2.1).
  const titleRef = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    if (showRegistered) titleRef.current?.focus()
  }, [showRegistered])

  const [email, setEmail] = useState(() => navState?.email ?? '')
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
      navigate(redirectTo, { replace: true })
    } catch (err) {
      const appError = toAppError(err)

      // Erreurs de validation renvoyées par le back-end : on les rattache aux champs.
      if (appError.kind === 'validation') {
        const details = appError.details as { message?: unknown } | undefined
        const serverErrors = mapServerFieldErrors(details?.message)
        if (Object.keys(serverErrors).length > 0) {
          setFieldErrors(serverErrors)
          const firstInvalid = (['email', 'password'] as const).find(
            (field) => serverErrors[field],
          )
          if (firstInvalid) document.getElementById(`login-${firstInvalid}`)?.focus()
          return
        }
      }

      setError(errorMessage(err))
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
          <h1 className="card__title" id="login-title" ref={titleRef} tabIndex={-1}>
            Connexion
          </h1>

          {showRegistered && (
            <Callout tone="info">
              Votre compte a été créé. Connectez-vous pour continuer.
            </Callout>
          )}

          {showExpired && (
            <Callout tone="info">
              Votre session a expiré. Reconnectez-vous pour continuer.
            </Callout>
          )}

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
