import { defineConfig } from 'vite';
import { existsSync } from 'node:fs';

export default defineConfig({
  base: './',
  define: { 'import.meta.env.HAS_PORTRAIT': JSON.stringify(existsSync('public/private-reveal/portrait.bin')) },
  server: { fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/references/**'] } },
  build: {
    target: 'es2022',
    sourcemap: false,
  },
});
