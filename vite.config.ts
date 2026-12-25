import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('.', import.meta.url));
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const slug = process.env.MERCHANT || (JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8')) as { onescan360: { merchant: string } }).onescan360.merchant;
if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) throw Error('Invalid merchant');
const merchant = resolve(root, 'merchants', slug);
// Optional per-merchant build tuning, e.g. { "manualChunks": { "vendor": ["pkg"] } }.
const buildFile = resolve(merchant, 'build.json');
const merchantBuild = existsSync(buildFile) ? (JSON.parse(readFileSync(buildFile, 'utf8')) as { manualChunks?: Record<string, string[]> }) : {};
export default defineConfig({
  root,
  resolve: { alias: { '@merchant': merchant } },
  publicDir: resolve(merchant, 'public'),
  plugins: [
    react(),
    {
      name: 'merchant-html',
      transformIndexHtml: { order: 'pre', handler: () => readFileSync(resolve(merchant, 'index.html'), 'utf8') },
    },
  ],
  server: { host: true, port: 5174 },
  build: merchantBuild.manualChunks ? { rollupOptions: { output: { manualChunks: merchantBuild.manualChunks } } } : {},
});
