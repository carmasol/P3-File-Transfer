/**
 * Configuration Cypress (E2E).
 *
 * Les tests sont hermétiques : tous les appels `/api/*` sont interceptés par
 * `cy.intercept`, aucun back-end n'est requis. `dev:e2e` + `test:e2e:ci`
 * démarrent et arrêtent Vite automatiquement.
 */
import { defineConfig } from 'cypress'

export default defineConfig({
  e2e: {
    // Serveur de dev Vite (npm run dev / dev:e2e).
    baseUrl: 'http://localhost:5173',
    specPattern: 'cypress/e2e/**/*.cy.{ts,tsx}',
    supportFile: 'cypress/support/e2e.ts',
    viewportWidth: 1280,
    viewportHeight: 800,
    video: false,
    screenshotOnRunFailure: true,
    retries: {
      // Un seul retry en CI : tolère les rares hoquets réseau sans masquer les vrais bugs.
      runMode: 1,
      openMode: 0,
    },
    setupNodeEvents(on, _config) {
      // Tâche `log` utilisée par `cy.checkA11y` pour remonter les violations
      // axe-core dans la sortie du terminal.
      on('task', {
        log(message: string) {
          // eslint-disable-next-line no-console
          console.log(message)
          return null
        },
      })
    },
  },
})
