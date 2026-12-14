/**
 * Téléchargement public : chargement, absence, expiration, mot de passe.
 *
 * Le téléchargement navigateur est neutralisé (ancre + `URL.createObjectURL`)
 * afin d'observer l'appel API sans écrire de fichier sur le disque.
 */
import { inDays, makeShareInfo } from '../support/factories'
import type { TestShareInfo } from '../support/factories'

/** Stubbe les métadonnées puis visite `/share/token-1`. */
function visitShare(info: Partial<TestShareInfo> = {}, delay = 0) {
  cy.intercept('GET', '/api/files/share/*', {
    ...(delay ? { delay } : {}),
    statusCode: 200,
    body: makeShareInfo(info),
  }).as('shareInfo')

  cy.visit('/share/token-1')
}

/** Stubbe `POST /files/share/:token/download` (succès ou erreur). */
function stubDownload(statusCode = 200) {
  cy.intercept('POST', '/api/files/share/*/download', {
    statusCode,
    ...(statusCode === 200
      ? { headers: { 'content-type': 'text/plain' }, body: 'contenu du fichier' }
      : { body: { message: 'Téléchargement impossible.' } }),
  }).as('download')
}

/**
 * Intercepte le mécanisme de téléchargement du navigateur.
 * `@anchorClick` permet de vérifier que l'ancre a bien été cliquée.
 */
function stubBrowserDownload() {
  cy.window().then((win) => {
    cy.stub(win.HTMLAnchorElement.prototype, 'click').as('anchorClick')
    cy.stub(win.URL, 'createObjectURL').returns('blob:mock')
    cy.stub(win.URL, 'revokeObjectURL')
  })
}

describe('Page de téléchargement d’un partage', () => {
  it('affiche le chargement puis les métadonnées du fichier', () => {
    visitShare({}, 500)

    cy.contains('[role="status"]', 'Chargement')
    cy.wait('@shareInfo')

    cy.contains('h1', 'Télécharger un fichier')
    cy.get('.download__file-name').should('contain', 'rapport.pdf')
    cy.get('.download__file-size').should('contain', 'application/pdf').and('contain', 'Ko')
    cy.get('.callout--info').should('contain', 'Expire le')
    cy.contains('button', 'Télécharger').should('be.visible')
  })

  it("affiche une erreur si le partage n'existe pas", () => {
    cy.intercept('GET', '/api/files/share/*', {
      statusCode: 404,
      body: { message: 'Fichier introuvable.' },
    }).as('shareInfo')

    cy.visit('/share/token-inconnu')

    cy.wait('@shareInfo')
    cy.get('.callout--error').should('contain', "n'existe pas")
    cy.contains('button', 'Télécharger').should('not.exist')
  })

  it('signale un fichier expiré sans proposer le téléchargement', () => {
    visitShare({ expired: true, expiresAt: inDays(-2) })
    cy.wait('@shareInfo')

    cy.get('.callout--error').should('contain', 'il a expiré')
    cy.contains('button', 'Télécharger').should('not.exist')
  })

  it('télécharge un fichier public et annonce le démarrage', () => {
    visitShare()
    stubDownload(200)
    cy.wait('@shareInfo')
    stubBrowserDownload()

    cy.contains('button', 'Télécharger').click()

    cy.wait('@download').then(({ request }) => {
      expect(request.headers).not.to.have.property('x-file-password')
    })
    cy.get('@anchorClick').should('have.been.calledOnce')
    cy.contains('[role="status"]', 'Téléchargement de rapport.pdf démarré.')
  })

  it('exige un mot de passe pour un fichier protégé', () => {
    visitShare({ requiresPassword: true })
    cy.wait('@shareInfo')

    cy.contains('button', 'Télécharger').click()

    cy.get('#share-password-error').should('contain', 'Le mot de passe est requis.')
    cy.get('#share-password').should('be.focused')
  })

  it('affiche une erreur inline si le mot de passe est incorrect', () => {
    visitShare({ requiresPassword: true })
    cy.intercept('POST', '/api/files/share/*/download', {
      statusCode: 401,
      body: { message: 'Mot de passe incorrect.' },
    }).as('download')
    cy.wait('@shareInfo')

    cy.get('#share-password').type('mauvais')
    cy.contains('button', 'Télécharger').click()

    cy.wait('@download')
    cy.get('#share-password-error').should('contain', 'Mot de passe incorrect.')
    cy.get('#share-password').should('be.focused')
  })

  it('envoie le mot de passe dans X-File-Password quand il est correct', () => {
    visitShare({ requiresPassword: true })
    cy.intercept('POST', '/api/files/share/*/download', {
      statusCode: 200,
      headers: { 'content-type': 'text/plain' },
      body: 'contenu',
    }).as('download')
    cy.wait('@shareInfo')
    stubBrowserDownload()

    cy.get('#share-password').type('secret')
    cy.contains('button', 'Télécharger').click()

    cy.wait('@download').its('request.headers.x-file-password').should('eq', 'secret')
  })

  it('déclenche le téléchargement avec la touche Entrée', () => {
    visitShare({ requiresPassword: true })
    stubDownload(200)
    cy.wait('@shareInfo')
    stubBrowserDownload()

    cy.get('#share-password').type('secret{enter}')

    cy.wait('@download')
    cy.get('@anchorClick').should('have.been.calledOnce')
  })

  it('bascule en expiré si le serveur répond 410', () => {
    visitShare()
    cy.intercept('POST', '/api/files/share/*/download', {
      statusCode: 410,
      body: { message: "Ce fichier n'est plus disponible." },
    }).as('download')
    cy.wait('@shareInfo')

    cy.contains('button', 'Télécharger').click()

    cy.wait('@download')
    cy.get('.callout--error').should('contain', 'il a expiré')
    cy.contains('button', 'Télécharger').should('not.exist')
  })

  it('affiche une erreur générique en cas d’échec serveur', () => {
    visitShare()
    cy.intercept('POST', '/api/files/share/*/download', {
      statusCode: 500,
      body: {},
    }).as('download')
    cy.wait('@shareInfo')

    cy.contains('button', 'Télécharger').click()

    cy.wait('@download')
    cy.get('.callout--error').should('contain', 'Une erreur est survenue côté serveur.')
  })

  it('affiche un nom de fichier hostile comme du texte', () => {
    visitShare({ name: '<img src=x onerror="window.__xss=1">.pdf' })
    cy.wait('@shareInfo')

    cy.get('.download__file-name').should('contain', '<img')
    cy.get('.download__file-name img').should('not.exist')
    cy.window().its('__xss').should('be.undefined')
  })
})
