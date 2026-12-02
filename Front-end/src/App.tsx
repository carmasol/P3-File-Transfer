/**
 * Racine de l'application : providers globaux et table de routage.
 *
 * Les pages publiques (accueil, upload, login, signup, partage) sont
 * accessibles sans compte ; `/mes-fichiers` est protégé côté page.
 */
import { Navigate, Route, Routes, useLocation, useParams } from 'react-router-dom'
import { AuthProvider } from './context/AuthContext'
import { Home } from './pages/Home'
import { Upload } from './pages/Upload'
import { Download } from './pages/Download'
import { Login } from './pages/Login'
import { Signup } from './pages/Signup'
import { MyFiles } from './pages/MyFiles'
import { useDocumentTitle } from './lib/useDocumentTitle'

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

/** Assemble les providers et déclare toutes les routes de l'application. */
export default function App() {
  return (
    <AuthProvider>
      {/* Lien d'évitement — WCAG 2.4.1 / RGAA 12.1 */}
      <a className="skip-link" href="#contenu">
        Aller au contenu
      </a>
      <RouteTitle />
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/upload" element={<Upload />} />
        <Route path="/share/:token" element={<DownloadRoute />} />
        <Route path="/login" element={<Login />} />
        <Route path="/signup" element={<Signup />} />
        <Route path="/mes-fichiers" element={<MyFiles />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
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
