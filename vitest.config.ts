import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [vue()],
  test: {
    environment: 'jsdom',
    // En Node 26 el almacenamiento nativo oculta el de jsdom.
    execArgv: Number(process.versions.node.split(".")[0]) >= 26 ? ["--no-experimental-webstorage"] : [],
    include: ['src/**/*.test.ts'],
  },
})
