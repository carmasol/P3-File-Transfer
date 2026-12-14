/**
 * Point d'entrée côté navigateur.
 *
 * Monte l'application React dans `#root` et installe le routeur SPA.
 * `StrictMode` active les contrôles de développement (double rendu,
 * nettoyage des effets) sans impact sur le build de production.
 */
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import './index.css'
import App from './App.tsx'
import { ErrorBoundary } from './components/ErrorBoundary'

// Le `!` est sûr : index.html contient toujours l'élément #root.
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {/* Filet de sécurité global : évite l'écran blanc en cas d'erreur de rendu. */}
    <ErrorBoundary>
      {/* BrowserRouter : navigation SPA via l'API History du navigateur. */}
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </ErrorBoundary>
  </StrictMode>,
)
