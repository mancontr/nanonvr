import path from 'node:path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  // Emit relative asset URLs: the page's <base> tag decides where they resolve,
  // so the same build works at the root and behind Home Assistant's ingress.
  base: './',
  publicDir: 'src/static',
  resolve: {
    alias: [{ find: /^src\//, replacement: path.resolve(import.meta.dirname, 'src') + '/' }],
  },
  build: {
    outDir: 'build/client',
    emptyOutDir: true,
    sourcemap: true,
  },
})
