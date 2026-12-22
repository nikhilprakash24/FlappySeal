import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';

const { version } = JSON.parse(readFileSync('package.json', 'utf8')) as { version: string };

export default defineConfig({
  // relative paths, so one build runs at a site root, in a version folder, or as an artifact
  base: './',
  define: { __APP_VERSION__: JSON.stringify(version) },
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
