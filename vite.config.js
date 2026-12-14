import { defineConfig } from 'vite';
import { readFileSync } from 'node:fs';

// Le numéro de version vient de package.json : c'est le seul endroit à modifier.
const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));

export default defineConfig({
  base: './',
  define: { __VERSION__: JSON.stringify(version) },
  build: { outDir: 'dist', emptyOutDir: true },
});
