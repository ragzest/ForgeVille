/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  build: {
    // The 3D office (three.js + R3F + drei) is one lazy chunk of ~940 kB, ~250 kB gzipped.
    chunkSizeWarningLimit: 1000,
  },
  server: {
    port: 5173,
    strictPort: true,
    // Transform the app and the 3D office as soon as the server starts, so the
    // first page load (often an e2e test on a cold CI runner) doesn't wait for it.
    warmup: { clientFiles: ['./src/main.tsx', './src/world/OfficeCanvas.tsx'] },
  },
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.{ts,tsx}'],
    setupFiles: ['./src/test/setup.ts'],
    restoreMocks: true,
  },
});
