/** Suivi de l'état réseau du navigateur (`online` / `offline`). */
import { useEffect, useState } from 'react'

/**
 * Renvoie `true` tant que le navigateur se déclare connecté.
 *
 * Les événements `online` / `offline` sont écoutés pour réagir aux coupures
 * sans rechargement de page.
 */
export function useOnlineStatus(): boolean {
  const [online, setOnline] = useState(() => {
    return typeof navigator === 'undefined' ? true : navigator.onLine
  })

  useEffect(() => {
    const handleOnline = () => setOnline(true)
    const handleOffline = () => setOnline(false)

    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)

    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
    }
  }, [])

  return online
}
