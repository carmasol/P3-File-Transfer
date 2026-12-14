/**
 * Espace personnel : session, liste, filtres, suppression, tiroir mobile.
 *
 * Chaque test part d'un utilisateur connecté simulé (`cy.visitAuthed`) et
 * d'une liste de fichiers contrôlée par interception.
 */
import { inDays, makeShareFile, makeShareInfo, makeUser } from '../support/factories'

/** Jeu de données : deux fichiers actifs et un expiré. */
const files = [
  makeShareFile({ id: 'file-active', name: 'rapport.pdf', shareToken: 'token-active' }),
  makeShareFile({
    id: 'file-photo',
    name: 'photo.jpg',
    mimeType: 'image/jpeg',
    sizeBytes: 2_600_000,
    shareToken: 'token-photo',
  }),
  makeShareFile({
    id: 'file-expired',
    name: 'vieux.zip',
    mimeType: 'application/zip',
    shareToken: 'token-expired',
    status: 'expired',
    expiresAt: inDays(-3),
  }),
]

/** Stubbe `GET /files/mine` (liste par défaut ou sur mesure). */
function stubFiles(body = files) {
  cy.intercept('GET', '/api/files/mine', { statusCode: 200, body }).as('listFiles')
}

/** Visite l'espace personnel connecté et attend le chargement de la liste. */
function visitMyFiles() {
  stubFiles()
  cy.visitAuthed('/mes-fichiers')
  cy.wait('@listFiles')
}

describe('Mes fichiers', () => {
  it('redirige vers la connexion sans session', () => {
    cy.visit('/mes-fichiers')

    cy.location('pathname').should('eq', '/login')
    cy.contains('h1', 'Connexion')
  })

  it('affiche les états de chargement successifs', () => {
    cy.intercept('GET', '/api/auth/me', {
      delay: 600,
      statusCode: 200,
      body: makeUser(),
    }).as('me')
    cy.intercept('GET', '/api/files/mine', {
      delay: 600,
      statusCode: 200,
      body: [],
    }).as('mine')

    cy.visit('/mes-fichiers', {
      onBeforeLoad(win) {
        win.localStorage.setItem('datashare_token', 'cypress-test-token')
      },
    })

    cy.contains('[role="status"]', 'Chargement de votre espace')
    cy.contains('[role="status"]', 'Chargement de vos fichiers')
    cy.wait(['@me', '@mine'])
    cy.get('.files__empty').should('contain', 'Aucun fichier')
  })

  it('affiche l’utilisateur connecté et ses fichiers', () => {
    visitMyFiles()

    cy.get('.files__user strong').should('have.text', 'Jeanne')
    cy.get('.files__user small').should('have.text', 'jeanne@example.com')

    cy.get('li.filerow').should('have.length', 3)
    cy.contains('li.filerow', 'rapport.pdf')
      .find('.filerow__status')
      .should('have.text', 'Valide')
    cy.contains('li.filerow', 'rapport.pdf')
      .find('button[aria-label="Télécharger rapport.pdf"]')
      .should('exist')
    cy.contains('li.filerow', 'rapport.pdf')
      .find('button[aria-label="Supprimer rapport.pdf"]')
      .should('exist')
    cy.contains('li.filerow', 'rapport.pdf')
      .find('.filerow__sub')
      .should('contain', 'Envoyé le')
      .and('contain', 'Expire le')
  })

  it('désactive les actions des fichiers expirés', () => {
    visitMyFiles()

    cy.get('li.filerow--expired').should('have.length', 1)
    cy.get('li.filerow--expired .filerow__status').should('have.text', 'Expiré')
    cy.get('li.filerow--expired button').should('not.exist')
  })

  it('filtre avec les boutons Tous / Actifs / Expiré', () => {
    visitMyFiles()

    cy.contains('button', 'Actifs')
      .should('have.attr', 'aria-pressed', 'false')
      .click()
      .should('have.attr', 'aria-pressed', 'true')
    cy.get('li.filerow').should('have.length', 2)
    cy.get('li.filerow--expired').should('not.exist')

    cy.contains('button', 'Expiré').click()
    cy.get('li.filerow').should('have.length', 1)
    cy.get('li.filerow--expired').should('have.length', 1)

    cy.contains('button', 'Tous').click()
    cy.get('li.filerow').should('have.length', 3)
  })

  it('supprime un fichier et annonce la suppression', () => {
    cy.intercept('DELETE', '/api/files/*', { statusCode: 204 }).as('delete')
    visitMyFiles()

    cy.get('button[aria-label="Supprimer rapport.pdf"]').click()

    cy.wait('@delete')
    cy.get('li.filerow').should('have.length', 2)
    cy.get('li.filerow').should('not.contain', 'rapport.pdf')
    cy.contains('[role="status"]', 'a été supprimé')
  })

  it('conserve le fichier et affiche l’erreur si la suppression échoue', () => {
    cy.intercept('DELETE', '/api/files/*', {
      statusCode: 500,
      body: { message: 'Suppression impossible.' },
    }).as('delete')
    visitMyFiles()

    cy.get('button[aria-label="Supprimer rapport.pdf"]').click()

    cy.wait('@delete')
    cy.get('.callout--error').should('contain', 'Une erreur est survenue côté serveur.')
    cy.get('li.filerow').should('have.length', 3)
  })

  it('navigue vers la page de partage au clic sur télécharger', () => {
    cy.intercept('GET', '/api/files/share/*', {
      statusCode: 200,
      body: makeShareInfo(),
    }).as('shareInfo')
    visitMyFiles()

    cy.get('button[aria-label="Télécharger rapport.pdf"]').click()

    cy.location('pathname').should('eq', '/share/token-active')
  })

  it('navigue vers le téléversement depuis la barre d’actions', () => {
    visitMyFiles()

    cy.contains('button', 'Ajouter des fichiers').click()

    cy.location('pathname').should('eq', '/upload')
  })

  it('propose d’ajouter un fichier quand la liste est vide', () => {
    stubFiles([])
    cy.visitAuthed('/mes-fichiers')
    cy.wait('@listFiles')

    cy.get('.files__empty').should('contain', 'Aucun fichier')
    cy.contains('button', 'Ajouter un fichier').click()
    cy.location('pathname').should('eq', '/upload')
  })

  it('déconnecte l’utilisateur et supprime le jeton', () => {
    visitMyFiles()

    cy.contains('button', 'Se déconnecter').click()

    cy.location('pathname').should('eq', '/login')
    cy.window().then((win) => {
      expect(win.localStorage.getItem('datashare_token')).to.equal(null)
    })
  })

  it('tronque un nom très long tout en gardant le nom complet accessible', () => {
    const longName =
      'un-nom-de-fichier-vraiment-tres-long-pour-tester-la-troncature-du-milieu.pdf'
    stubFiles([makeShareFile({ name: longName })])
    cy.visitAuthed('/mes-fichiers')
    cy.wait('@listFiles')

    cy.get('.filerow__name [aria-hidden="true"]').should('contain', '…')
    cy.get('.filerow__name .sr-only').should('have.text', longName)
  })

  it('affiche un nom de fichier hostile comme du texte', () => {
    stubFiles([makeShareFile({ name: '<img src=x onerror="window.__xss=1">.pdf' })])
    cy.visitAuthed('/mes-fichiers')
    cy.wait('@listFiles')

    cy.get('.filerow__name').should('contain', '<img')
    cy.get('.filerow__name img').should('not.exist')
    cy.window().its('__xss').should('be.undefined')
  })

  it('gère le tiroir de navigation au clavier sur mobile', () => {
    cy.viewport(375, 812)
    visitMyFiles()

    cy.get('.files__burger').should('be.visible').click()
    cy.get('#drawer-nav').should('have.class', 'files__sidebar--open')
    cy.get('.files__burger').should('have.attr', 'aria-expanded', 'true')
    cy.get('.files__sidebar-close').should('be.focused')

    cy.get('body').type('{esc}')
    cy.get('#drawer-nav').should('not.have.class', 'files__sidebar--open')
    cy.get('.files__burger').should('be.focused')

    cy.get('.files__burger').click()
    cy.get('.files__overlay').click()
    cy.get('#drawer-nav').should('not.have.class', 'files__sidebar--open')
  })
})
