import { Link, useNavigate } from 'react-router-dom'
import { Button } from './Button'
import { MenuIcon, UserIcon } from './icons'
import { useAuth } from '../context/useAuth'
import './header.css'

/** Barre supérieure publique : logo, utilisateur connecté ou bouton de connexion. */
type HeaderProps = {
  /** Menu hamburger affiché sur mobile (espace privé) */
  onMenu?: () => void
  /** État d'ouverture du menu, pour `aria-expanded` */
  menuOpen?: boolean
  /** Masque le bouton d'action (utilisé sur les sous-vues mobiles) */
  hideAction?: boolean
}

/** En-tête commun aux pages publiques et à l'espace personnel. */
export function Header({ onMenu, menuOpen = false, hideAction = false }: HeaderProps) {
  const { user, signOut } = useAuth()
  const navigate = useNavigate()

  const handleLogout = () => {
    // Déconnexion locale puis retour à l'accueil public.
    signOut()
    navigate('/')
  }

  return (
    <header className="header">
      <div className="header__inner">
        {user && onMenu && (
          <button
            type="button"
            className="header__burger"
            aria-label="Ouvrir le menu"
            aria-expanded={menuOpen}
            aria-controls="site-menu"
            onClick={onMenu}
          >
            <MenuIcon size={20} />
          </button>
        )}

        <Link to="/" className="header__logo">
          DataShare
        </Link>

        {!hideAction && (
          <div className="header__actions">
            {user ? (
              <>
                {/* L'email sert d'accès direct à l'historique des fichiers. */}
                <Link
                  to="/mes-fichiers"
                  className="header__user header__user--link"
                  title={`Mes fichiers — ${user.email}`}
                >
                  <UserIcon size={16} />
                  <span>{user.email}</span>
                </Link>
                <Button variant="dark" size="sm" onClick={handleLogout}>
                  Déconnexion
                </Button>
              </>
            ) : (
              <Button variant="dark" size="sm" onClick={() => navigate('/login')}>
                Se connecter
              </Button>
            )}
          </div>
        )}
      </div>
    </header>
  )
}
