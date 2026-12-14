/// <reference types="cypress" />

const email = () => `fichiers-${Date.now()}@example.com`

describe('Mes fichiers', () => {
  beforeEach(() => {
    cy.signup(email(), 'motdepasse123')
    cy.location('pathname').should('eq', '/mes-fichiers')
    cy.get('h1').should('contain', 'Mes fichiers')
  })

  it('liste les fichiers de démonstration avec leurs métadonnées', () => {
    cy.get('.filerow').should('have.length', 3)
    cy.contains('.filerow', 'IMG_9210').should('be.visible')
    cy.contains('.filerow', 'tempus.mp3').should('be.visible')
    cy.contains('.filerow', 'vacances_amsterdam.mp4').should('be.visible')
  })

  it('filtre les fichiers actifs et expirés', () => {
    cy.contains('button', 'Actifs').should('have.attr', 'aria-pressed', 'false').click()
    cy.contains('button', 'Actifs').should('have.attr', 'aria-pressed', 'true')
    cy.get('.filerow').should('have.length', 2)
    cy.contains('vacances_amsterdam.mp4').should('not.exist')

    cy.contains('button', 'Expiré').click()
    cy.get('.filerow').should('have.length', 1)
    cy.contains('.filerow', 'vacances_amsterdam.mp4').should('be.visible')
    cy.get('.filerow--expired .filerow__status').should('have.text', 'Expiré')

    cy.contains('button', 'Tous').click()
    cy.get('.filerow').should('have.length', 3)
  })

  it('supprime un fichier et annonce l’action', () => {
    cy.get('button[aria-label="Supprimer IMG_9210_123123123123123221.jpg"]').click()

    cy.get('.filerow').should('have.length', 2)
    cy.get('.filerow__name').contains('IMG_9210_123123123123123221.jpg').should('not.exist')
    cy.contains('Le fichier IMG_9210_123123123123123221.jpg a été supprimé.').should('exist')
  })

  it('ouvre le lien de partage depuis la liste', () => {
    cy.get('button[aria-label="Télécharger tempus.mp3"]').click()

    cy.location('pathname').should('eq', '/share/demo-active-mp3')
    cy.get('.download__file-name').should('contain', 'tempus.mp3')
  })

  describe('tiroir mobile', () => {
    beforeEach(() => {
      cy.viewport(390, 844)
    })

    it('s’ouvre, se ferme avec Échap et rend le focus au bouton', () => {
      cy.get('.files__burger').should('have.attr', 'aria-expanded', 'false').click()
      cy.get('.files__burger').should('have.attr', 'aria-expanded', 'true')
      cy.get('#drawer-nav').should('be.visible')
      cy.focused().should('have.attr', 'aria-label', 'Fermer le menu')

      cy.get('body').type('{esc}')

      cy.get('#drawer-nav').should('not.be.visible')
      cy.get('.files__burger').should('have.attr', 'aria-expanded', 'false')
      cy.focused().should('have.class', 'files__burger')
    })
  })
})
