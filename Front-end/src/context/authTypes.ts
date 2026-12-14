/**
 * Contrat du contexte d'authentification.
 *
 * Séparé du provider pour que les hooks et les composants puissent importer
 * les types sans créer de cycle d'imports.
 */
import { createContext } from 'react'
import type { User } from '../api/types'

/** Valeur exposée par `AuthContext` (utilisateur courant + actions). */
export type AuthContextValue = {
  /** Utilisateur connecté, ou `null` tant que la session n'est pas établie. */
  user: User | null
  /** `true` pendant la restauration initiale de la session (`/auth/me`). */
  loading: boolean
  /** Vrai après un 401 sur une requête authentifiée (jeton expiré). */
  sessionExpired: boolean
  /** Connexion : renvoie l'utilisateur et bascule l'état global. */
  signIn: (email: string, password: string) => Promise<User>
  /** Crée le compte sans ouvrir de session (connexion explicite ensuite). */
  register: (email: string, password: string) => Promise<User>
  /** Déconnexion locale (supprime le jeton). */
  signOut: () => void
  /** Réarme l'état « session expirée » après reconnexion. */
  clearSessionExpired: () => void
}

/**
 * `null` par défaut : permet à `useAuth` de détecter un usage hors provider
 * et d'échouer avec un message explicite plutôt qu'avec un objet incomplet.
 */
export const AuthContext = createContext<AuthContextValue | null>(null)
