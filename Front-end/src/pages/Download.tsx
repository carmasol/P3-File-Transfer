/**
 * Page publique de téléchargement d'un partage.
 *
 * Le token est fourni par l'URL (`/share/:token`). La page charge d'abord
 * les métadonnées, puis permet le téléchargement (avec mot de passe si
 * nécessaire). Elle ne révèle jamais le contenu avant validation serveur.
 */
import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { Header } from '../components/Header'
import { Button } from '../components/Button'
import { Callout } from '../components/Callout'
import { Input } from '../components/Form'
import {
  AlertIcon,
  DownloadIcon,
  FileIcon,
} from '../components/icons'
import { downloadSharedFile, getShareInfo } from '../api/files'
import type { ShareInfo } from '../api/types'
import { formatBytes, formatDate, formatExpiry } from '../lib/format'
import './download.css'

/**
 * Phases d'affichage :
 * - `loading` : métadonnées en cours de chargement ;
 * - `ready` : lien valide, formulaire de téléchargement ;
 * - `expired` : lien expiré (ou signalé comme tel par le serveur) ;
 * - `notfound` : token inconnu / supprimé.
 */
type Phase = 'loading' | 'ready' | 'expired' | 'notfound'

/** Écran de téléchargement d'un fichier partagé. */
export function Download() {
  const { token = '' } = useParams<{ token: string }>()

  const [phase, setPhase] = useState<Phase>('loading')
  const [info, setInfo] = useState<ShareInfo | null>(null)
  const [password, setPassword] = useState('')
  const [passwordError, setPasswordError] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')

  // Chargement initial (et à chaque changement de token via le `key` parent).
  useEffect(() => {
    let cancelled = false
    getShareInfo(token)
      .then((data) => {
        if (cancelled) return
        setInfo(data)
        setPhase(data.expired ? 'expired' : 'ready')
      })
      .catch(() => {
        if (cancelled) return
        // Token inconnu, supprimé ou réseau indisponible : même message public.
        setError("Ce fichier n'existe pas ou n'est plus disponible.")
        setPhase('notfound')
      })
    return () => {
      cancelled = true
    }
  }, [token])

  /** Valide le mot de passe éventuel puis déclenche le téléchargement. */
  const handleDownload = async () => {
    if (!info) return
    setError('')
    setPasswordError('')

    // Validation côté client : requis uniquement si le fichier est protégé.
    if (info.requiresPassword && password.trim() === '') {
      setPasswordError('Le mot de passe est requis.')
      document.getElementById('share-password')?.focus()
      return
    }

    setBusy(true)
    try {
      const blob = await downloadSharedFile(token, password || undefined)
      // Téléchargement navigateur : URL temporaire + ancre programmatique.
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = info.name
      link.click()
      URL.revokeObjectURL(url)
      setStatus(`Téléchargement de ${info.name} démarré.`)
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Téléchargement impossible.'
      // Un 401 sur ce endpoint signifie toujours « mot de passe incorrect ».
      if (message.toLowerCase().includes('mot de passe')) {
        setPasswordError(message)
        document.getElementById('share-password')?.focus()
      } else {
        setError(message)
        // Le serveur peut signaler une expiration entre-temps (410).
        if (message.toLowerCase().includes('plus disponible')) {
          setPhase('expired')
        }
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="app-gradient">
      <Header />

      <main className="app-gradient__body download" id="contenu" tabIndex={-1}>
        <section className="card download__card" aria-labelledby="download-title" aria-busy={busy}>
          <h1 className="card__title" id="download-title">
            Télécharger un fichier
          </h1>

          {phase === 'loading' && (
            <p className="download__loading" role="status">
              Chargement…
            </p>
          )}

          {phase === 'notfound' && (
            <Callout tone="error">{error || "Ce fichier n'est plus disponible."}</Callout>
          )}

          {info && phase !== 'loading' && phase !== 'notfound' && (
            <>
              <div className="download__file">
                <span className="download__file-icon">
                  <FileIcon size={18} />
                </span>
                <span className="download__file-meta">
                  <span className="download__file-name" title={info.name}>
                    <span className="sr-only">{info.name}</span>
                    <span aria-hidden="true">{info.name}</span>
                  </span>
                  <span className="download__file-size">
                    {info.mimeType} · {formatBytes(info.sizeBytes)}
                  </span>
                </span>
              </div>

              {phase === 'expired' ? (
                <Callout tone="error">
                  Ce fichier n'est plus disponible, il a expiré.
                </Callout>
              ) : (
                <>
                  <Callout tone="info">
                    Expire le {formatDate(info.expiresAt)} (
                    {formatExpiry(info.expiresAt).toLowerCase()})
                  </Callout>

                  {info.requiresPassword && (
                    <Input
                      id="share-password"
                      label="Mot de passe"
                      type="password"
                      placeholder="Saisissez le mot de passe"
                      autoComplete="off"
                      required
                      value={password}
                      error={passwordError || undefined}
                      hint="Ce fichier est protégé : saisissez le mot de passe fourni par l'expéditeur."
                      onChange={(e) => setPassword(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault()
                          void handleDownload()
                        }
                      }}
                    />
                  )}

                  {error && (
                    <Callout tone="error">
                      <AlertIcon size={13} /> {error}
                    </Callout>
                  )}

                  <div className="card__footer">
                    <Button
                      block
                      icon={<DownloadIcon size={15} />}
                      loading={busy}
                      onClick={handleDownload}
                    >
                      Télécharger
                    </Button>
                  </div>
                  <p className="sr-only" role="status" aria-live="polite">
                    {status}
                  </p>
                </>
              )}
            </>
          )}
        </section>
      </main>

      <footer className="copyright">Copyright DataShare® 2025</footer>
    </div>
  )
}
