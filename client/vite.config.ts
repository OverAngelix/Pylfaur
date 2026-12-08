import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [vue()],
  server: {
    // Ouvert au réseau local pour tester sur téléphone ; l'API passe par le proxy.
    host: true,
    port: 5190,
    strictPort: true,
    proxy: { '/api': 'http://localhost:3100' },
  },
})
