/**
 * Parcours d'inscription.
 *
 * Le compte est créé, puis l'utilisateur est renvoyé vers le formulaire de
 * connexion (message de confirmation, email prérempli) sans session ouverte.
 * Tous les appels `/api/*` sont interceptés : aucun back-end n'est requis.
 */

const user = { id: 'user-1', email: 'jeanne@example.com', name: 'Jeanne' }

/** Remplit le formulaire d'inscription. */
function fillSignup(email = 'jeanne@example.com', password = 'secret123') {
  cy.get('#signup-email').type(email)
  cy.get('#signup-password').type(password)
  cy.get('#signup-confirm').type(password)
}

describe('Inscription', () => {
  it('renvoie vers /login sans ouvrir de session, email prérempli', () => {
    cy.intercept('POST', '/api/auth/register', {
      statusCode: 201,
      body: { token: 'jeton-creation', user },
    }).as('register')

    cy.visit('/signup')
    fillSignup()
    cy.contains('button', 'Créer mon compte').click()

    cy.wait('@register')
    cy.location('pathname').should('eq', '/login')
    cy.contains('.callout--info', 'compte a été créé')
    cy.get('#login-email').should('have.value', 'jeanne@example.com')
    cy.get('#login-title').should('be.focused')
    cy.window().then((win) => {
      expect(win.localStorage.getItem('datashare_token')).to.equal(null)
    })
  })

  it('reste sur /signup quand l’email est déjà utilisé', () => {
    cy.intercept('POST', '/api/auth/register', {
      statusCode: 409,
      body: { message: 'Un compte existe déjà avec cet email.' },
    }).as('register')

    cy.visit('/signup')
    fillSignup()
    cy.contains('button', 'Créer mon compte').click()

    cy.wait('@register')
    cy.location('pathname').should('eq', '/signup')
    cy.contains('[role="alert"]', 'Un compte existe déjà avec cet email.')
  })
})
