import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import electron from 'vite-plugin-electron'
import path from 'path'
import { swc } from 'rollup-plugin-swc3'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    electron([
      {
        entry: 'electron/main.ts',
        vite: {
          build: {
            outDir: 'dist-electron',
            minify: false,  // 禁用压缩以便调试
            rollupOptions: {
              external: ['electron', 'path', 'fs', 'url', 'crypto'],
              output: {
                format: 'cjs',
                entryFileNames: '[name].cjs'
              },
              plugins: [
                swc({
                  jsc: {
                    parser: {
                      syntax: 'typescript',
                      decorators: true
                    },
                    transform: {
                      legacyDecorator: true,
                      decoratorMetadata: true
                    },
                    target: 'es2022',
                    externalHelpers: false
                  },
                  module: {
                    type: 'commonjs',
                    strict: false,
                    strictMode: false,
                    noInterop: false
                  }
                })
              ]
            }
          },
          resolve: {
            // 允许 Electron 主进程导入 .ts 文件而不需要 .js 后缀
            extensions: ['.ts', '.js', '.json']
          },
          esbuild: false  // 禁用 esbuild，使用 swc
        }
      },
      {
        entry: 'electron/preload/preload.ts',
        vite: {
          build: {
            outDir: 'dist-electron/preload',
            rollupOptions: {
              plugins: [
                swc({
                  jsc: {
                    parser: {
                      syntax: 'typescript',
                      decorators: true
                    },
                    transform: {
                      legacyDecorator: true,
                      decoratorMetadata: true
                    },
                    target: 'es2022',
                    externalHelpers: false
                  },
                  module: {
                    type: 'commonjs',
                    strict: false,
                    strictMode: false,
                    noInterop: false
                  }
                })
              ]
            }
          },
          esbuild: false  // 禁用 esbuild，使用 swc
        },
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
