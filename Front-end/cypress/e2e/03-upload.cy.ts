/**
 * Téléversement : sélection, contrôles client, appel API et lien de partage.
 *
 * La limite de 1 Go est testée en redéfinissant `File.size` : inutile de
 * créer un fichier volumineux sur le disque.
 */
import { inDays } from '../support/factories'

const FILE_INPUT = 'input[type="file"]'

/** Sélectionne un fichier en mémoire (pas de fixture à maintenir). */
function selectFile(
  fileName = 'note.txt',
  contents = 'bonjour',
  mimeType = 'text/plain',
) {
  cy.get(FILE_INPUT).selectFile(
    { contents: Cypress.Buffer.from(contents), fileName, mimeType },
    { force: true },
  )
}

/** Stubbe une réponse 201 de `POST /files` avec un token connu. */
function stubUpload(expiresInDays = 7) {
  cy.intercept('POST', '/api/files', {
    statusCode: 201,
    body: { shareToken: 'abc123', expiresAt: inDays(expiresInDays) },
  }).as('upload')
}

describe('Téléversement', () => {
  it("démarre à l'état vide avec le bouton désactivé", () => {
    cy.visit('/upload')

    cy.contains('h2', 'Ajouter un fichier')
    cy.get('.upload__dropzone').should('be.visible')
    cy.contains('button', 'Téléverser').should('be.disabled')
    cy.get('#upload-expiry').should('have.value', '7')
  })

  it('affiche un aperçu du fichier sélectionné', () => {
    cy.visit('/upload')

    selectFile()

    cy.get('.upload__file-name').should('contain', 'note.txt')
    cy.get('.upload__file-size').should('have.text', '7 o')
    cy.contains('button', 'Téléverser').should('not.be.disabled')
    cy.get('.upload__dropzone').should('not.exist')
  })

  it('accepte un fichier choisi depuis les fixtures', () => {
    cy.visit('/upload')

    cy.get(FILE_INPUT).selectFile('cypress/fixtures/sample.txt', { force: true })

    cy.get('.upload__file-name').should('contain', 'sample.txt')
    cy.contains('button', 'Téléverser').should('not.be.disabled')
  })

  it('refuse les extensions exécutables', () => {
    cy.visit('/upload')

    selectFile('setup.exe')

    cy.get('.callout--error')
      .should('contain', 'ne sont pas autorisés')
      .and('contain', '.exe')
    cy.get('.upload__dropzone').should('be.visible')
    cy.contains('button', 'Téléverser').should('be.disabled')
  })

  it('refuse les variantes de casse et les suffixes trompeurs', () => {
    cy.visit('/upload')

    for (const name of ['setup.EXE', 'facture.pdf.exe', 'script.exe.  ', 'archive.ps1']) {
      selectFile(name)
      cy.get('.callout--error').should('contain', '.exe, .bat, .cmd')
      cy.get('.upload__dropzone').should('be.visible')
    }
  })

  it('accepte un fichier déposé par glisser-déposer', () => {
    cy.visit('/upload')

    cy.get('.upload__dropzone').trigger('dragover')
    cy.get('.upload__dropzone').should('have.class', 'upload__dropzone--over')

    cy.get('.upload__dropzone').trigger('dragleave')
    cy.get('.upload__dropzone').should('not.have.class', 'upload__dropzone--over')

    cy.window().then((win) => {
      const file = new win.File(['contenu'], 'glisse.txt', { type: 'text/plain' })
      const dataTransfer = new win.DataTransfer()
      dataTransfer.items.add(file)
      cy.get('.upload__dropzone').trigger('drop', { dataTransfer })
    })

    cy.get('.upload__file-name').should('contain', 'glisse.txt')
  })

  it('ouvre le sélecteur au clavier (Entrée et Espace)', () => {
    cy.visit('/upload')

    cy.get(FILE_INPUT).then(($input) => {
      cy.stub($input[0], 'click').as('fileDialog')
    })

    cy.get('.upload__dropzone').focus().type('{enter}')
    cy.get('@fileDialog').should('have.been.calledOnce')

    cy.get('.upload__dropzone').type(' ')
    cy.get('@fileDialog').should('have.been.calledTwice')
  })

  it('refuse un mot de passe de moins de 6 caractères', () => {
    cy.intercept('POST', '/api/files').as('upload')
    cy.visit('/upload')

    selectFile()
    cy.get('#upload-password').type('12345')
    cy.contains('button', 'Téléverser').click()

    cy.get('#upload-password-error').should('contain', 'au moins 6 caractères')
    cy.get('#upload-password').should('be.focused')
    cy.contains('button', 'Téléverser').should('not.have.attr', 'aria-busy')
    cy.get('@upload.all').should('have.length', 0)
  })

  it('refuse un fichier de plus de 1 Go (taille simulée)', () => {
    cy.visit('/upload')

    cy.get(FILE_INPUT).then(($input) => {
      cy.window().then((win) => {
        const file = new win.File(['x'], 'gros.bin', { type: 'application/octet-stream' })
        Object.defineProperty(file, 'size', { value: 1024 ** 3 + 1 })

        const dataTransfer = new win.DataTransfer()
        dataTransfer.items.add(file)
        Object.defineProperty($input[0], 'files', {
          configurable: true,
          value: dataTransfer.files,
        })
        $input[0].dispatchEvent(new win.Event('change', { bubbles: true }))
      })
    })

    cy.get('.upload__file-name').should('contain', 'gros.bin')
    cy.get('.upload__error').should('contain', '1 Go')
    cy.contains('button', 'Téléverser').should('be.disabled')
  })

  it('téléverse avec un lien public de 7 jours et affiche le lien de partage', () => {
    stubUpload(7)
    cy.visit('/upload')

    selectFile()
    cy.get('#upload-password').type('secret99')
    cy.contains('button', 'Téléverser').click()

    cy.wait('@upload').then(({ request }) => {
      expect(request.headers['content-type']).to.match(/multipart\/form-data/)

      // Le corps multipart est exposé sous forme de chaîne brute par Cypress.
      if (typeof request.body === 'string') {
        expect(request.body).to.contain('note.txt')
        expect(request.body).to.contain('secret99')
        expect(request.body).to.contain('expiresInDays')
      }
    })

    cy.get('.upload__congrats').should('contain', 'une semaine')
    cy.get('a.upload__link').should(
      'have.attr',
      'href',
      'http://localhost:5173/share/abc123',
    )
    cy.contains('button', 'Copier le lien').should('be.visible')
  })

  it('adapte le message de succès à une expiration de 1 jour', () => {
    stubUpload(1)
    cy.visit('/upload')

    selectFile()
    cy.get('#upload-expiry').select('1')
    cy.contains('button', 'Téléverser').click()

    cy.wait('@upload').its('request.body').should('contain', 'expiresInDays')
    cy.get('.upload__congrats').should('contain', 'une journée')
  })

  it('copie le lien de partage dans le presse-papiers', () => {
    stubUpload(7)
    cy.visit('/upload')

    selectFile()
    cy.contains('button', 'Téléverser').click()
    cy.wait('@upload')

    cy.window().then((win) => {
      const writeText = cy.stub().resolves()
      Object.defineProperty(win.navigator, 'clipboard', {
        configurable: true,
        value: { writeText },
      })
      cy.wrap(writeText).as('clipboard')
    })

    cy.contains('button', 'Copier le lien').click()

    cy.get('@clipboard').should(
      'have.been.calledWith',
      'http://localhost:5173/share/abc123',
    )
    cy.contains('button', 'Lien copié !')
    cy.contains('[role="status"]', 'copié dans le presse-papiers')
  })

  it('réinitialise le formulaire avec « Partager un autre fichier »', () => {
    stubUpload(7)
    cy.visit('/upload')

    selectFile()
    cy.contains('button', 'Téléverser').click()
    cy.wait('@upload')

    cy.contains('button', 'Partager un autre fichier').click()

    cy.get('.upload__dropzone').should('be.visible')
    cy.contains('button', 'Téléverser').should('be.disabled')
    cy.get('#upload-password').should('have.value', '')
  })

  it('affiche le message générique pour une erreur 500 et repasse en saisie', () => {
    cy.intercept('POST', '/api/files', {
      statusCode: 500,
      body: { message: 'Stockage indisponible.' },
    }).as('upload')
    cy.visit('/upload')

    selectFile()
    cy.contains('button', 'Téléverser').click()
    cy.wait('@upload')

    cy.get('.callout--error').should('contain', 'Une erreur est survenue côté serveur.')
    cy.get('.upload__file-name').should('contain', 'note.txt')
    cy.contains('button', 'Téléverser').should('be.visible').and('not.be.disabled')
  })

  it('envoie le jeton de session dans l’en-tête Authorization', () => {
    cy.visitAuthed('/upload')
    stubUpload(7)

    selectFile()
    cy.contains('button', 'Téléverser').click()

    cy.wait('@upload')
      .its('request.headers.authorization')
      .should('eq', 'Bearer cypress-test-token')
  })
})
