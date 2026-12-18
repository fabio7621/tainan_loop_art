import { defineConfig } from 'vite'

export default defineConfig({
  // 相對路徑：不管 repo 叫什麼名字、放在哪個子路徑，GitHub Pages 都找得到檔案
  base: './',
  build: { chunkSizeWarningLimit: 900 },
})
