/**
 * Déclarations TypeScript des commandes Cypress personnalisées.
 * Permet l'autocomplétion et le typage dans les specs.
 */
import type { TestUser } from './factories'

declare global {
  namespace Cypress {
    interface Chainable {
      /** Crée un compte et se connecte sans recharger le mock. */
      signup: (email: string, password: string) => Chainable<void>
      /** Se connecte depuis /login. */
      login: (email: string, password: string) => Chainable<void>
      /** Se déconnecte depuis l'en-tête. */
      signOut: () => Chainable<void>
      /**
       * Navigation interne au routeur (sans rechargement) : indispensable
       * avec le mock en mémoire, dont les données sont perdues au reload.
       */
      visitSpa: (path: string) => Chainable<void>
      /** Visite une page avec un jeton valide (et `/auth/me` stubé). */
      visitAuthed(path: string, user?: TestUser): Chainable<void>
      /** Lance un audit axe-core (WCAG 2.x A/AA) sur la page ou un sélecteur. */
      checkA11y(context?: string, options?: Record<string, unknown>): Chainable<void>
    }
  }
}

export {}
