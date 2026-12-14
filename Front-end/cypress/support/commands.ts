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

Cypress.Commands.add('signup', (email: string, password: string) => {
  cy.visit('/signup')
  cy.get('#signup-email').clear().type(email)
  cy.get('#signup-password').clear().type(password, { log: false })
  cy.get('#signup-confirm').clear().type(password, { log: false })
  cy.contains('button', 'Créer mon compte').click()
  // La création du compte mène maintenant à la connexion. Un rechargement
  // complet ferait perdre le compte créé en mémoire.
  cy.location('pathname').should('eq', '/login')
  cy.get('#login-email').should('have.value', email.trim().toLowerCase())
  cy.get('#login-password').type(password, { log: false })
  cy.contains('button', 'Connexion').click()
  cy.location('pathname').should('eq', '/mes-fichiers')
})

Cypress.Commands.add('login', (email: string, password: string) => {
  cy.visitSpa('/login')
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
        const page = win as unknown as Window & { axe?: AxeGlobal; eval: (code: string) => void }
        if (!page.axe) page.eval(source)
        const axe = page.axe
        if (!axe) throw new Error('Impossible de charger axe-core.')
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
