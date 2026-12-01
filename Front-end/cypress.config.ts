import { defineConfig } from 'cypress'

export default defineConfig({
  e2e: {
    // `npm run dev:test` sert l'app sur ce port pendant les tests.
    baseUrl: 'http://localhost:4173',
    specPattern: 'cypress/e2e/**/*.cy.ts',
    supportFile: 'cypress/support/e2e.ts',
    fixturesFolder: false,
    video: false,
    screenshotOnRunFailure: true,
    viewportWidth: 1280,
    viewportHeight: 800,
    defaultCommandTimeout: 8000,
    retries: { runMode: 1, openMode: 0 },
  },
})
