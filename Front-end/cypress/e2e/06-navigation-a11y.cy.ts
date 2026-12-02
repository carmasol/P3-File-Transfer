/**
 * Navigation, titres de page, sémantique ARIA et audit axe-core.
 *
 * Les scans axe couvrent les règles WCAG 2.x A/AA (dont 2.2 AA) sur chaque
 * écran, y compris les pages protégées avec des données simulées.
 */
import { makeShareInfo } from '../support/factories'

/** Liste vide : suffit pour auditer la page « Mes fichiers ». */
const stubFiles = () => {
  cy.intercept('GET', '/api/files/mine', { statusCode: 200, body: [] }).as('listFiles')
}

describe('Titres de page (WCAG 2.4.2)', () => {
  it('donne un titre unique à chaque route', () => {
    cy.visit('/')
    cy.title().should('eq', 'Partager un fichier \u2014 DataShare')

    cy.visit('/upload')
    cy.title().should('eq', 'Ajouter un fichier \u2014 DataShare')

    cy.visit('/login')
    cy.title().should('eq', 'Connexion \u2014 DataShare')

    cy.visit('/signup')
    cy.title().should('eq', 'Créer un compte \u2014 DataShare')
  })

  it('titre la page de partage', () => {
    cy.intercept('GET', '/api/files/share/*', {
      statusCode: 200,
      body: makeShareInfo(),
    }).as('shareInfo')

    cy.visit('/share/token-1')

    cy.title().should('eq', 'Télécharger un fichier \u2014 DataShare')
  })

  it('titre l’espace personnel', () => {
    stubFiles()
    cy.visitAuthed('/mes-fichiers')
    cy.wait('@listFiles')

    cy.title().should('eq', 'Mes fichiers \u2014 DataShare')
  })
})

describe('Sémantique et messages d’état', () => {
  it('relie les aides et erreurs de formulaire aux champs', () => {
    cy.visit('/login')
    cy.contains('button', 'Connexion').click()

    cy.get('#login-email')
      .should('have.attr', 'aria-describedby')
      .and('match', /login-email-error/)
    cy.get('#login-email-error').should('have.attr', 'role', 'alert')
  })

  it('utilise role=alert pour les erreurs et role=status pour les infos', () => {
    cy.intercept('POST', '/api/auth/login', {
      statusCode: 401,
      body: { message: 'Email ou mot de passe incorrect.' },
    }).as('login')

    cy.visit('/login')
    cy.get('#login-email').type('jeanne@example.com')
    cy.get('#login-password').type('mauvais')
    cy.contains('button', 'Connexion').click()
    cy.wait('@login')

    cy.get('.callout--error')
      .should('have.attr', 'role', 'alert')
      .and('have.attr', 'aria-live', 'assertive')

    cy.intercept('GET', '/api/files/share/*', {
      statusCode: 200,
      body: makeShareInfo(),
    }).as('shareInfo')
    cy.visit('/share/token-1')
    cy.wait('@shareInfo')

    cy.get('.callout--info')
      .should('have.attr', 'role', 'status')
      .and('have.attr', 'aria-live', 'polite')
  })

  it('expose une navigation principale et le lien d’évitement', () => {
    cy.visit('/')

    cy.get('.skip-link').should('exist').and('have.attr', 'href', '#contenu')
    cy.get('main#contenu').should('have.attr', 'tabindex', '-1')
  })
})

describe('Audit axe-core (WCAG 2.x A/AA)', () => {
  it('page d’accueil sans violation', () => {
    cy.visit('/')
    cy.checkA11y()
  })

  it('page de connexion sans violation', () => {
    cy.visit('/login')
    cy.checkA11y()
  })

  it('page d’inscription sans violation', () => {
    cy.visit('/signup')
    cy.checkA11y()
  })

  it('page de téléversement sans violation', () => {
    cy.visit('/upload')
    cy.checkA11y()
  })

  it('page de téléchargement sans violation', () => {
    cy.intercept('GET', '/api/files/share/*', {
      statusCode: 200,
      body: makeShareInfo(),
    }).as('shareInfo')

    cy.visit('/share/token-1')
    cy.wait('@shareInfo')
    cy.contains('.download__file-name', 'rapport.pdf')
    cy.checkA11y()
  })

  it('espace personnel sans violation', () => {
    stubFiles()
    cy.visitAuthed('/mes-fichiers')
    cy.wait('@listFiles')
    cy.checkA11y()
  })
})
