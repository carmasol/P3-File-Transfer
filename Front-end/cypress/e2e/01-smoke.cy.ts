// Test de fumée : l'application démarre, les routes publiques s'affichent et
// les redirections de base fonctionnent, sans dépendre du back-end NestJS.

describe('Démarrage et routes publiques', () => {
  it("affiche la page d'accueil", () => {
    cy.visit('/')

    cy.contains('h1', 'Tu veux partager un fichier')
    cy.get('a.header__logo').should('have.attr', 'href', '/')
    cy.title().should('contain', 'Partager un fichier').and('contain', 'DataShare')
    cy.contains('button', 'Se connecter').should('be.visible')
  })

  it('affiche les pages publiques', () => {
    cy.visit('/login')
    cy.contains('h1', 'Connexion')

    cy.visit('/signup')
    cy.contains('h1', 'Créer un compte')

    cy.visit('/upload')
    cy.contains('h2', 'Ajouter un fichier')
  })

  it("redirige une route inconnue vers l'accueil", () => {
    cy.visit('/route-inconnue')

    cy.location('pathname').should('eq', '/')
    cy.contains('h1', 'Tu veux partager un fichier')
  })

  it('redirige /mes-fichiers vers /login sans session', () => {
    cy.visit('/mes-fichiers')

    cy.location('pathname').should('eq', '/login')
    cy.contains('h1', 'Connexion')
  })

  it("affiche l'écran de chargement d'un partage", () => {
    cy.intercept('GET', '/api/files/share/*', {
      delay: 500,
      statusCode: 200,
      body: {
        name: 'rapport.pdf',
        mimeType: 'application/pdf',
        sizeBytes: 1536,
        expiresAt: new Date(Date.now() + 86_400_000).toISOString(),
        expired: false,
        requiresPassword: false,
      },
    }).as('shareInfo')

    cy.visit('/share/token-1')

    cy.contains('[role="status"]', 'Chargement')
    cy.title().should('contain', 'Télécharger un fichier')
    cy.contains('.download__file-name', 'rapport.pdf')
  })

  it("rend le lien d'évitement fonctionnel", () => {
    cy.visit('/')

    cy.get('.skip-link').focus().click({ force: true })

    cy.hash().should('eq', '#contenu')
    cy.get('#contenu').should('be.focused')
  })
})
