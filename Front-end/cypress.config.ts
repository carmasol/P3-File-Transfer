import { defineConfig } from 'cypress'
import coverageTask from '@cypress/code-coverage/task'

// Les quatre parcours en mémoire et les scénarios avec cy.intercept utilisent
// des instances de Vite distinctes pour rester indépendants du .env local.
const useMock = process.env.DATASHARE_E2E === 'mock'
const mockSpecs = ['a11y', 'auth', 'files', 'share'].map((name) => 'cypress/e2e/' + name + '.cy.ts')

export default defineConfig({
  e2e: {
    baseUrl: useMock ? 'http://localhost:4173' : 'http://localhost:5173',
    specPattern: useMock ? mockSpecs : 'cypress/e2e/**/*.cy.{ts,tsx}',
    excludeSpecPattern: useMock ? [] : mockSpecs,
    defaultCommandTimeout: 8000,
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
    setupNodeEvents(on, config) {
      // Tâche `log` utilisée par `cy.checkA11y` pour remonter les violations
      // axe-core dans la sortie du terminal.
      on('task', {
        log(message: string) {
          // eslint-disable-next-line no-console
          console.log(message)
          return null
        },
      })
      // Collecte la couverture Istanbul exportée par le navigateur.
      coverageTask(on, config)
      return config
    },
  },
})
