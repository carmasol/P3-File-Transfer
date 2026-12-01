const uniqueEmail = (prefix: string) => `${prefix}-${Date.now()}@example.com`

describe('Authentification', () => {
  it('refuse un email au format invalide', () => {
    cy.visit('/signup')
    cy.get('#signup-email').type('pas-un-email')
    cy.get('#signup-password').type('motdepasse123')
    cy.get('#signup-confirm').type('motdepasse123')
    cy.contains('button', 'Créer mon compte').click()

    cy.get('#signup-email-error')
      .should('be.visible')
      .and('contain', 'Format d’email invalide')
    cy.location('pathname').should('eq', '/signup')
  })

  it('refuse un mot de passe de moins de 8 caractères', () => {
    cy.visit('/signup')
    cy.get('#signup-email').type(uniqueEmail('court'))
    cy.get('#signup-password').type('court')
    cy.get('#signup-confirm').type('court')
    cy.contains('button', 'Créer mon compte').click()

    cy.get('#signup-password-error')
      .should('be.visible')
      .and('contain', 'au moins 8 caractères')
  })

  it('refuse une confirmation différente', () => {
    cy.visit('/signup')
    cy.get('#signup-email').type(uniqueEmail('confirm'))
    cy.get('#signup-password').type('motdepasse123')
    cy.get('#signup-confirm').type('motdepasse456')
    cy.contains('button', 'Créer mon compte').click()

    cy.get('#signup-confirm-error')
      .should('be.visible')
      .and('contain', 'ne correspondent pas')
  })

  it('place le focus sur le premier champ invalide', () => {
    cy.visit('/signup')
    cy.get('#signup-email').type('pas-un-email')
    cy.get('#signup-password').type('motdepasse123')
    cy.get('#signup-confirm').type('motdepasse123')
    cy.contains('button', 'Créer mon compte').click()

    cy.focused().should('have.id', 'signup-email')
    cy.get('#signup-email').should('have.attr', 'aria-invalid', 'true')
  })

  it('crée un compte puis atterrit sur Mes fichiers', () => {
    cy.signup(uniqueEmail('inscription'), 'motdepasse123')

    cy.location('pathname').should('eq', '/mes-fichiers')
    cy.get('h1').should('contain', 'Mes fichiers')
  })

  it('refuse un email déjà utilisé', () => {
    const email = uniqueEmail('doublon')

    cy.signup(email, 'motdepasse123')
    cy.location('pathname').should('eq', '/mes-fichiers')

    // Navigation SPA (le mock est en mémoire : pas de rechargement complet).
    cy.signOut()
    cy.contains('button', 'Se connecter').click()
    cy.contains('a', 'Créer un compte').click()
    cy.location('pathname').should('eq', '/signup')

    cy.get('#signup-email').type(email)
    cy.get('#signup-password').type('motdepasse123')
    cy.get('#signup-confirm').type('motdepasse123')
    cy.contains('button', 'Créer mon compte').click()

    cy.contains('Un compte existe déjà avec cet email.').should('be.visible')
  })

  it('refuse un mot de passe incorrect à la connexion', () => {
    const email = uniqueEmail('login')

    cy.signup(email, 'motdepasse123')
    cy.signOut()
    cy.contains('button', 'Se connecter').click()

    cy.get('#login-email').type(email)
    cy.get('#login-password').type('mauvais-mot-de-passe')
    cy.contains('button', 'Connexion').click()

    cy.contains('Email ou mot de passe incorrect.').should('be.visible')
    cy.location('pathname').should('eq', '/login')
  })
})
