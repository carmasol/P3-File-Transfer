/**
 * Écran de téléversement (public).
 *
 * Responsabilités :
 * - sélection du fichier (input ou glisser-déposer) et contrôles client ;
 * - mot de passe optionnel et durée de conservation ;
 * - appel API et affichage du lien de partage copiable.
 *
 * Les règles de sécurité (extensions interdites, 1 Go) reflètent celles du
 * back-end : elles améliorent l'UX mais le serveur reste l'autorité.
 */
import { useRef, useState } from 'react'
import type { ChangeEvent, DragEvent } from 'react'
import { Header } from '../components/Header'
import { Button } from '../components/Button'
import { ErrorState } from '../components/ErrorState'
import { Input, Select } from '../components/Form'
import {
  CloudUploadIcon,
  CopyIcon,
  FileIcon,
  LockIcon,
} from '../components/icons'
import { uploadFile } from '../api/files'
import { errorMessage } from '../api/errors'
import { useAuth } from '../context/useAuth'
import { copyToClipboard, formatBytes, truncateMiddle } from '../lib/format'
import './upload.css'

/** Taille maximale acceptée côté client : 1 Go (identique au back-end). */
const MAX_SIZE = 1024 * 1024 * 1024 // 1 Go

/** Durées de conservation proposées dans le sélecteur. */
const EXPIRY_OPTIONS = [
  { value: '1', label: 'Une journée' },
  { value: '7', label: 'Une semaine' },
]

/** Longueur minimale si un mot de passe est renseigné (US01). */
const MIN_PASSWORD_LENGTH = 6

/** Même politique que le back-end (Back-end/src/files/upload-rules.ts). */
const FORBIDDEN_EXTENSIONS = [
  '.exe',
  '.bat',
  '.cmd',
  '.com',
  '.msi',
  '.scr',
  '.pif',
  '.vbs',
  '.ps1',
  '.jar',
]

/** Message listant les extensions refusées (construit une seule fois). */
const FORBIDDEN_EXTENSIONS_MESSAGE = `Les fichiers ${FORBIDDEN_EXTENSIONS.join(', ')} ne sont pas autorisés.`

/**
 * Détecte une extension interdite en normalisant le nom :
 * casse, espaces et points finaux sont ignorés pour contrer les contournements
 * du type `script.exe.` ou `facture.PDF.EXE`.
 */
function isForbiddenFile(name: string): boolean {
  const normalized = name.trim().replace(/[.\s]+$/u, '').toLowerCase()
  return FORBIDDEN_EXTENSIONS.some((extension) => normalized.endsWith(extension))
}

/** Étapes du parcours : saisie, envoi réseau, écran de succès. */
type Stage = 'idle' | 'uploading' | 'success'

/** Page de dépôt de fichier et de génération du lien de partage. */
export function Upload() {
  const { user } = useAuth()
  const inputRef = useRef<HTMLInputElement>(null)

  const [file, setFile] = useState<File | null>(null)
  const [password, setPassword] = useState('')
  const [passwordError, setPasswordError] = useState('')
  const [expiresInDays, setExpiresInDays] = useState('7')
  const [stage, setStage] = useState<Stage>('idle')
  const [shareUrl, setShareUrl] = useState('')
  const [error, setError] = useState('')
  const [copied, setCopied] = useState(false)
  const [dragOver, setDragOver] = useState(false)

  // Dérivés du fichier courant, recalculés à chaque rendu.
  const tooLarge = file !== null && file.size > MAX_SIZE
  const expiryLabel =
    EXPIRY_OPTIONS.find((o) => o.value === expiresInDays)?.label ?? 'une semaine'

  /**
   * Prend en charge un fichier (input ou drop) après filtrage.
   * Un fichier interdit est refusé et l'erreur remplace toute sélection.
   */
  const pickFile = (selected: File | undefined) => {
    setError('')
    setPasswordError('')
    setStage('idle')
    setCopied(false)

    if (selected && isForbiddenFile(selected.name)) {
      setError(FORBIDDEN_EXTENSIONS_MESSAGE)
      setFile(null)
      return
    }

    setFile(selected ?? null)
  }

  const onInputChange = (event: ChangeEvent<HTMLInputElement>) => {
    pickFile(event.target.files?.[0])
  }

  /** Drag & drop : le premier fichier déposé remplace la sélection courante. */
  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    setDragOver(false)
    pickFile(event.dataTransfer.files?.[0])
  }

  /** Valide puis envoie le fichier ; bascule en écran de succès si accepté. */
  const handleSubmit = async () => {
    // Garde-fou : ne rien envoyer sans fichier valide.
    if (!file || tooLarge || isForbiddenFile(file.name)) return

    // US01 : mot de passe optionnel, mais 6 caractères minimum s'il est renseigné.
    if (password && password.length < MIN_PASSWORD_LENGTH) {
      setPasswordError(
        `Le mot de passe doit contenir au moins ${MIN_PASSWORD_LENGTH} caractères.`,
      )
      // Ramène le focus sur le champ invalide (WCAG 3.3.1 / RGAA 11.10).
      document.getElementById('upload-password')?.focus()
      return
    }
    setPasswordError('')

    setStage('uploading')
    setError('')
    try {
      // `password: password || undefined` : un champ vide = partage public.
      const result = await uploadFile(user?.id ?? null, file, {
        password: password || undefined,
        expiresInDays: Number(expiresInDays),
      })
      setShareUrl(result.shareUrl)
      setStage('success')
    } catch (err) {
      // On revient en saisie en conservant le fichier pour réessayer.
      setStage('idle')
      setError(errorMessage(err))
    }
  }

  /** Copie le lien et affiche une confirmation temporaire (2 s). */
  const handleCopy = async () => {
    const ok = await copyToClipboard(shareUrl)
    if (ok) {
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    }
  }

  return (
    <div className="app-gradient">
      <Header />

      <main className="app-gradient__body upload" id="contenu" tabIndex={-1}>
        <h1 className="hero-title upload__hero-title">
          Tu veux partager un fichier&nbsp;?
        </h1>

        <section className="card upload__card" aria-labelledby="upload-title">
          <h2 className="card__title" id="upload-title">
            Ajouter un fichier
          </h2>

          {stage === 'success' ? (
            <>
              <p className="upload__congrats">
                Félicitations, ton fichier sera conservé chez nous pendant{' '}
                {expiryLabel === 'Une journée'
                  ? 'une journée'
                  : expiryLabel.toLowerCase()}
                &nbsp;!
              </p>
              <a
                className="upload__link"
                href={shareUrl}
                target="_blank"
                rel="noreferrer"
                aria-label={`Ouvrir le lien de partage dans un nouvel onglet : ${shareUrl}`}
              >
                {shareUrl}
              </a>
              <p className="sr-only">Le lien s'ouvre dans un nouvel onglet.</p>
              <div className="card__footer upload__actions">
                <Button
                  block
                  onClick={handleCopy}
                  icon={<CopyIcon size={15} />}
                >
                  {copied ? 'Lien copié !' : 'Copier le lien'}
                </Button>
                <p className="sr-only" role="status" aria-live="polite">
                  {copied ? 'Lien de partage copié dans le presse-papiers.' : ''}
                </p>
                <Button variant="ghost" block onClick={() => pickFile(undefined)}>
                  Partager un autre fichier
                </Button>
              </div>
            </>
          ) : (
            <>
              {/* Sélection / aperçu du fichier */}
              <input
                ref={inputRef}
                type="file"
                className="upload__input"
                onChange={onInputChange}
                aria-hidden
                tabIndex={-1}
              />

              {file ? (
                <div className="upload__file">
                  <span className="upload__file-icon">
                    <FileIcon size={18} />
                  </span>
                  <span className="upload__file-meta">
                    <span className="upload__file-name" title={file.name}>
                      <span className="sr-only">{file.name}</span>
                      <span aria-hidden="true">{truncateMiddle(file.name, 30)}</span>
                    </span>
                    <span className="upload__file-size">{formatBytes(file.size)}</span>
                  </span>
                  <Button
                    variant="primary"
                    size="sm"
                    aria-label={`Changer de fichier (actuellement ${file.name})`}
                    onClick={() => inputRef.current?.click()}
                  >
                    Changer
                  </Button>
                  {tooLarge && (
                    <p className="upload__error" role="alert">
                      La taille des fichiers est limitée à 1 Go.
                    </p>
                  )}
                </div>
              ) : (
                <div
                  className={`upload__dropzone ${dragOver ? 'upload__dropzone--over' : ''}`}
                  onClick={() => inputRef.current?.click()}
                  onDragOver={(e) => {
                    e.preventDefault()
                    setDragOver(true)
                  }}
                  onDragLeave={() => setDragOver(false)}
                  onDrop={onDrop}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault()
                      inputRef.current?.click()
                    }
                  }}
                >
                  <CloudUploadIcon size={22} aria-hidden />
                  <span>Choisir un fichier</span>
                  <small>ou glisse-le ici — max 1 Go · exécutables refusés</small>
                </div>
              )}

              {error && (
                <ErrorState
                  message={error}
                  onRetry={file && !tooLarge ? handleSubmit : undefined}
                />
              )}

              <Input
                id="upload-password"
                label="Mot de passe"
                type="password"
                placeholder="Optionnel — 6 caractères minimum"
                hint="Laissez vide pour un lien de téléchargement public."
                autoComplete="new-password"
                value={password}
                error={passwordError}
                minLength={MIN_PASSWORD_LENGTH}
                maxLength={128}
                onChange={(e) => {
                  setPassword(e.target.value)
                  if (passwordError) setPasswordError('')
                }}
              />

              <Select
                id="upload-expiry"
                label="Expiration"
                value={expiresInDays}
                onChange={(e) => setExpiresInDays(e.target.value)}
              >
                {EXPIRY_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </Select>

              <div className="card__footer">
                <Button
                  block
                  icon={<CloudUploadIcon size={15} />}
                  disabled={!file || tooLarge}
                  loading={stage === 'uploading'}
                  onClick={handleSubmit}
                >
                  {stage === 'uploading' ? 'Envoi en cours…' : 'Téléverser'}
                </Button>
                <p className="upload__hint">
                  <LockIcon size={12} /> Ton fichier est protégé de bout en bout.
                </p>
              </div>
            </>
          )}
        </section>
      </main>

      <footer className="copyright">Copyright DataShare® 2025</footer>
    </div>
  )
}
