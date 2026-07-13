import { defineConfig } from 'vite';

export default defineConfig({
  root: '.',
  publicDir: 'art',
  build: {
    outDir: 'dist',
    assetsDir: 'assets'
  },
  server: {
    port: 3000,
    open: false
  }
});
