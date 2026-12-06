import { defineConfig } from 'vite'

export default defineConfig({
  server: {
    // Ouvert au réseau local pour tester sur téléphone ; l'API passe par le proxy.
    host: true,
    proxy: { '/api': 'http://localhost:3100' },
  },
})
