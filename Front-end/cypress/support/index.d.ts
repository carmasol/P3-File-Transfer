/**
 * Déclarations TypeScript des commandes Cypress personnalisées.
 * Permet l'autocomplétion et le typage dans les specs.
 */
import type { TestUser } from './factories'

declare global {
  namespace Cypress {
    interface Chainable {
      /** Visite une page avec un jeton valide (et `/auth/me` stubé). */
      visitAuthed(path: string, user?: TestUser): Chainable<void>
      /** Lance un audit axe-core (WCAG 2.x A/AA) sur la page ou un sélecteur. */
      checkA11y(context?: string, options?: Record<string, unknown>): Chainable<void>
    }
  }
}

export {}
