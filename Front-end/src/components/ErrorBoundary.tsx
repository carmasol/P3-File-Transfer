/**
 * Filet de sécurité React : capture les erreurs de rendu et évite l'écran blanc.
 *
 * Le fallback propose une relance locale ou un retour à l'accueil. En
 * développement, le message technique est affiché dans un panneau replié.
 */
import { Component } from 'react'
import type { ErrorInfo, ReactNode } from 'react'
import { Button } from './Button'
import { reportError } from '../lib/reportError'
import './feedback.css'

type ErrorBoundaryProps = {
  children: ReactNode
}

type ErrorBoundaryState = {
  error: Error | null
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    reportError(error, {
      scope: 'react-boundary',
      componentStack: info.componentStack,
    })
  }

  private handleRetry = (): void => {
    this.setState({ error: null })
  }

  render(): ReactNode {
    const { error } = this.state

    if (!error) {
      return this.props.children
    }

    return (
      <div className="app-gradient">
        <main className="app-gradient__body" id="contenu" tabIndex={-1}>
          <section
            className="card error-boundary"
            role="alert"
            aria-labelledby="error-boundary-title"
          >
            <h1 className="card__title" id="error-boundary-title">
              Une erreur inattendue est survenue
            </h1>
            <p>
              L’application a rencontré un problème. Vous pouvez réessayer ou
              revenir à l’accueil.
            </p>
            <div className="error-boundary__actions">
              <Button onClick={this.handleRetry}>Réessayer</Button>
              <a className="btn btn--ghost btn--md" href="/">
                Retour à l’accueil
              </a>
            </div>
            {import.meta.env.DEV && (
              <details className="error-boundary__details">
                <summary>Détails techniques (développement)</summary>
                <pre>{error.message}</pre>
              </details>
            )}
          </section>
        </main>
      </div>
    )
  }
}
