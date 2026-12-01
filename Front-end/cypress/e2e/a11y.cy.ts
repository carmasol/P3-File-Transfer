/// <reference types="cypress" />

/**
 * Non-régression accessibilité (WCAG 2.1 AA / 2.2 AA, axe-core).
 * Échoue sur les violations d'impact « serious » ou « critical ».
 */
describe('Accessibilité', () => {
  it('accueil', () => {
    cy.visit('/')
    cy.get('h1').should('be.visible')
    cy.checkA11y()
  })

  it('connexion', () => {
    cy.visit('/login')
    cy.get('#login-title').should('be.visible')
    cy.checkA11y()
  })

  it('inscription', () => {
    cy.visit('/signup')
    cy.get('#signup-title').should('be.visible')
    cy.checkA11y()
  })

  it('téléversement', () => {
    cy.visit('/upload')
    cy.get('#upload-title').should('be.visible')
    cy.checkA11y()
  })

  it('espace privé', () => {
    cy.signup(`a11y-${Date.now()}@example.com`, 'motdepasse123')
    cy.get('h1').should('contain', 'Mes fichiers')
    cy.get('.filerow').should('have.length', 3)
    cy.checkA11y()
  })

  it('page de partage', () => {
    cy.visit('/upload')
    cy.get('input[type=file]').selectFile(
      {
        contents: Cypress.Buffer.from('Contenu a11y.'),
        fileName: 'a11y.txt',
        mimeType: 'text/plain',
      },
      { force: true },
    )
    cy.contains('button', 'Téléverser').click()
    cy.get('a.upload__link', { timeout: 10000 })
      .invoke('attr', 'href')
      .then((href) => {
        const token = href!.split('/share/')[1]
        cy.visitSpa(`/share/${token}`)
        cy.get('.download__file-name').should('contain', 'a11y.txt')
        cy.checkA11y()
      })
  })

  it('erreurs de formulaire annoncées', () => {
    cy.visit('/signup')
    cy.get('#signup-email').type('pas-un-email')
    cy.get('#signup-password').type('court')
    cy.get('#signup-confirm').type('court')
    cy.contains('button', 'Créer mon compte').click()

    cy.get('#signup-email').should('have.attr', 'aria-invalid', 'true')
    cy.get('#signup-email').should(
      'have.attr',
      'aria-describedby',
      'signup-email-error',
    )
    cy.checkA11y()
  })
})
