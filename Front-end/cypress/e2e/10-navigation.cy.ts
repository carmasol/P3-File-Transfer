/**
 * Navigation vers l'historique des fichiers.
 *
 * L'email affiché dans l'en-tête est un lien : il doit mener à /mes-fichiers.
 * Les appels `/api/*` sont interceptés : aucun back-end n'est requis.
 */

const user = { id: 'user-1', email: 'jeanne@example.com', name: 'Jeanne' }

/** Visite une page avec un jeton valide (et `/auth/me` stubé). */
function visitAuthed(path: string) {
  cy.intercept('GET', '/api/auth/me', { statusCode: 200, body: user }).as('me')
  cy.visit(path, {
    onBeforeLoad(win) {
      win.localStorage.setItem('datashare_token', 'cypress-test-token')
    },
  })
  cy.wait('@me')
}

describe('Navigation — historique des fichiers', () => {
  it("l'email de l'en-tête ouvre /mes-fichiers", () => {
    cy.intercept('GET', '/api/files/mine', { statusCode: 200, body: [] }).as('mine')

    visitAuthed('/')

    cy.contains('a.header__user--link', 'jeanne@example.com')
      .should('have.attr', 'href', '/mes-fichiers')
      .click()

    cy.location('pathname').should('eq', '/mes-fichiers')
    cy.contains('h1', 'Mes fichiers')
    cy.wait('@mine')
  })

  it('reste sur la page courante quand on n’est pas connecté', () => {
    cy.intercept('GET', '/api/files/mine', { statusCode: 200, body: [] })

    cy.visit('/')

    cy.get('a.header__user--link').should('not.exist')
    cy.contains('button', 'Se connecter')
  })
})
