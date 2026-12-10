import { defineConfig } from 'vite'

const SPRIG_DEV_PORT = 5174

export default defineConfig({
  base: '/headquarters/',
  build: {
    // Three.js alone is ~530 kB.
    chunkSizeWarningLimit: 800,
  },
  server: {
    port: 5173,
    strictPort: true,
    // Same origin as HQ in dev, like on GitHub Pages: shared localStorage, iframe works.
    proxy: {
      '/sprig/': {
        target: `http://localhost:${SPRIG_DEV_PORT}`,
        ws: true,
      },
    },
  },
})
