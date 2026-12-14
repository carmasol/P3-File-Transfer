/**
 * Espace personnel « Mes fichiers ».
 *
 * Gère :
 * - la redirection vers /login en l'absence de session ;
 * - le chargement et le filtrage de la liste ;
 * - la suppression (optimiste côté état, confirmée par l'API) ;
 * - le tiroir de navigation mobile avec gestion du focus (WCAG 2.4.3).
 */
import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Button } from '../components/Button'
import { Callout } from '../components/Callout'
import { ErrorState } from '../components/ErrorState'
import { Tabs } from '../components/Tabs'
import type { FileFilter } from '../components/Tabs'
import {
  CloudUploadIcon,
  CloseIcon,
  DownloadIcon,
  FileIcon,
  MenuIcon,
  TrashIcon,
  UserIcon,
} from '../components/icons'
import { deleteFile, listFiles } from '../api/files'
import { errorMessage } from '../api/errors'
import type { ShareFile } from '../api/types'
import { useAuth } from '../context/useAuth'
import { formatBytes, formatDate, truncateMiddle } from '../lib/format'
import './myfiles.css'

type FilesStatus = 'loading' | 'ready' | 'error'

/** Liste complète renvoyée par l'API ; le filtre est appliqué à l'affichage. */
export function MyFiles() {
  const { user, loading, signOut } = useAuth()
  const navigate = useNavigate()

  // État de l'écran : données, filtre, tiroir et messages.
  const [files, setFiles] = useState<ShareFile[]>([])
  const [filesStatus, setFilesStatus] = useState<FilesStatus>('loading')
  const [listError, setListError] = useState('')
  const [actionError, setActionError] = useState('')
  const [filter, setFilter] = useState<FileFilter>('all')
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [notice, setNotice] = useState('')

  // Incrémenté par « Réessayer » pour relancer le chargement.
  const [reloadKey, setReloadKey] = useState(0)

  const burgerRef = useRef<HTMLButtonElement>(null)
  const closeRef = useRef<HTMLButtonElement>(null)

  // Redirection une fois la restauration de session terminée.
  useEffect(() => {
    if (!loading && !user) {
      navigate('/login', { replace: true })
    }
  }, [loading, user, navigate])

  useEffect(() => {
    if (!user) return

    let cancelled = false
    listFiles(user.id)
      .then((data) => {
        if (cancelled) return
        setFiles(data)
        setFilesStatus('ready')
      })
      .catch((err: unknown) => {
        if (cancelled) return
        setListError(errorMessage(err))
        setFilesStatus('error')
      })

    return () => {
      cancelled = true
    }
  }, [user, reloadKey])

  /** Réessaie après une erreur de chargement (action utilisateur). */
  const retryLoad = () => {
    setFilesStatus('loading')
    setListError('')
    setReloadKey((value) => value + 1)
  }

  // Tiroir mobile : focus sur la fermeture à l'ouverture, Échap pour fermer.
  useEffect(() => {
    if (!drawerOpen) return
    closeRef.current?.focus()
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setDrawerOpen(false)
        // Rend le focus au déclencheur (WCAG 2.4.3).
        burgerRef.current?.focus()
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [drawerOpen])

  /** Ferme le tiroir et rend le focus au bouton qui l'a ouvert. */
  const closeDrawer = () => {
    setDrawerOpen(false)
    burgerRef.current?.focus()
  }

  if (loading) {
    return (
      <div className="files">
        <div className="files__main">
          <main className="files__content" id="contenu" tabIndex={-1}>
            <p role="status">Chargement de votre espace…</p>
          </main>
        </div>
      </div>
    )
  }

  if (!user) return null

  // Filtrage local : l'API renvoie déjà le statut `active` / `expired`.
  const visible = files.filter((file) => {
    if (filter === 'active') return file.status === 'active'
    if (filter === 'expired') return file.status === 'expired'
    return true
  })

  /**
   * Supprime le fichier côté serveur avant de le retirer de la liste.
   * En cas d'échec, la ligne reste affichée et l'erreur est annoncée.
   */
  const handleDelete = async (file: ShareFile) => {
    setActionError('')
    try {
      await deleteFile(user.id, file.id)
      setFiles((current) => current.filter((f) => f.id !== file.id))
      setNotice(`Le fichier ${file.name} a été supprimé.`)
    } catch (err) {
      // La ligne reste affichée : l'utilisateur peut réessayer.
      setActionError(errorMessage(err))
    }
  }

  /** Ouvre la page publique du partage (le token suffit, pas besoin du JWT). */
  const handleDownload = (file: ShareFile) => {
    navigate(`/share/${file.shareToken}`)
  }

  return (
    <div className="files">
      {/* ------ Barre latérale (desktop) / tiroir (mobile) ------ */}
      <aside
        id="drawer-nav"
        className={`files__sidebar ${drawerOpen ? 'files__sidebar--open' : ''}`}
        aria-label="Navigation de l'espace"
      >
        <button
          ref={closeRef}
          type="button"
          className="files__sidebar-close"
          aria-label="Fermer le menu"
          onClick={closeDrawer}
        >
          <CloseIcon size={18} />
        </button>

        <Link to="/" className="files__logo">
          DataShare
        </Link>

        <nav className="files__nav" aria-label="Navigation principale">
          <span className="files__nav-item files__nav-item--active" aria-current="page">
            Mes fichiers
          </span>
        </nav>

        <div className="files__sidebar-footer">
          <span className="files__user" title={user.email}>
            <UserIcon size={16} />
            <span>
              <strong>{user.name ?? user.email}</strong>
              <small>{user.email}</small>
            </span>
          </span>
          <button type="button" className="files__logout" onClick={signOut}>
            Se déconnecter
          </button>
        </div>
      </aside>

      {drawerOpen && (
        <button
          type="button"
          className="files__overlay"
          aria-label="Fermer le menu"
          tabIndex={-1}
          onClick={closeDrawer}
        />
      )}

      {/* ------ Zone principale ------ */}
      <div className="files__main">
        <header className="files__topbar">
          <div className="files__topbar-mobile">
            <button
              ref={burgerRef}
              type="button"
              className="files__burger"
              aria-label="Ouvrir le menu"
              aria-expanded={drawerOpen}
              aria-controls="drawer-nav"
              onClick={() => setDrawerOpen(true)}
            >
              <MenuIcon size={20} />
            </button>
            <span className="files__user-chip">
              <UserIcon size={16} />
              {user.name ?? user.email}
            </span>
          </div>
          <div className="files__topbar-actions">
            <Button variant="dark" size="sm" onClick={() => navigate('/upload')}>
              Ajouter des fichiers
            </Button>
          </div>
        </header>

        <main className="files__content" id="contenu" tabIndex={-1}>
          <h1 className="files__title">Mes fichiers</h1>

          <Tabs value={filter} onChange={setFilter} />

          <div aria-live="polite" role="status" className="sr-only">
            {notice}
          </div>

          {actionError && <Callout tone="error">{actionError}</Callout>}

          {filesStatus === 'error' ? (
            <ErrorState message={listError} onRetry={retryLoad} />
          ) : filesStatus === 'loading' ? (
            <p role="status">Chargement de vos fichiers…</p>
          ) : visible.length === 0 ? (
            <div className="files__empty" role="status">
              <CloudUploadIcon size={28} />
              <p>Aucun fichier {filter === 'all' ? '' : 'dans cette catégorie'} pour le moment.</p>
              <Button variant="primary" size="sm" onClick={() => navigate('/upload')}>
                Ajouter un fichier
              </Button>
            </div>
          ) : (
            <ul className="files__list">
              {visible.map((file) => (
                <li
                  key={file.id}
                  className={`filerow ${file.status === 'expired' ? 'filerow--expired' : ''}`}
                >
                  <span className="filerow__icon">
                    <FileIcon size={18} />
                  </span>
                  <span className="filerow__meta">
                    <span className="filerow__name" title={file.name}>
                      <span className="sr-only">{file.name}</span>
                      <span aria-hidden="true">{truncateMiddle(file.name, 40)}</span>
                    </span>
                    <span className="filerow__sub">
                      {formatBytes(file.sizeBytes)} · Envoyé le{' '}
                      {formatDate(file.uploadedAt)} · Expire le{' '}
                      {formatDate(file.expiresAt)}
                    </span>
                  </span>

                  <span className={`filerow__status filerow__status--${file.status}`}>
                    {file.status === 'expired' ? 'Expiré' : 'Valide'}
                  </span>

                  <span className="filerow__actions">
                    {file.status === 'active' && (
                      <>
                        <button
                          type="button"
                          className="filerow__action"
                          aria-label={`Télécharger ${file.name}`}
                          onClick={() => handleDownload(file)}
                        >
                          <DownloadIcon size={15} />
                        </button>
                        <button
                          type="button"
                          className="filerow__action filerow__action--danger"
                          aria-label={`Supprimer ${file.name}`}
                          onClick={() => handleDelete(file)}
                        >
                          <TrashIcon size={15} />
                        </button>
                      </>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </main>

        <footer className="files__copyright">Copyright DataShare® 2025</footer>
      </div>
    </div>
  )
}
