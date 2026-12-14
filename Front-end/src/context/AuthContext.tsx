/**
 * Provider d'authentification global.
 *
 * Au montage, tente de restaurer la session à partir du jeton stocké
 * (`/auth/me`). Toute erreur est considérée comme « non connecté » : un
 * jeton expiré est alors purgé par le client HTTP.
 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import * as authApi from '../api/auth'
import { AUTH_EXPIRED_EVENT } from '../api/client'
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
  const [sessionExpired, setSessionExpired] = useState(false)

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

  // Le client HTTP signale les 401 hors authentification : on purge l'état.
  useEffect(() => {
    const handleExpired = () => {
      setUser(null)
      setSessionExpired(true)
    }
    window.addEventListener(AUTH_EXPIRED_EVENT, handleExpired)
    return () => window.removeEventListener(AUTH_EXPIRED_EVENT, handleExpired)
  }, [])

  const clearSessionExpired = useCallback(() => {
    setSessionExpired(false)
  }, [])

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      loading,
      sessionExpired,
      clearSessionExpired,
      signIn: async (email, password) => {
        const u = await authApi.login(email, password)
        setUser(u)
        setSessionExpired(false)
        return u
      },
      register: async (email, password) => {
        // Pas de setUser : l'utilisateur se connecte explicitement sur /login.
        return authApi.register(email, password)
      },
      signOut: () => {
        authApi.logout()
        setUser(null)
        setSessionExpired(false)
      },
    }),
    [user, loading, sessionExpired, clearSessionExpired],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
