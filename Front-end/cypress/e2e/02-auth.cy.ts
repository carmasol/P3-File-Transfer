/**
 * Authentification : connexion et inscription.
 *
 * Tous les appels API sont interceptés (`cy.intercept`) : aucun back-end
 * n'est nécessaire et les cas d'erreur (401, 409) sont déterministes.
 */
import { makeUser } from '../support/factories'

describe('Connexion', () => {
  it('valide les champs requis et place le focus sur le premier invalide', () => {
    cy.visit('/login')

    cy.contains('button', 'Connexion').click()

    cy.get('#login-email').should('have.attr', 'aria-invalid', 'true').and('be.focused')
    cy.get('#login-password').should('have.attr', 'aria-invalid', 'true')
    cy.get('#login-email-error').should('contain', 'email est requis')
    cy.get('#login-password-error').should('contain', 'mot de passe est requis')
    cy.location('pathname').should('eq', '/login')
  })

  it('refuse un email mal formé', () => {
    cy.visit('/login')

    cy.get('#login-email').type('pas-un-email')
    cy.get('#login-password').type('secret123')
    cy.contains('button', 'Connexion').click()

    cy.get('#login-email-error').should('contain', 'Format d\u2019email invalide')
    cy.get('#login-email').should('be.focused')
  })

  it("relie l'erreur au champ via aria-describedby", () => {
    cy.visit('/login')

    cy.contains('button', 'Connexion').click()

    cy.get('#login-email')
      .should('have.attr', 'aria-describedby')
      .and('match', /login-email-error/)
    cy.get('#login-email-error').should('have.attr', 'role', 'alert')
  })

  it('normalise l’email et redirige après connexion', () => {
    cy.intercept('POST', '/api/auth/login', {
      statusCode: 200,
      body: { token: 'jwt-123', user: makeUser() },
    }).as('login')
    cy.intercept('GET', '/api/files/mine', { statusCode: 200, body: [] }).as('mine')

    cy.visit('/login')
    cy.get('#login-email').type('  Jeanne@Example.COM ')
    cy.get('#login-password').type('secret123')
    cy.contains('button', 'Connexion').click()

    cy.wait('@login')
      .its('request.body')
      .should('deep.include', {
        email: 'jeanne@example.com',
        password: 'secret123',
      })

    cy.location('pathname').should('eq', '/mes-fichiers')
    cy.window().then((win) => {
      expect(win.localStorage.getItem('datashare_token')).to.eq('jwt-123')
    })
  })

  it('affiche un message clair en cas de mauvais identifiants', () => {
    cy.intercept('POST', '/api/auth/login', {
      statusCode: 401,
      body: { message: 'Email ou mot de passe incorrect.' },
    }).as('login')

    cy.visit('/login')
    cy.get('#login-email').type('jeanne@example.com')
    cy.get('#login-password').type('mauvais')
    cy.contains('button', 'Connexion').click()

    cy.wait('@login')
    cy.get('.callout--error').should('contain', 'Email ou mot de passe incorrect.')
    cy.location('pathname').should('eq', '/login')
    cy.contains('button', 'Connexion').should('not.have.attr', 'aria-busy')
  })

  it('affiche un état de chargement pendant la requête', () => {
    cy.intercept('POST', '/api/auth/login', {
      delay: 800,
      statusCode: 401,
      body: { message: 'Email ou mot de passe incorrect.' },
    }).as('login')

    cy.visit('/login')
    cy.get('#login-email').type('jeanne@example.com')
    cy.get('#login-password').type('secret123')
    cy.contains('button', 'Connexion').click()

    cy.contains('button', 'Connexion')
      .should('have.attr', 'aria-busy', 'true')
      .and('have.attr', 'aria-disabled', 'true')

    cy.wait('@login')
    cy.contains('button', 'Connexion').should('not.have.attr', 'aria-busy')
  })

  it('expose les bons attributs de formulaire et le lien vers l’inscription', () => {
    cy.visit('/login')

    cy.get('#login-email').should('have.attr', 'autocomplete', 'email')
    cy.get('#login-password')
      .should('have.attr', 'type', 'password')
      .and('have.attr', 'autocomplete', 'current-password')

    cy.contains('a', 'Créer un compte').click()
    cy.location('pathname').should('eq', '/signup')
  })
})

describe('Inscription', () => {
  it('valide les champs requis', () => {
    cy.visit('/signup')

    cy.contains('button', 'Créer mon compte').click()

    cy.get('#signup-email').should('have.attr', 'aria-invalid', 'true').and('be.focused')
    cy.get('#signup-password').should('have.attr', 'aria-invalid', 'true')
    // La confirmation n'est invalide qu'en cas de différence : vide = vide.
    cy.get('#signup-confirm').should('not.have.attr', 'aria-invalid')
  })

  it('refuse un mot de passe trop court', () => {
    cy.visit('/signup')

    cy.get('#signup-email').type('jeanne@example.com')
    cy.get('#signup-password').type('court')
    cy.get('#signup-confirm').type('court')
    cy.contains('button', 'Créer mon compte').click()

    cy.get('#signup-password-error').should('contain', 'au moins 8 caractères')
    cy.get('#signup-password').should('be.focused')
  })

  it('refuse une confirmation différente', () => {
    cy.visit('/signup')

    cy.get('#signup-email').type('jeanne@example.com')
    cy.get('#signup-password').type('motdepasse')
    cy.get('#signup-confirm').type('autremotdepasse')
    cy.contains('button', 'Créer mon compte').click()

    cy.get('#signup-confirm-error').should('contain', 'ne correspondent pas')
    cy.get('#signup-confirm').should('be.focused')
  })

  it('crée le compte, stocke le jeton et redirige', () => {
    cy.intercept('POST', '/api/auth/register', {
      statusCode: 201,
      body: { token: 'jwt-signup', user: makeUser() },
    }).as('register')
    cy.intercept('GET', '/api/files/mine', { statusCode: 200, body: [] }).as('mine')

    cy.visit('/signup')
    cy.get('#signup-email').type('  Nouvelle@Example.COM ')
    cy.get('#signup-password').type('motdepasse')
    cy.get('#signup-confirm').type('motdepasse')
    cy.contains('button', 'Créer mon compte').click()

    cy.wait('@register')
      .its('request.body')
      .should('deep.include', {
        email: 'nouvelle@example.com',
        password: 'motdepasse',
      })

    cy.location('pathname').should('eq', '/mes-fichiers')
    cy.window().then((win) => {
      expect(win.localStorage.getItem('datashare_token')).to.eq('jwt-signup')
    })
  })

  it('affiche le conflit quand le compte existe déjà', () => {
    cy.intercept('POST', '/api/auth/register', {
      statusCode: 409,
      body: { message: 'Un compte existe déjà avec cet email.' },
    }).as('register')

    cy.visit('/signup')
    cy.get('#signup-email').type('jeanne@example.com')
    cy.get('#signup-password').type('motdepasse')
    cy.get('#signup-confirm').type('motdepasse')
    cy.contains('button', 'Créer mon compte').click()

    cy.wait('@register')
    cy.get('.callout--error').should('contain', 'existe déjà')
    cy.location('pathname').should('eq', '/signup')
  })

  it('renvoie vers la connexion', () => {
    cy.visit('/signup')

    cy.contains('a', "J'ai déjà un compte").click()
    cy.location('pathname').should('eq', '/login')
  })
})
