import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Header } from '../components/Header'
import { Button } from '../components/Button'
import { Callout } from '../components/Callout'
import { Input } from '../components/Form'
import { useAuth } from '../context/useAuth'
import { signupSchema, toFieldErrors } from '../lib/schemas/auth'
import type { FieldErrors } from '../lib/schemas/auth'
import './auth.css'

export function Signup() {
  const { signUp } = useAuth()
  const navigate = useNavigate()

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    setError('')

    // Validation Zod : format email, mot de passe >= 8 caractères, confirmation.
    const result = signupSchema.safeParse({ email, password, confirm })
    if (!result.success) {
      const errors = toFieldErrors(result.error)
      setFieldErrors(errors)
      const firstInvalid = (['email', 'password', 'confirm'] as const).find((field) => errors[field])
      if (firstInvalid) document.getElementById(`signup-${firstInvalid}`)?.focus()
      if (!Object.keys(errors).length) {
        setError(result.error.issues[0]?.message ?? 'Formulaire invalide.')
      }
      return
    }
    setFieldErrors({})

    setBusy(true)
    try {
      await signUp(result.data.email, result.data.password)
      navigate('/mes-fichiers')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Création du compte impossible.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="app-gradient">
      <Header />

      <main className="app-gradient__body" id="contenu" tabIndex={-1}>
        <form className="card auth__card" onSubmit={handleSubmit} noValidate aria-labelledby="signup-title">
          <h1 className="card__title" id="signup-title">Créer un compte</h1>

          <Input
            id="signup-email"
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
            id="signup-password"
            label="Mot de passe"
            type="password"
            placeholder="Saisissez votre mot de passe"
            autoComplete="new-password"
            minLength={8}
            required
            hint="8 caractères minimum."
            value={password}
            error={fieldErrors.password}
            onChange={(e) => setPassword(e.target.value)}
          />

          <Input
            id="signup-confirm"
            label="Vérification du mot de passe"
            type="password"
            placeholder="Saisissez à nouveau"
            autoComplete="new-password"
            required
            value={confirm}
            error={fieldErrors.confirm}
            onChange={(e) => setConfirm(e.target.value)}
          />

          {error && <Callout tone="error">{error}</Callout>}

          <div className="card__footer auth__footer">
            <Link className="card__link" to="/login">
              J'ai déjà un compte
            </Link>
            <Button type="submit" block loading={busy}>
              Créer mon compte
            </Button>
          </div>
        </form>
      </main>

      <footer className="copyright">Copyright DataShare® 2025</footer>
    </div>
  )
}
