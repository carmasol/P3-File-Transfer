/**
 * Comportement responsive de l'espace personnel.
 *
 * Points de rupture testés : 375 px (mobile), 768 px (tablette/desktop) et
 * 1280 px. La sidebar est un tiroir hors écran sur mobile.
 */
const stubFiles = () => {
  cy.intercept('GET', '/api/files/mine', { statusCode: 200, body: [] }).as('listFiles')
}

describe('Mise en page responsive', () => {
  it('mobile : barre mobile visible et tiroir fermé', () => {
    cy.viewport(375, 812)
    stubFiles()
    cy.visitAuthed('/mes-fichiers')
    cy.wait('@listFiles')

    cy.get('.files__burger').should('be.visible')
    cy.get('.files__user-chip').should('contain', 'Jeanne')
    cy.get('#drawer-nav').should('not.be.visible')
    cy.get('.files__overlay').should('not.exist')
  })

  it('mobile : le tiroir recouvre la page et se ferme par le voile', () => {
    cy.viewport(375, 812)
    stubFiles()
    cy.visitAuthed('/mes-fichiers')
    cy.wait('@listFiles')

    cy.get('.files__burger').click()

    cy.get('#drawer-nav').should('be.visible')
    cy.get('.files__overlay').should('be.visible')
    cy.contains('.files__nav-item', 'Mes fichiers').should(
      'have.attr',
      'aria-current',
      'page',
    )

    cy.get('.files__overlay').click()
    cy.get('#drawer-nav').should('not.be.visible')
  })

  it('bureau (1280) : barre latérale visible, burger masqué', () => {
    cy.viewport(1280, 800)
    stubFiles()
    cy.visitAuthed('/mes-fichiers')
    cy.wait('@listFiles')

    cy.get('#drawer-nav').should('be.visible')
    cy.get('.files__burger').should('not.be.visible')
    cy.get('.files__sidebar-close').should('not.be.visible')
    cy.get('.files__user-chip').should('not.be.visible')
  })

  it('bureau (768) : bascule au point de rupture', () => {
    cy.viewport(768, 1024)
    stubFiles()
    cy.visitAuthed('/mes-fichiers')
    cy.wait('@listFiles')

    cy.get('#drawer-nav').should('be.visible')
    cy.get('.files__burger').should('not.be.visible')
    cy.contains('button', 'Ajouter des fichiers').should('be.visible')
  })

  it('gère la visibilité du tiroir pour la navigation clavier', () => {
    cy.viewport(375, 812)
    stubFiles()
    cy.visitAuthed('/mes-fichiers')
    cy.wait('@listFiles')

    // Fermé : la barre latérale est retirée de la visibilité (donc du focus).
    cy.get('#drawer-nav').should('not.be.visible')
    cy.get('.files__burger').focus().should('be.focused')

    cy.get('.files__burger').click()
    cy.get('#drawer-nav').should('be.visible')
    cy.get('.files__sidebar-close').focus().should('be.focused')
  })
})
