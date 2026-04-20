import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import electron from 'vite-plugin-electron'
import path from 'path'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    electron([
      {
        entry: 'electron/main.ts',
      },
      {
        entry: 'electron/preload/preload.ts',
        onstart(options) {
          // Notify the Renderer-Process to reload the page when the Preload-Scripts build is complete,
          // instead of restarting the entire Electron App.
          options.reload()
        },
      },
    ]),
  ],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
      '@xyxandwxx/api-gateway/client': path.resolve(__dirname, '../api-gateway/dist/client.js'),
      '@xyxandwxx/api-gateway/api': path.resolve(__dirname, '../api-gateway/dist/api/index.js'),
      '@xyxandwxx/api-gateway/types': path.resolve(__dirname, '../api-gateway/dist/types/index.js'),
    },
  },
})
