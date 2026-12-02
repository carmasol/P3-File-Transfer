/**
 * Configuration Vite.
 *
 * - `@vitejs/plugin-react` : Fast Refresh et JSX automatique.
 * - Proxy `/api` : évite les problèmes de CORS en développement en relayant
 *   vers le back-end NestJS sur le port 3000.
 */
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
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
