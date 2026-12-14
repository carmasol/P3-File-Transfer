/// <reference types="cypress" />

type UploadOptions = { fileName: string; password?: string }

/** Téléverse un fichier depuis /upload et renvoie son jeton de partage. */
function uploadFromUi({ fileName, password }: UploadOptions): Cypress.Chainable<string> {
  cy.visit('/upload')

  cy.get('input[type=file]').selectFile(
    {
      contents: Cypress.Buffer.from('Contenu de test DataShare.'),
      fileName,
      mimeType: 'text/plain',
    },
    { force: true },
  )

  cy.get('.upload__file-name').should('contain', fileName)

  if (password) {
    cy.get('#upload-password').type(password, { log: false })
  }

  cy.contains('button', 'Téléverser').click()
  cy.get('a.upload__link', { timeout: 10000 }).should('be.visible')

  return cy
    .get('a.upload__link')
    .invoke('attr', 'href')
    .then((href) => {
      expect(href).to.contain('/share/')
      return href!.split('/share/')[1]
    })
}

describe('Page de partage', () => {
  it('affiche un fichier introuvable pour un jeton inconnu', () => {
    cy.visit('/share/jeton-inexistant')

    cy.contains("Ce fichier n'existe pas ou n'est plus disponible.").should('be.visible')
    cy.contains('button', 'Télécharger').should('not.exist')
  })

  it('télécharge un fichier public sans mot de passe', () => {
    uploadFromUi({ fileName: 'notes-publiques.txt' }).then((token) => {
      cy.visitSpa(`/share/${token}`)

      cy.get('.download__file-name').should('contain', 'notes-publiques.txt')
      cy.contains('.callout--info', /expire dans/i).should('be.visible')
      cy.get('#share-password').should('not.exist')

      cy.contains('button', 'Télécharger').click()
      cy.contains('Téléchargement de notes-publiques.txt démarré.').should('exist')
    })
  })

  it('exige le mot de passe côté client quand le fichier est protégé', () => {
    uploadFromUi({ fileName: 'secret.txt', password: 'secret123' }).then((token) => {
      cy.visitSpa(`/share/${token}`)

      cy.get('#share-password').should('be.visible')
      cy.contains('button', 'Télécharger').click()

      cy.get('#share-password-error')
        .should('be.visible')
        .and('contain', 'Le mot de passe est requis.')
      cy.focused().should('have.id', 'share-password')
    })
  })

  it('distingue un mot de passe invalide d’un fichier expiré', () => {
    uploadFromUi({ fileName: 'prive.txt', password: 'secret123' }).then((token) => {
      cy.visitSpa(`/share/${token}`)

      cy.get('#share-password').type('mauvais-mot-de-passe')
      cy.contains('button', 'Télécharger').click()

      cy.get('#share-password-error')
        .should('be.visible')
        .and('contain', 'Mot de passe incorrect.')

      cy.get('#share-password').clear().type('secret123')
      cy.contains('button', 'Télécharger').click()
      cy.contains('Téléchargement de prive.txt démarré.').should('exist')
    })
  })

  it('affiche un message distinct pour un fichier expiré', () => {
    // L'inscription crée les fichiers de démonstration (dont un expiré).
    cy.signup(`share-${Date.now()}@example.com`, 'motdepasse123')
    cy.location('pathname').should('eq', '/mes-fichiers')

    cy.visitSpa('/share/demo-expired-mp4')

    cy.contains("Ce fichier n'est plus disponible, il a expiré.").should('be.visible')
    cy.contains('button', 'Télécharger').should('not.exist')
  })

  it('n’expose pas le champ mot de passe pour un fichier public', () => {
    uploadFromUi({ fileName: 'public.txt' }).then((token) => {
      cy.visitSpa(`/share/${token}`)
      cy.get('#share-password').should('not.exist')
      cy.contains('button', 'Télécharger').should('be.visible')
    })
  })
})
