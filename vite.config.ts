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
      // index.html is the pixel build, tune.html its tuning board, classic.html the earlier Phaser version
      input: { main: 'index.html', classic: 'classic.html', tune: 'tune.html' },
    },
  },
});
