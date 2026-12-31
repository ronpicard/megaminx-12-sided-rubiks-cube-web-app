import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: '/megaminx-12-sided-rubiks-cube-web-app/',
  plugins: [react()],
  build: { chunkSizeWarningLimit: 800 }, // three.js is its own lazily loaded chunk
});
