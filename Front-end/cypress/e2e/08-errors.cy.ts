/**
 * Gestion des erreurs côté interface.
 *
 * Tous les appels `/api/*` sont interceptés : aucun back-end n'est requis.
 * Les scénarios couvrent réseau, timeout, 5xx, 401, JSON invalide, 413, 429,
 * 410, hors-ligne et ErrorBoundary.
 */

type TestUser = { id: string; email: string; name?: string }

const user: TestUser = { id: 'user-1', email: 'jeanne@example.com', name: 'Jeanne' }

/** Visite une page avec un jeton valide (et `/auth/me` stubé). */
function visitAuthed(path: string) {
  cy.intercept('GET', '/api/auth/me', { statusCode: 200, body: user }).as('me')
  cy.visit(path, {
    onBeforeLoad(win) {
      win.localStorage.setItem('datashare_token', 'cypress-test-token')
    },
  })
}

/** Sélectionne un fichier en mémoire pour la page de téléversement. */
function selectFile(fileName = 'note.txt') {
  cy.get('input[type="file"]').selectFile(
    { contents: Cypress.Buffer.from('bonjour'), fileName, mimeType: 'text/plain' },
    { force: true },
  )
}

const shareInfo = () => ({
  name: 'rapport.pdf',
  mimeType: 'application/pdf',
  sizeBytes: 1536,
  expiresAt: new Date(Date.now() + 86_400_000).toISOString(),
  expired: false,
  requiresPassword: false,
})

describe('Erreurs — liste des fichiers', () => {
  it('réessaie automatiquement les GET puis propose « Réessayer »', () => {
    let serverDown = true
    cy.intercept('GET', '/api/files/mine', (req) => {
      req.reply(
        serverDown
          ? { statusCode: 500, body: {} }
          : { statusCode: 200, body: [] },
      )
    }).as('mine')

    visitAuthed('/mes-fichiers')

    cy.contains('[role="alert"]', 'erreur est survenue côté serveur')
    cy.then(() => {
      serverDown = false
    })
    cy.contains('button', 'Réessayer').click()
    cy.get('.files__empty').should('contain', 'Aucun fichier')
  })

  it('affiche un message français quand le réseau est coupé', () => {
    cy.intercept('GET', '/api/files/mine', { forceNetworkError: true }).as('mine')

    visitAuthed('/mes-fichiers')

    cy.contains('[role="alert"]', 'Impossible de joindre le serveur')
    cy.contains('button', 'Réessayer')
  })

  it('signale une réponse JSON illisible sans exposer de SyntaxError', () => {
    cy.intercept('GET', '/api/files/mine', {
      statusCode: 200,
      headers: { 'content-type': 'application/json' },
      body: '{invalide',
    }).as('mine')

    visitAuthed('/mes-fichiers')

    cy.contains('[role="alert"]', 'réponse du serveur est illisible')
    cy.get('body').should('not.contain', 'SyntaxError')
  })

  it('redirige vers /login avec un message quand la session expire', () => {
    cy.intercept('GET', '/api/files/mine', {
      statusCode: 401,
      body: { message: 'Unauthorized' },
    }).as('mine')

    visitAuthed('/mes-fichiers')

    cy.location('pathname').should('eq', '/login')
    cy.contains('.callout--info', 'session a expiré')
    cy.window().then((win) => {
      expect(win.localStorage.getItem('datashare_token')).to.equal(null)
    })
  })

  it('reste accessible (axe-core) dans l’état d’erreur', () => {
    cy.intercept('GET', '/api/files/mine', { forceNetworkError: true }).as('mine')

    visitAuthed('/mes-fichiers')
    cy.contains('[role="alert"]', 'Impossible de joindre le serveur')

    cy.readFile('node_modules/axe-core/axe.min.js').then((source: string) => {
      cy.window({ log: false })
        .then((win) => {
          win.eval(source)
          const axe = (win as unknown as {
            axe: { run: (doc: Document, options: unknown) => Promise<{ violations: unknown[] }> }
          }).axe
          return axe.run(win.document, {
            runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa'] },
          })
        })
        .then((results) => {
          expect(results.violations).to.have.length(0)
        })
    })
  })
})

describe('Erreurs — authentification', () => {
  it('affiche les identifiants invalides sans déclencher « session expirée »', () => {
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
    cy.get('.callout--info').should('not.exist')
  })

  it('affiche un message de timeout configurable', () => {
    cy.visit('/login', {
      onBeforeLoad(win) {
        ;(win as unknown as { __DATASHARE_CONFIG__?: unknown }).__DATASHARE_CONFIG__ = {
          apiTimeoutMs: 300,
        }
      },
    })
    cy.intercept('POST', '/api/auth/login', {
      delay: 2000,
      statusCode: 401,
      body: { message: 'Email ou mot de passe incorrect.' },
    }).as('login')

    cy.get('#login-email').type('jeanne@example.com')
    cy.get('#login-password').type('secret123')
    cy.contains('button', 'Connexion').click()

    cy.contains('[role="alert"]', 'trop de temps')
  })

  it('traduit un 429 en message de limitation', () => {
    cy.intercept('POST', '/api/auth/login', {
      statusCode: 429,
      body: { message: 'Too Many Requests' },
    }).as('login')

    cy.visit('/login')
    cy.get('#login-email').type('jeanne@example.com')
    cy.get('#login-password').type('secret123')
    cy.contains('button', 'Connexion').click()

    cy.wait('@login')
    cy.contains('[role="alert"]', 'Trop de tentatives')
    cy.get('body').should('not.contain', 'Too Many Requests')
  })
})

describe('Erreurs — téléversement et téléchargement', () => {
  it('traduit un 413 en limite de 1 Go et conserve le fichier', () => {
    cy.intercept('POST', '/api/files', {
      statusCode: 413,
      body: { message: 'Payload Too Large' },
    }).as('upload')

    cy.visit('/upload')
    selectFile()
    cy.contains('button', 'Téléverser').click()

    cy.wait('@upload')
    cy.contains('[role="alert"]', '1 Go maximum')
    cy.get('.upload__file-name').should('contain', 'note.txt')
    cy.contains('button', 'Réessayer')
  })

  it('réessaie le chargement d’un partage après une erreur serveur', () => {
    let serverDown = true
    cy.intercept('GET', '/api/files/share/*', (req) => {
      req.reply(
        serverDown
          ? { statusCode: 500, body: {} }
          : { statusCode: 200, body: shareInfo() },
      )
    }).as('shareInfo')

    cy.visit('/share/token-1')

    cy.contains('[role="alert"]', 'erreur est survenue côté serveur')
    cy.then(() => {
      serverDown = false
    })
    cy.contains('button', 'Réessayer').click()
    cy.contains('.download__file-name', 'rapport.pdf')
  })

  it('bascule en expiré quand le téléchargement répond 410', () => {
    cy.intercept('GET', '/api/files/share/*', {
      statusCode: 200,
      body: shareInfo(),
    }).as('shareInfo')
    cy.intercept('POST', '/api/files/share/*/download', {
      statusCode: 410,
      body: { message: "Ce fichier n'est plus disponible." },
    }).as('download')

    cy.visit('/share/token-1')
    cy.wait('@shareInfo')
    cy.contains('button', 'Télécharger').click()

    cy.wait('@download')
    cy.contains('[role="alert"]', 'il a expiré')
  })

  it('ne déconnecte pas l’utilisateur si le mot de passe du partage est faux', () => {
    cy.intercept('GET', '/api/auth/me', { statusCode: 200, body: user }).as('me')
    cy.intercept('GET', '/api/files/share/*', {
      statusCode: 200,
      body: { ...shareInfo(), requiresPassword: true },
    }).as('shareInfo')
    cy.intercept('POST', '/api/files/share/*/download', {
      statusCode: 401,
      body: { message: 'Mot de passe incorrect.' },
    }).as('download')

    cy.visit('/share/token-1', {
      onBeforeLoad(win) {
        win.localStorage.setItem('datashare_token', 'cypress-test-token')
      },
    })
    cy.wait('@shareInfo')
    cy.get('#share-password').type('mauvais')
    cy.contains('button', 'Télécharger').click()

    cy.wait('@download')
    cy.get('#share-password-error').should('contain', 'Mot de passe incorrect.')
    cy.location('pathname').should('eq', '/share/token-1')
    cy.window().then((win) => {
      expect(win.localStorage.getItem('datashare_token')).to.equal('cypress-test-token')
    })
  })
})

describe('Erreurs — réseau et rendu', () => {
  it('affiche un bandeau lorsque le navigateur est hors ligne', () => {
    cy.visit('/', {
      onBeforeLoad(win) {
        Object.defineProperty(win.navigator, 'onLine', {
          configurable: true,
          get: () => false,
        })
      },
    })

    cy.get('.offline-banner').should('contain', 'hors ligne')
  })

  it('affiche le fallback de l’ErrorBoundary au lieu d’un écran blanc', () => {
    cy.visit('/__error-test')

    cy.contains('h1', 'Une erreur inattendue est survenue')
    cy.contains('button', 'Réessayer')
    cy.contains('a', 'Retour à l’accueil').should('have.attr', 'href', '/')
  })
})
