/**
 * Racine de l'application : providers globaux et table de routage.
 *
 * Les pages publiques (accueil, upload, login, signup, partage) sont
 * accessibles sans compte ; `/mes-fichiers` est protégé côté page.
 */
import { useEffect } from 'react'
import { Navigate, Route, Routes, useLocation, useNavigate, useParams } from 'react-router-dom'
import { AuthProvider } from './context/AuthContext'
import { useAuth } from './context/useAuth'
import { Home } from './pages/Home'
import { Upload } from './pages/Upload'
import { Download } from './pages/Download'
import { Login } from './pages/Login'
import { Signup } from './pages/Signup'
import { MyFiles } from './pages/MyFiles'
import { useDocumentTitle } from './lib/useDocumentTitle'
import { ErrorBoundary } from './components/ErrorBoundary'
import { OfflineBanner } from './components/OfflineBanner'

/** Titre de document associé à chaque route publique (WCAG 2.4.2). */
const PAGE_TITLES: Record<string, string> = {
  '/': 'Partager un fichier',
  '/upload': 'Ajouter un fichier',
  '/login': 'Connexion',
  '/signup': 'Créer un compte',
  '/mes-fichiers': 'Mes fichiers',
}

/**
 * Synchronise le titre du document avec la route courante.
 *
 * Le partage (`/share/:token`) a un titre générique : le nom du fichier
 * n'est connu qu'après l'appel API.
 */
function RouteTitle() {
  const { pathname } = useLocation()
  const title = pathname.startsWith('/share/')
    ? 'Télécharger un fichier'
    : (PAGE_TITLES[pathname] ?? 'Page introuvable')
  useDocumentTitle(title)
  return null
}

/**
 * Redirige vers /login dès qu'une session expire.
 *
 * La page d'origine est conservée dans `state.from` pour y revenir après
 * reconnexion ; `state.expired` alimente le message affiché sur /login.
 */
function SessionExpiredHandler() {
  const { sessionExpired } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()

  useEffect(() => {
    if (!sessionExpired || location.pathname === '/login') return

    navigate('/login', {
      replace: true,
      state: {
        from: `${location.pathname}${location.search}`,
        expired: true,
      },
    })
  }, [sessionExpired, location.pathname, location.search, navigate])

  return null
}

/** Assemble les providers et déclare toutes les routes de l'application. */
export default function App() {
  const { pathname } = useLocation()

  return (
    <AuthProvider>
      {/* Lien d'évitement — WCAG 2.4.1 / RGAA 12.1 */}
      <a className="skip-link" href="#contenu">
        Aller au contenu
      </a>
      <OfflineBanner />
      <SessionExpiredHandler />
      <RouteTitle />
      {/* Boundary de route : le `key` le remonte (donc le réinitialise) à chaque navigation. */}
      <ErrorBoundary key={pathname}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/upload" element={<Upload />} />
          <Route path="/share/:token" element={<DownloadRoute />} />
          <Route path="/login" element={<Login />} />
          <Route path="/signup" element={<Signup />} />
          <Route path="/mes-fichiers" element={<MyFiles />} />
          <Route path="*" element={<Navigate to="/" replace />} />
          {/* Route de test du ErrorBoundary, exclue du build de production. */}
          {import.meta.env.DEV && <Route path="/__error-test" element={<CrashTest />} />}
        </Routes>
      </ErrorBoundary>
    </AuthProvider>
  )
}

/**
 * Enveloppe la page de téléchargement en la remontant quand le token change.
 *
 * Le `key` force la réinitialisation de l'état local (chargement, mot de
 * passe, erreurs) lorsqu'on passe d'un partage à un autre.
 */
function DownloadRoute() {
  const { token = '' } = useParams<{ token: string }>()
  return <Download key={token} />
}

/** Composant volontairement cassé, utilisé par les tests E2E en développement. */
function CrashTest(): never {
  throw new Error('Erreur volontaire pour tester ErrorBoundary.')
}
