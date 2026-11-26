import { defineConfig } from 'vite'
import { fileURLToPath } from 'node:url'

const r = (p) => fileURLToPath(new URL(p, import.meta.url))

export default defineConfig({
  root: r('./src'),
  base: './',
  publicDir: false,
  build: {
    outDir: r('./dist/renderer'),
    emptyOutDir: true,
    target: 'esnext',
    sourcemap: false,
    chunkSizeWarningLimit: 5000,
    rollupOptions: {
      input: {
        main: r('./src/index.html'),
        print: r('./src/print.html'),
      },
    },
  },
  server: {
    port: 5173,
    strictPort: true,
  },
})
