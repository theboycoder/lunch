import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import path from 'path'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // The hunch API (engine/hunch.js) runs next to the engine; the app reaches it at /api.
  server: { fs: { allow: ['..'] }, proxy: { '/api': 'http://127.0.0.1:3020' } },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
})
