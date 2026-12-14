/** Bandeau global affiché lorsque le navigateur n'a plus de connexion. */
import { useOnlineStatus } from '../lib/useOnlineStatus'
import './feedback.css'

export function OfflineBanner() {
  const online = useOnlineStatus()

  if (online) {
    return null
  }

  return (
    <div className="offline-banner" role="status" aria-live="polite">
      Vous êtes hors ligne — les actions réseau sont indisponibles.
    </div>
  )
}
