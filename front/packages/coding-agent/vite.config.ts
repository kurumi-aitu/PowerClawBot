import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { resolve } from 'path'

// https://vite.dev/config/
export default defineConfig({
  plugins: [vue()],
  resolve: {
    alias: {
      '@': resolve(__dirname, 'src')
    }
  },
  server: {
    port: 5174,
    host: '0.0.0.0',
    proxy: {
      // agent-chat 对接主 gateway（3000）
      '/gateway/api': {
        target: 'http://localhost:3000',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/gateway\/api/, '/api')
      },
      '/ws': {
        target: 'http://localhost:3000',
        ws: true,
        changeOrigin: true
      },
      // coding-agent 自己的 API（3001）
      '/api': {
        target: 'http://localhost:3001',
        changeOrigin: true
      },
      // 静态文件预览（3001）
      '/pages': {
        target: 'http://localhost:3001',
        changeOrigin: true
      }
    }
  }
})
