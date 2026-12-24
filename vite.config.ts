import { defineConfig } from 'vite';

export default defineConfig({
  build: {
    // three.js (the 3D engine) is ~700 KB, about 180 KB once compressed for
    // download. That's normal, so we raise the warning limit.
    chunkSizeWarningLimit: 1000,
  },
});
