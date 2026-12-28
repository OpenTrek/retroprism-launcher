import { defineConfig, externalizeDepsPlugin } from 'electron-vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';

// The shared shell is part of this application, not a runtime dependency, so it
// is bundled into both processes: a sandboxed preload can require nothing.
const shell = { exclude: ['@retroprism/launcher-core'] };

export default defineConfig({
  main: {
    plugins: [externalizeDepsPlugin(shell)],
    build: { rollupOptions: { input: resolve('src/main/index.ts') } },
  },
  preload: {
    plugins: [externalizeDepsPlugin(shell)],
    build: { rollupOptions: { input: resolve('src/preload/index.ts'), output: { format: 'cjs', entryFileNames: '[name].cjs' } } },
  },
  renderer: { root: 'src/renderer', plugins: [react()], build: { rollupOptions: { input: resolve('src/renderer/index.html') } } },
});
