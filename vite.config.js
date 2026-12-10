import { defineConfig } from 'vite';

export default defineConfig({
  root: 'src',
  base: '',
  server: {
    port: 8000,
    strictPort: false,
  },
  preview: {
    port: 8000,
    strictPort: false,
  },
  build: {
    outDir: '../dist',
    emptyOutDir: true,
    target: 'es2022',
  },
});
