import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: { chunkSizeWarningLimit: 1200 }, // kB. Berserk's network code is the biggest, and only loads when somebody plays
  // The hunch API (engine/hunch.js) runs next to the engine; the app reaches it at /api.
  server: { fs: { allow: ['..'] }, proxy: { '/api': 'http://127.0.0.1:3020' } },
  resolve: {
    alias: {
      '@': import.meta.dirname + '/src',
    },
  },
})
