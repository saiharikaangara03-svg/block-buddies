import { defineConfig } from 'vite';

export default defineConfig({
  build: {
    // Phaser itself is ~1.4 MB (about 370 KB once compressed for download).
    // That's normal for a game engine, so we raise the warning limit.
    chunkSizeWarningLimit: 2000,
  },
});
