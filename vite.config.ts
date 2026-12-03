import { defineConfig } from 'vite';

export default defineConfig({
  server: {
    host: '0.0.0.0',
    port: 3000,
  },
  build: {
    outDir: 'dist',
    assetsDir: 'assets',
    rollupOptions: {
      // index.html is the pixel build; classic.html is the earlier Phaser version
      input: { main: 'index.html', classic: 'classic.html' },
    },
  },
});
