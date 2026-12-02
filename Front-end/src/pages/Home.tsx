/**
 * Page d'accueil publique : un seul appel à l'action vers le téléversement.
 */
import { useNavigate } from 'react-router-dom'
import { Header } from '../components/Header'
import { CloudUploadIcon } from '../components/icons'
import { useAuth } from '../context/useAuth'
import './home.css'

/** Écran d'accueil : titre principal + bouton nuage vers `/upload`. */
export function Home() {
  const navigate = useNavigate()
  const { user } = useAuth()

  // Le téléversement est public : même destination connecté ou non.
  // (`user` est conservé pour un éventuel message personnalisé à venir.)
  const go = () => navigate(user ? '/upload' : '/upload')

  return (
    <div className="app-gradient">
      <Header />
      <main className="app-gradient__body home" id="contenu" tabIndex={-1}>
        <h1 className="hero-title home__title">Tu veux partager un fichier&nbsp;?</h1>
        <button
          type="button"
          className="home__cloud"
          aria-label="Partager un fichier"
          onClick={go}
        >
          <span className="home__cloud-halo" aria-hidden />
          <CloudUploadIcon size={26} />
        </button>
      </main>
      <footer className="copyright">Copyright DataShare® 2025</footer>
    </div>
  )
}
