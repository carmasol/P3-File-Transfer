/**
 * Configuration Vite.
 *
 * - `@vitejs/plugin-react` : Fast Refresh et JSX automatique.
 * - Proxy `/api` : évite les problèmes de CORS en développement en relayant
 *   vers le back-end NestJS sur le port 3000.
 */
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import istanbul from 'vite-plugin-istanbul'

// L'instrumentation Istanbul n'est activée que pour les tests de couverture
// (`npm run test:e2e:coverage`), jamais pour le build de production.
const coverage = process.env.VITE_COVERAGE === 'true'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    ...(coverage
      ? [
          istanbul({
            include: 'src/**/*',
            exclude: ['node_modules', 'cypress', '**/*.spec.*', '**/*.test.*'],
            extension: ['.ts', '.tsx'],
            requireEnv: false,
          }),
        ]
      : []),
  ],
  server: {
    proxy: {
      // Proxy vers le back-end NestJS (évite les problèmes de CORS en dev).
      '/api': {
        target: 'http://localhost:3000',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api/, ''),
      },
    },
  },
})
