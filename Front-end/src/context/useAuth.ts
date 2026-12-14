/**
 * Hook d'accès au contexte d'authentification.
 *
 * Centralise la vérification de présence du provider : les composants
 * n'ont jamais à gérer un contexte potentiellement `null`.
 */
import { useContext } from 'react'
import { AuthContext } from './authTypes'
import type { AuthContextValue } from './authTypes'

/**
 * Renvoie la valeur du contexte d'authentification.
 *
 * @throws {Error} si le hook est utilisé en dehors de `<AuthProvider>`.
 */
export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) {
    throw new Error('useAuth doit être utilisé dans <AuthProvider>')
  }
  return ctx
}
