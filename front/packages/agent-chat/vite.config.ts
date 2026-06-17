import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import { resolve } from 'path';
import dts from 'vite-plugin-dts';

export default defineConfig({
  plugins: [
    vue(),
    dts({
      insertTypesEntry: true,
      rollupTypes: false,
      logLevel: 'silent'
    })
  ],
  resolve: {
    alias: {
      '@': resolve(__dirname, 'src')
    }
  },
  build: {
    lib: {
      entry: resolve(__dirname, 'src/index.ts'),
      name: 'AgentChat',
      formats: ['es'],
      fileName: 'index'
    },
    rollupOptions: {
      external: [
        'vue',
        'pinia',
        'element-plus',
        'markdown-it',
        '@lucide/vue',
        '@xyxandwxx/api-gateway',
        '@xyxandwxx/api-gateway/api',
        '@xyxandwxx/api-gateway/client',
        '@xyxandwxx/api-gateway/enums',
        '@xyxandwxx/api-gateway/types',
        '@xyxandwxx/transport'
      ],
      output: {
        globals: {
          vue: 'Vue',
          pinia: 'Pinia',
          'element-plus': 'ElementPlus'
        }
      }
    },
    sourcemap: true,
    emptyOutDir: true,
    // 临时禁用 js 压缩混淆，方便调试
    minify: false
  }
});
