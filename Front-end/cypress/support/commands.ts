/**
 * Commandes Cypress personnalisées.
 *
 * - `cy.visitAuthed` : place un jeton valide puis visite une page protégée.
 * - `cy.checkA11y` : audit axe-core (WCAG 2.x A/AA) de la page ou d'un bloc.
 */
import { makeUser } from './factories'
import type { TestUser } from './factories'

/** Jeton factice : seul `cy.intercept` de `/auth/me` le valide. */
const TEST_TOKEN = 'cypress-test-token'

// Formes minimales des résultats axe-core utilisées par le wrapper.
type AxeNode = { target: string[] }
type AxeViolation = {
  id: string
  impact?: string | null
  help: string
  nodes: AxeNode[]
}
type AxeResults = { violations: AxeViolation[] }
type AxeGlobal = {
  run: (context: Node | Document, options?: unknown) => Promise<AxeResults>
}

/** Visite une page en se plaçant dans l'état « utilisateur connecté ». */
Cypress.Commands.add('visitAuthed', (path: string, user: TestUser = makeUser()) => {
  // Stub de restauration de session : évite tout appel réseau réel.
  cy.intercept('GET', '/api/auth/me', { statusCode: 200, body: user }).as('currentUser')
  cy.visit(path, {
    onBeforeLoad(win) {
      win.localStorage.setItem('datashare_token', TEST_TOKEN)
    },
  })
})

/**
 * Lance axe-core sur la page (ou un sélecteur) et échoue en listant les
 * violations WCAG 2.x A/AA.
 */
Cypress.Commands.add('checkA11y', (context?: string, options?: Record<string, unknown>) => {
  // `axe.min.js` est injecté à la demande : aucune dépendance bundlée dans l'app.
  cy.readFile('node_modules/axe-core/axe.min.js').then((source: string) => {
    cy.window({ log: false })
      .then((win) => {
        win.eval(source)
        const axe = (win as unknown as { axe: AxeGlobal }).axe
        const scope = context ? win.document.querySelector(context) : win.document
        return axe.run(scope ?? win.document, {
          runOnly: {
            type: 'tag',
            values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'],
          },
          ...options,
        })
      })
      .then((results) => {
        // Journalise chaque violation dans le terminal avant l'assertion.
        results.violations.forEach((violation) => {
          cy.task(
            'log',
            `[a11y] ${violation.id} (${violation.impact ?? 'n/a'}) : ${violation.help}`,
          )
          violation.nodes.forEach((node) => {
            cy.task('log', `[a11y]   → ${node.target.join(' ')}`)
          })
        })

        expect(
          results.violations,
          `${results.violations.length} violation(s) d'accessibilité`,
        ).to.have.length(0)
      })
  })
})
