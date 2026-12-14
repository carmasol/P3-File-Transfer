/**
 * Endpoints d'authentification.
 *
 * En mode mock (`VITE_USE_MOCK`), les appels sont routés vers `./mock` pour
 * permettre de développer sans back-end. Sinon, les réponses réelles sont
 * utilisées et le jeton JWT est persisté par `setToken`.
 */
import { request, setToken } from './client'
import { invalidResponseError } from './errors'
import { MOCK, mockCurrentUser, mockLogin, mockLogout, mockRegister } from './mock'
import type { User } from './types'

/** Réponse commune à la connexion et à l'inscription. */
type AuthResponse = { token: string; user: User }

/**
 * Connecte l'utilisateur et stocke le jeton JWT.
 *
 * @throws {AppError} 401 si les identifiants sont invalides.
 */
export async function login(email: string, password: string): Promise<User> {
  if (MOCK) {
    const { user } = await mockLogin(email, password)
    return user
  }
  const data = await request<AuthResponse>('/auth/login', {
    method: 'POST',
    json: { email, password },
  })
  if (!data || typeof data.token !== 'string' || !data.user) {
    throw invalidResponseError()
  }
  setToken(data.token)
  return data.user
}

/**
 * Crée un compte. La session n'est volontairement pas ouverte : l'utilisateur
 * doit se connecter explicitement sur /login (le jeton renvoyé est ignoré).
 *
 * @throws {AppError} 409 si un compte existe déjà avec cet email.
 */
export async function register(email: string, password: string): Promise<User> {
  if (MOCK) {
    const { user } = await mockRegister(email, password)
    return user
  }
  const data = await request<AuthResponse>('/auth/register', {
    method: 'POST',
    json: { email, password },
  })
  if (!data || typeof data.token !== 'string' || !data.user) {
    throw invalidResponseError()
  }
  return data.user
}

/**
 * Restaure la session au démarrage de l'application.
 *
 * Sans jeton local, aucun appel réseau n'est fait (économie et démarrage
 * instantané pour les visiteurs anonymes). Un jeton invalide est purgé.
 */
export async function currentUser(): Promise<User | null> {
  if (MOCK) {
    return mockCurrentUser()
  }
  if (!localStorage.getItem('datashare_token')) return null
  try {
    return await request<User>('/auth/me')
  } catch {
    setToken(null)
    return null
  }
}

/** Déconnexion locale : supprime le jeton (le back-end est sans état). */
export function logout(): void {
  if (MOCK) {
    mockLogout()
    return
  }
  setToken(null)
}
