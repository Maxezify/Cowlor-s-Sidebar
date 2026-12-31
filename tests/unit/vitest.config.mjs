/* `npm run unit` : les règles que l'on peut juger sans navigateur, en quelques
   secondes. tests/unit/repere vient du dépôt de Repère ; tests/unit/archives
   tient les règles des archives : quelle chaîne, quelles playlists, quoi montrer.
   Les adresses « @/ » et les runes de Svelte se lisent comme dans archives/batir.mjs. */
import { fileURLToPath } from 'node:url';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { defineConfig } from 'vitest/config';

const ici = (chemin) => fileURLToPath(new URL(chemin, import.meta.url));

export default defineConfig({
  root: ici('../..'),
  plugins: [svelte({ configFile: false, compilerOptions: { runes: true } })],
  resolve: {
    alias: [
      { find: /^@\/lib\/i18n$/, replacement: ici('../../archives/src/langues/i18n.svelte.ts') },
      { find: '@', replacement: ici('../../archives/repere') },
    ],
    conditions: ['browser'],
  },
  test: { include: ['tests/unit/**/*.test.ts'], environment: 'node', restoreMocks: true },
});
