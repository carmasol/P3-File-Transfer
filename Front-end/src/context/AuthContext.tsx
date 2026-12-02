/**
 * Provider d'authentification global.
 *
 * Au montage, tente de restaurer la session à partir du jeton stocké
 * (`/auth/me`). Toute erreur est considérée comme « non connecté » : un
 * jeton expiré est alors purgé par le client HTTP.
 */
import { useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import * as authApi from '../api/auth'
import type { User } from '../api/types'
import { AuthContext } from './authTypes'
import type { AuthContextValue } from './authTypes'

/**
 * Fournit l'utilisateur courant et les actions d'authentification à l'arbre.
 *
 * `loading` reste vrai le temps de la restauration de session : les écrans
 * protégés peuvent ainsi éviter une redirection prématurée vers /login.
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)

  // Restauration de la session au premier rendu.
  useEffect(() => {
    let cancelled = false
    authApi
      .currentUser()
      .then((u) => {
        if (!cancelled) setUser(u)
      })
      .catch(() => {
        // Jeton invalide ou serveur injoignable : on repart déconnecté.
        if (!cancelled) setUser(null)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  // Mémoïsé pour ne pas recréer les callbacks à chaque rendu des enfants.
  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      loading,
      signIn: async (email, password) => {
        const u = await authApi.login(email, password)
        setUser(u)
        return u
      },
      signUp: async (email, password) => {
        const u = await authApi.register(email, password)
        setUser(u)
        return u
      },
      signOut: () => {
        authApi.logout()
        setUser(null)
      },
    }),
    [user, loading],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
