import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';

const isStandalone = process.env.BUILD_STANDALONE === '1';

export default defineConfig({
  base: './',
  plugins: isStandalone ? [react(), viteSingleFile()] : [react()],
  build: {
    target: 'chrome74',
    outDir: isStandalone ? 'dist-standalone' : 'dist',
    sourcemap: false,
    cssCodeSplit: !isStandalone,
  },
});
