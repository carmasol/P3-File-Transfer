/// <reference types="cypress" />

type AxeViolation = {
  id: string
  impact: string | null
  help: string
  helpUrl: string
  nodes: Array<{ target: unknown[]; failureSummary?: string }>
}

type AxeResults = { violations: AxeViolation[] }

type AxeWindow = Window & {
  axe?: { run: (context?: unknown, options?: unknown) => Promise<AxeResults> }
}

declare global {
  namespace Cypress {
    interface Chainable {
      /** Crée un compte depuis /signup et attend la redirection. */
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
      /** Vérifie l'accessibilité (axe-core) et échoue sur les violations sérieuses. */
      checkA11y: (context?: string) => Chainable<void>
    }
  }
}

/** Impact minimum considéré comme bloquant. */
const BLOCKING_IMPACTS = ['serious', 'critical']

Cypress.Commands.add('signup', (email: string, password: string) => {
  cy.visit('/signup')
  cy.get('#signup-email').clear().type(email)
  cy.get('#signup-password').clear().type(password, { log: false })
  cy.get('#signup-confirm').clear().type(password, { log: false })
  cy.contains('button', 'Créer mon compte').click()
})

Cypress.Commands.add('login', (email: string, password: string) => {
  cy.visit('/login')
  cy.get('#login-email').clear().type(email)
  cy.get('#login-password').clear().type(password, { log: false })
  cy.contains('button', 'Connexion').click()
})

Cypress.Commands.add('signOut', () => {
  // Deux emplacements selon l'écran : en-tête public ou barre latérale privée.
  cy.contains('button', /Déconnexion|Se déconnecter/).click()
})

Cypress.Commands.add('visitSpa', (path: string) => {
  cy.window().then((win) => {
    win.history.pushState({}, '', path)
    win.dispatchEvent(new PopStateEvent('popstate'))
  })
  cy.location('pathname').should('eq', path)
})

Cypress.Commands.add('checkA11y', (context?: string) => {
  // Injection directe d'axe-core (cypress-axe n'est pas compatible Cypress 16).
  cy.readFile('node_modules/axe-core/axe.min.js').then((source: string) => {
    cy.window({ log: false })
      .then((win) => {
        const axeWindow = win as unknown as AxeWindow
        if (!axeWindow.axe) {
          ;(win as unknown as { eval: (code: string) => void }).eval(source)
        }
        return axeWindow.axe!.run(context ?? win.document, {
          runOnly: {
            type: 'tag',
            values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'],
          },
        })
      })
      .then((results) => {
        const violations = results.violations.filter(
          (violation) => violation.impact !== null && BLOCKING_IMPACTS.includes(violation.impact),
        )

        if (violations.length > 0) {
          const details = violations
            .map((violation) => {
              const nodes = violation.nodes
                .map((node) => `    - ${node.target.join(' ')}`)
                .join('\n')
              return `  [${violation.impact}] ${violation.id}: ${violation.help}\n${nodes}`
            })
            .join('\n\n')

          throw new Error(
            `${violations.length} violation(s) d'accessibilité détectée(s) :\n\n${details}`,
          )
        }
      })
  })
})

export {}
