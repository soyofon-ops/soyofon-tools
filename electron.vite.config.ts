import { resolve } from 'node:path';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'electron-vite';

const page = (name: string) => resolve(import.meta.dirname, `src/renderer/${name}/index.html`);

// the font packages list an older format too, which Electron never uses
const onlyWoff2 = {
  name: 'only-woff2', enforce: 'pre' as const,
  transform: (code: string, id: string) => (id.includes('@fontsource') && id.endsWith('.css') ? { code: code.replace(/,\s*url\([^)]*\.woff\)\s*format\(['"]woff['"]\)/g, ''), map: null } : null),
};

export default defineConfig({
  // koffi carries a compiled part, so it stays a package of its own
  main: { build: { rollupOptions: { external: ['koffi'], input: { index: resolve(import.meta.dirname, 'src/main/index.ts'), boot: resolve(import.meta.dirname, 'src/main/boot.ts') } } } },
  // sandboxed preloads must be CommonJS
  preload: { build: { rollupOptions: { output: { format: 'cjs', entryFileNames: 'index.cjs' } } } },
  renderer: {
    plugins: [onlyWoff2, react()],
    build: { rollupOptions: { input: { clock: page('clock'), panel: page('panel'), settings: page('settings'), rotation: page('rotation'), mitigation: page('mitigation'), track: page('track'), select: page('select'), watch: page('watch'), figure: page('figure'), chat: page('chat'), bubble: page('bubble'), fleet: page('fleet') } } },
  },
});
